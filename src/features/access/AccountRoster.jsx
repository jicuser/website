import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileUp, RefreshCw, Save } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useRegisterAdminSave } from '@/context/AdminSaveContext';
import { supabase } from '@/lib/supabaseClient';
import { collectPages, downloadBlob } from '@/lib/formDownloads';
import { Notice, rpc } from '@/features/operations/shared';
import {
  MEMBER_KINDS,
  accountRosterCsv,
  parseAccountRosterCsv,
  previewAccountRosterChanges,
  prepareAccountDetailUpdate,
  rosterUpdatePayload,
} from './accountRoster';
import './account-roster.css';

async function readRoster(signal) {
  return collectPages(
    async (offset, size) => {
      let query = supabase
        .rpc('owner_account_roster')
        .order('id')
        .range(offset, offset + size - 1);
      if (signal) query = query.abortSignal(signal);
      const { data, error } = await query;
      if (error) throw new Error(error.message || 'The account roster could not be loaded.');
      return data || [];
    },
    { signal, maxRows: 25000 },
  );
}
const kindLabel = (kind) => MEMBER_KINDS.find(([id]) => id === kind)?.[1] || 'Member';

export default function AccountRoster({
  view = 'person',
  accountId = '',
  disabled = false,
  onStateChange,
  onChanged,
}) {
  const { isOwner, user } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState(null);
  const [fileName, setFileName] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const lock = useRef(false);
  const request = useRef(null);
  const fileInput = useRef(null);
  const original = rows.find((row) => row.id === edit?.id);
  const editDirty = Boolean(
    edit &&
    (edit.display_name !== (original?.display_name || '') ||
      edit.member_kind !== original?.member_kind),
  );
  useEffect(() => {
    onStateChange?.({ dirty: editDirty, busy: Boolean(busy) });
  }, [editDirty, busy, onStateChange]);
  useEffect(() => {
    if (view !== 'person') return;
    const person = rows.find((row) => row.id === accountId);
    if (person)
      setEdit((current) =>
        current?.id === person.id
          ? current
          : {
              id: person.id,
              version: person.roster_version,
              display_name: person.display_name || '',
              member_kind: person.member_kind,
            },
      );
  }, [view, accountId, rows]);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    setRows([]);
    setEdit(null);
    request.current = null;
    setLoading(true);
    setLoadError('');
    setPreview(null);
    setConfirmed(false);
    if (!isOwner) {
      setLoading(false);
      return () => window.clearTimeout(timeout);
    }
    readRoster(controller.signal)
      .then((values) => {
        if (active) setRows(values);
      })
      .catch((failure) => {
        if (active) setLoadError(failure.message);
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [isOwner, user?.id, revision]);
  const saveRows = useCallback(async (updates) => {
    const payload = rosterUpdatePayload(updates);
    const signature = JSON.stringify(payload);
    if (request.current?.signature !== signature)
      request.current = { signature, payload, key: crypto.randomUUID() };
    const affected = await rpc('update_account_roster', {
      p_rows: payload,
      p_request_key: request.current.key,
    });
    request.current = null;
    return affected;
  }, []);
  const saveEdit = useCallback(async () => {
    if (!isOwner || !editDirty || !edit) return;
    if (loading || loadError) throw new Error('Load the current account roster before saving.');
    if (lock.current) throw new Error('Wait for the current account action to finish.');
    if (!edit.display_name.trim() || edit.display_name.trim().length > 120)
      throw new Error('Enter a name using 1–120 characters.');
    lock.current = true;
    setBusy('edit');
    setError('');
    setMessage('');
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    try {
      // Replay an interrupted save with the same key and payload. A later access
      // save may advance the roster version without changing these two fields.
      const retry =
        request.current?.payload?.length === 1 &&
        request.current.payload[0].id === edit.id &&
        request.current.payload[0].display_name === edit.display_name &&
        request.current.payload[0].member_kind === edit.member_kind;
      const update = retry
        ? request.current.payload[0]
        : prepareAccountDetailUpdate(
            edit,
            original,
            (await readRoster(controller.signal)).find((row) => row.id === edit.id),
          );
      await saveRows([update]);
      setEdit(null);
      setPreview(null);
      setConfirmed(false);
      setRevision((value) => value + 1);
      setMessage('Member details saved. Account access and other records are unchanged.');
      Promise.resolve(onChanged?.()).catch(() => {});
    } finally {
      window.clearTimeout(timeout);
      lock.current = false;
      setBusy('');
    }
  }, [isOwner, editDirty, edit, original, loading, loadError, saveRows, onChanged]);
  useRegisterAdminSave(saveEdit, isOwner && editDirty, 'Save member details', Boolean(busy));
  const chooseFile = async (file) => {
    if (!file || lock.current) return;
    setPreview(null);
    setConfirmed(false);
    setError('');
    setMessage('');
    setFileName(file.name);
    if (file.size > 2097152 || !/\.csv$/i.test(file.name)) {
      setError('Choose a CSV UTF-8 file, up to 2 MB. In Excel, use Save As → CSV UTF-8.');
      return;
    }
    lock.current = true;
    setBusy('preview');
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    try {
      const imported = parseAccountRosterCsv(await file.text());
      const current = await readRoster(controller.signal);
      setRows(current);
      setPreview(previewAccountRosterChanges(imported, current));
      request.current = null;
    } catch (failure) {
      setError(failure.message || 'This file could not be previewed.');
    } finally {
      window.clearTimeout(timeout);
      lock.current = false;
      setBusy('');
    }
  };
  const applyPreview = async () => {
    if (!preview?.updates.length || !confirmed || lock.current) return;
    lock.current = true;
    setBusy('import');
    setError('');
    setMessage('');
    try {
      const count = await saveRows(preview.updates);
      setPreview(null);
      setConfirmed(false);
      setFileName('');
      setRevision((value) => value + 1);
      setMessage(
        `${count} account${count === 1 ? '' : 's'} updated. Unlisted accounts and all linked records were kept.`,
      );
      Promise.resolve(onChanged?.()).catch(() => {});
    } catch (failure) {
      setError(failure.message || 'The import was not confirmed. Try again with this preview.');
    } finally {
      lock.current = false;
      setBusy('');
    }
  };
  if (!isOwner)
    return (
      <p>
        Only an owner can view the private member directory or import and export account details.
      </p>
    );
  const person = rows.find((row) => row.id === accountId);
  return (
    <section
      className="account-roster"
      aria-label={view === 'data' ? 'Account data import and export' : 'Account details'}
    >
      <Notice error={error || loadError} message={message} />
      {view === 'data' && (
        <div className="account-roster-heading">
          <div>
            <h3>Import & export</h3>
            <p>Download account details or review changes from a CSV file.</p>
          </div>
          <button
            type="button"
            className="admin-button"
            disabled={disabled || Boolean(busy) || loading || editDirty}
            onClick={() => setRevision((value) => value + 1)}
          >
            <RefreshCw size={16} aria-hidden="true" /> Refresh
          </button>
        </div>
      )}
      {loading && <p role="status">Loading account details…</p>}
      {!loading && loadError && (
        <button
          className="admin-button"
          type="button"
          disabled={disabled || Boolean(busy) || editDirty}
          onClick={() => setRevision((value) => value + 1)}
        >
          Try again
        </button>
      )}
      {!loading && !loadError && view === 'person' && !person && (
        <p>
          Private details for this account could not be found. Refresh the account list and try
          again.
        </p>
      )}
      {!loading && !loadError && view === 'person' && person && edit && (
        <details className="account-person-section account-details-section">
          <summary>Account details</summary>
          <p className="account-detail-email">{person.email || 'No email on this account'}</p>
          <form
            className="account-roster-edit"
            onSubmit={(event) => {
              event.preventDefault();
              saveEdit().catch((failure) => setError(failure.message));
            }}
          >
            <fieldset disabled={disabled || Boolean(busy)}>
              <label>
                Name
                <input
                  value={edit.display_name}
                  required
                  maxLength={120}
                  onChange={(event) =>
                    setEdit((current) => ({ ...current, display_name: event.target.value }))
                  }
                />
              </label>
              <label>
                Member type
                <select
                  value={edit.member_kind}
                  onChange={(event) =>
                    setEdit((current) => ({ ...current, member_kind: event.target.value }))
                  }
                >
                  {MEMBER_KINDS.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <p>Member type organises the directory. Choose their permitted sections below.</p>
              {editDirty && (
                <div className="admin-actions">
                  <button type="submit" className="admin-button primary">
                    <Save size={15} aria-hidden="true" />
                    {busy === 'edit' ? 'Saving…' : 'Save member details'}
                  </button>
                  <button
                    type="button"
                    className="admin-button"
                    onClick={() =>
                      setEdit({
                        id: person.id,
                        version: person.roster_version,
                        display_name: person.display_name || '',
                        member_kind: person.member_kind,
                      })
                    }
                  >
                    Cancel detail changes
                  </button>
                </div>
              )}
            </fieldset>
          </form>
        </details>
      )}
      {!loading && !loadError && view === 'data' && (
        <>
          <div className="account-roster-data-intro">
            <strong>Your database remains the source of truth.</strong>
            <p>
              Export the latest account list, edit names or member types, and preview it here.
              Import updates only the rows you approve. Accounts left out of the file, website pages
              and linked records stay in place.
            </p>
          </div>
          {editDirty && (
            <p className="ops-notice">
              Save or cancel the member-detail edit in the directory before importing a file.
            </p>
          )}
          <div className="account-roster-data-steps">
            <article>
              <span>1</span>
              <h4>Download the current list</h4>
              <p>{rows.length} accounts. Opens in Excel, Numbers or Google Sheets.</p>
              <button
                type="button"
                className="admin-button"
                disabled={disabled || Boolean(busy) || !rows.length}
                onClick={() =>
                  downloadBlob(
                    new Blob([accountRosterCsv(rows)], { type: 'text/csv;charset=utf-8' }),
                    `jic-accounts-${new Date().toISOString().slice(0, 10)}.csv`,
                  )
                }
              >
                <Download size={17} />
                Export for Excel (.csv)
              </button>
            </article>
            <article>
              <span>2</span>
              <h4>Edit only two columns</h4>
              <p>
                <code>display_name</code> and <code>member_kind</code>. Keep IDs, versions, email
                and status exactly as exported.
              </p>
              <small>
                Member types: {MEMBER_KINDS.map(([id]) => id).join(', ')}. Save as CSV UTF-8. Up to
                1,000 rows per import.
              </small>
            </article>
            <article>
              <span>3</span>
              <h4>Preview before applying</h4>
              <p>Choose the edited CSV to see the exact before and after values.</p>
              <input
                ref={fileInput}
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                tabIndex={-1}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  chooseFile(file);
                }}
              />
              <button
                type="button"
                className="admin-button primary"
                disabled={disabled || Boolean(busy) || editDirty}
                onClick={() => fileInput.current?.click()}
              >
                <FileUp size={17} />
                {busy === 'preview' ? 'Checking file…' : 'Choose CSV & preview'}
              </button>
            </article>
          </div>
          <p className="account-roster-help">
            This export contains names and account email addresses. Keep it with authorised staff.
            Passwords, tokens, permissions and personal learning or prayer plans are excluded.
          </p>
          {preview && (
            <section className="account-roster-preview" aria-labelledby="account-import-preview">
              <h4 id="account-import-preview">Review {fileName}</h4>
              <p>
                {preview.updates.length} changes · {preview.unchangedCount} unchanged rows ·{' '}
                {preview.untouchedCount} other accounts left untouched
              </p>
              {preview.updates.length ? (
                <>
                  <div className="account-roster-table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Account</th>
                          <th>Current details</th>
                          <th>Proposed details</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.updates.map((row) => (
                          <tr key={row.id}>
                            <td>
                              {row.email || row.id}
                              <small>{row.id}</small>
                            </td>
                            <td>
                              {row.before.display_name}
                              <small>{kindLabel(row.before.member_kind)}</small>
                            </td>
                            <td>
                              {row.display_name}
                              <small>{kindLabel(row.member_kind)}</small>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <label className="account-roster-confirm">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      disabled={disabled || Boolean(busy)}
                      onChange={(event) => setConfirmed(event.target.checked)}
                    />
                    I have reviewed these member-detail changes and want to apply them.
                  </label>
                  <div className="admin-actions">
                    <button
                      type="button"
                      className="admin-button primary"
                      disabled={disabled || !confirmed || Boolean(busy)}
                      onClick={applyPreview}
                    >
                      {busy === 'import'
                        ? 'Applying changes…'
                        : `Apply ${preview.updates.length} reviewed changes`}
                    </button>
                    <button
                      type="button"
                      className="admin-button"
                      disabled={disabled || Boolean(busy)}
                      onClick={() => {
                        setPreview(null);
                        setConfirmed(false);
                        setFileName('');
                      }}
                    >
                      Discard preview
                    </button>
                  </div>
                </>
              ) : (
                <p>There are no changes to apply. The current accounts already match this file.</p>
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}
