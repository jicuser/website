import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useRegisterAdminSave } from '@/context/AdminSaveContext';
import { supabase } from '@/lib/supabaseClient';
import AccessChecklist from '@/features/access/AccessChecklist';
import DeleteAccount from '@/features/access/DeleteAccount';
import AccountRoster from '@/features/access/AccountRoster';
import AccountRequests from '@/features/access/AccountRequests';
import AccountExperienceEditor from '@/features/access/AccountExperienceEditor';
import '@/features/access/account-requests.css';
import { collectPages } from '@/lib/formDownloads';
import { canManageAccount } from '../../../supabase/functions/_shared/access.js';
import {
  ACCOUNT_GROUPS,
  accountGroup,
  accountGroupCounts,
  accountInGroup,
} from '@/features/access/accountGroups';

export default function StaffAccess({ initialView = 'accounts', initialGroup = 'all' }) {
  const { user, profile, can, isOwner } = useAuth();
  const allowed = can('users');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState({});
  const [requests, setRequests] = useState([]);
  const [requestDrafts, setRequestDrafts] = useState({});
  const [approvedAccount, setApprovedAccount] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState('');
  const [tab, setTab] = useState(() =>
    initialView === 'requests' || (initialView === 'data' && isOwner) ? initialView : 'accounts',
  );
  const [selectedId, setSelectedId] = useState('');
  const [focusRequestId, setFocusRequestId] = useState(null);
  const [prepare, setPrepare] = useState({ display_name: '', email: '', confirmed: false });
  const [experienceState, setExperienceState] = useState({ dirty: false, busy: false });
  const personHeading = useRef(null);
  const [group, setGroup] = useState(() => accountGroup(initialGroup).id);
  const [rosterState, setRosterState] = useState({ dirty: false, busy: false });
  const [requestError, setRequestError] = useState(false);
  const [requestsTotal, setRequestsTotal] = useState(null);
  const [pendingRequestsTotal, setPendingRequestsTotal] = useState(null);
  const [requestScope, setRequestScope] = useState('pending');
  const [requestOffset, setRequestOffset] = useState(0);
  const [requestsHasMore, setRequestsHasMore] = useState(false);
  const [accountsError, setAccountsError] = useState(false);
  const [query, setQuery] = useState('');
  const [accountFilter, setAccountFilter] = useState('all');
  useEffect(() => {
    if (selectedId) personHeading.current?.focus();
  }, [selectedId]);
  const inFlight = useRef(false);
  const load = useCallback(async () => {
    setAccountsError(false);
    try {
      const data = await collectPages(async (offset, size) => {
        const result = await supabase
          .from('profiles')
          .select('id,display_name,is_owner,is_active,permissions,staff_kinds,member_kind')
          .order('id')
          .range(offset, offset + size - 1);
        if (result.error) throw result.error;
        return result.data || [];
      });
      setRows(data);
    } catch (error) {
      setAccountsError(true);
      throw error;
    }
  }, []);
  const invoke = useCallback(async (body) => {
    const { data, error } = await supabase.functions.invoke('manage-user', { body });
    if (error) {
      const details = await error.context
        ?.clone?.()
        .json()
        .catch(() => null);
      throw new Error(details?.error || error.message || 'The request could not be completed.');
    }
    if (!data?.ok) throw new Error(data?.error || 'The request could not be completed.');
    return data;
  }, []);
  const loadRequests = useCallback(
    async (offset = 0, scope = 'pending') => {
      setRequestError(false);
      setRequestScope(scope);
      try {
        const result = await invoke({
          action: 'list_access_requests',
          offset,
          limit: 25,
          ...(scope === 'needs_setup' ? { scope } : {}),
        });
        const next = Array.isArray(result.requests) ? result.requests : [];
        setRequests(next);
        setRequestsTotal(Number.isSafeInteger(result.count) ? result.count : null);
        if (scope === 'pending')
          setPendingRequestsTotal(Number.isSafeInteger(result.count) ? result.count : null);
        setRequestOffset(offset);
        setRequestsHasMore(result.has_more === true);
      } catch (error) {
        setRequestError(true);
        throw error;
      }
    },
    [invoke],
  );
  useEffect(() => {
    if (!allowed) return;
    setLoading(true);
    Promise.allSettled([load(), loadRequests()]).finally(() => setLoading(false));
  }, [allowed, load, loadRequests]);
  const run = useCallback(async (action, work, rethrow = false) => {
    if (inFlight.current) {
      if (rethrow) throw new Error('Please wait for the current request.');
      return;
    }
    inFlight.current = true;
    setBusy(action);
    setNotice(null);
    try {
      return await work();
    } catch (error) {
      setNotice({ error: true, text: error.message });
      if (rethrow) throw error;
    } finally {
      inFlight.current = false;
      setBusy('');
    }
  }, []);
  const save = useCallback(
    () =>
      run(
        'permissions',
        async () => {
          for (const [id, value] of Object.entries(pending)) {
            await invoke({ action: 'set_permissions', user_id: id, ...value });
            setRows((current) =>
              current.map((row) => (row.id === id ? { ...row, ...value } : row)),
            );
            // Remove only the saved draft, retaining later edits or a failed account update.
            setPending((current) => {
              if (current[id] !== value) return current;
              const remaining = { ...current };
              delete remaining[id];
              return remaining;
            });
          }
          setNotice({ text: 'Permissions saved.' });
        },
        true,
      ),
    [invoke, pending, run],
  );
  useRegisterAdminSave(save, Object.keys(pending).length > 0, 'Save permissions', Boolean(busy));
  if (!allowed) return <p>You need people-management permission to open this section.</p>;
  const approveRequest = async (request, delivery = 'manual_link') => {
    const draft = requestDrafts[request.id] || { permissions: [], staff_kinds: [] };
    return run(`approve-${request.id}`, async () => {
      setApprovedAccount(null);
      let result;
      try {
        result = await invoke({
          action: 'approve_access_request',
          request_id: request.id,
          // Retries use the server's recorded approval, never an unsaved local draft.
          ...(request.status === 'approving' ? {} : { ...draft, delivery }),
        });
      } catch (error) {
        // An invitation may have started before a network error. Reload the processing
        // state so it cannot be mistaken for a fresh request that can still be declined.
        await Promise.allSettled([loadRequests(requestOffset, requestScope)]);
        throw error;
      }
      setRequests((current) => current.filter((item) => item.id !== request.id));
      setRequestDrafts((current) => {
        const next = { ...current };
        delete next[request.id];
        return next;
      });
      setNotice({
        text:
          result.already_activated === true
            ? 'The account is already active. Approved access has been applied; no setup link is needed.'
            : result.created === true
              ? result.delivery === 'manual_link'
                ? result.needs_setup
                  ? 'Account created. A setup link could not be issued. Open Needs setup to retry for the same account.'
                  : 'Account created. Use the private setup link below or open Needs setup.'
                : result.invitation_sent === false
                  ? 'Account created. The invitation email could not be confirmed. Open Needs setup to prepare a link.'
                  : 'Account created. An invitation email was requested.'
              : result.created === false
                ? 'Request approved. Selected permissions were added to the existing account.'
                : 'Request approved. Refresh Accounts to check the setup status.',
      });
      await Promise.allSettled([
        load(),
        loadRequests(
          requests.length === 1 ? Math.max(0, requestOffset - 25) : requestOffset,
          requestScope,
        ),
      ]);
      // A legacy backend might omit the account ID. Never resolve it by display name.
      const verifiedRecipient =
        typeof result.recipient?.email === 'string' &&
        result.recipient.email.trim().toLowerCase() === request.email.trim().toLowerCase();
      setApprovedAccount({
        id: verifiedRecipient && typeof result.account_id === 'string' ? result.account_id : null,
        hasManualSetup: result.created === true && result.delivery === 'manual_link' && Boolean(result.setup_link),
      });
      return result;
    });
  };
  const generateSetupLink = async (request) =>
    run(`setup-link-${request.id}`, async () => {
      let result;
      try {
        result = await invoke({ action: 'regenerate_request_setup_link', request_id: request.id });
      } catch (error) {
        await Promise.allSettled([loadRequests(requestOffset, requestScope)]);
        throw error;
      }
      setNotice({
        text: 'Account setup checked. Share a setup link only with its named recipient.',
      });
      await Promise.allSettled([loadRequests(requestOffset, requestScope)]);
      return result;
    });
  const rejectRequest = async (request) => {
    await run(`reject-${request.id}`, async () => {
      try {
        await invoke({ action: 'reject_access_request', request_id: request.id });
      } catch (error) {
        await Promise.allSettled([loadRequests(requestOffset, requestScope)]);
        throw error;
      }
      setRequests((current) => current.filter((item) => item.id !== request.id));
      setNotice({ text: 'Request declined. No account or access was created.' });
      await loadRequests(
        requests.length === 1 ? Math.max(0, requestOffset - 25) : requestOffset,
        requestScope,
      );
    });
  };
  const shownRows = rows
    .filter(
      (row) =>
        accountInGroup(row, group) &&
        [row.display_name, row.id].join(' ').toLowerCase().includes(query.trim().toLowerCase()) &&
        (accountFilter === 'all' || row.is_active === (accountFilter === 'enabled')),
    )
    .sort((a, b) => (a.display_name || '').localeCompare(b.display_name || '', 'en-GB'));
  const groupCounts = accountGroupCounts(rows);
  const selectedRow = rows.find((row) => row.id === selectedId);
  const own = selectedRow?.id === user?.id;
  const editable = Boolean(selectedRow && !own && canManageAccount(profile, selectedRow));
  const value =
    selectedRow &&
    (pending[selectedRow.id] || {
      permissions: selectedRow.permissions || [],
      staff_kinds: selectedRow.staff_kinds || [],
    });
  const working = Boolean(busy) || rosterState.busy || experienceState.busy;
  const dirty = rosterState.dirty || experienceState.dirty || Object.keys(pending).length > 0;
  const navigationBlocked = working || dirty;
  const approvedPerson = approvedAccount
    ? rows.find(
        (row) =>
          row.id === approvedAccount.id && row.id !== user?.id && canManageAccount(profile, row),
      )
    : null;
  const pendingLabel = `Pending requests${loading || (requestError && requestScope === 'pending') || pendingRequestsTotal == null ? '' : ` (${pendingRequestsTotal})`}`;
  const openWorkspace = (next) => {
    if (navigationBlocked) return;
    setSelectedId('');
    setApprovedAccount(null);
    setFocusRequestId(null);
    setTab(next);
    setNotice(null);
  };
  const openApprovedAccount = () => {
    if (navigationBlocked) return;
    openWorkspace('accounts');
    setQuery('');
    setGroup('all');
    setAccountFilter('all');
    if (approvedPerson) setSelectedId(approvedPerson.id);
  };
  const closePerson = () => {
    if (navigationBlocked) return;
    const previousId = selectedId;
    setSelectedId('');
    requestAnimationFrame(() => document.getElementById(`account-person-${previousId}`)?.focus());
  };
  return (
    <div className="admin-staff-access account-manager-simple">
      <header className="account-manager-heading">
        <div className="account-manager-title">
          <span className="account-manager-icon">
            <JicTopicIcon topic="community" size={42} />
          </span>
          <div>
            <h2>Accounts</h2>
          </div>
        </div>
        {!selectedRow && (
          <div className="account-directory-actions">
            {tab !== 'accounts' && (
              <button
                className="admin-button"
                type="button"
                disabled={navigationBlocked}
                onClick={() => openWorkspace('accounts')}
              >
                <ArrowLeft size={16} aria-hidden="true" /> Back to accounts
              </button>
            )}
            <button
              className="admin-button"
              type="button"
              aria-pressed={tab === 'requests'}
              disabled={navigationBlocked}
              onClick={() => openWorkspace('requests')}
            >
              {pendingLabel}
            </button>
            <button
              type="button"
              className="admin-button primary"
              disabled={navigationBlocked}
              onClick={() => openWorkspace('create')}
            >
              Create account
            </button>
            <details className="account-more-actions">
              <summary>More actions</summary>
              <div>
                <Link className="admin-button" to="/account/request">
                  Open request form
                </Link>
                {isOwner && (
                  <button
                    className="admin-button"
                    type="button"
                    disabled={navigationBlocked}
                    onClick={() => openWorkspace('data')}
                  >
                    Import & export
                  </button>
                )}
              </div>
            </details>
          </div>
        )}
      </header>
      {notice && (
        <p
          className={notice.error ? 'admin-error' : 'admin-success'}
          role={notice.error ? 'alert' : 'status'}
        >
          {notice.text}
        </p>
      )}
      {tab === 'requests' && approvedAccount && (
        <div className="account-approval-next">
          <p>
            {approvedAccount.hasManualSetup
              ? 'Choose the account type and portal sections before sharing the setup link. Needs setup can provide a new link if necessary.'
              : 'Open the account to review its type, portal sections and family links.'}
          </p>
          <button
            className="admin-button"
            type="button"
            disabled={navigationBlocked}
            onClick={openApprovedAccount}
          >
            {approvedPerson ? 'Set account type and portal sections' : 'Open Accounts'}
          </button>
        </div>
      )}
      {tab === 'create' && (
        <section className="account-person-workspace" aria-label="Prepare a new account">
          <h3>Create an account</h3>
          <p>Enter the person's details, then choose their access and create a private setup link.</p>
          <form
            className="workspace-form"
            onSubmit={(event) => {
              event.preventDefault();
              run('prepare-account', async () => {
                const result = await invoke({ action: 'prepare_access_request', ...prepare });
                if (typeof result.request_id !== 'string')
                  throw new Error('Open Pending requests to check whether the account was prepared.');
                await loadRequests(Number.isSafeInteger(result.offset) ? result.offset : 0, 'pending');
                setFocusRequestId(result.request_id);
                setTab('requests');
                setPrepare({ display_name: '', email: '', confirmed: false });
                setNotice({ text: 'Request ready. Review their access and complete account setup.' });
              });
            }}
          >
            <fieldset disabled={working}>
              <label className="workspace-field">
                <span>Full name</span>
                <input required minLength={2} maxLength={120} autoComplete="off"
                  value={prepare.display_name}
                  onChange={(event) => setPrepare((value) => ({ ...value, display_name: event.target.value }))} />
              </label>
              <label className="workspace-field">
                <span>Email address</span>
                <input required type="email" maxLength={254} autoComplete="off"
                  value={prepare.email}
                  onChange={(event) => setPrepare((value) => ({ ...value, email: event.target.value }))} />
              </label>
              <label className="workspace-check">
                <input required type="checkbox" checked={prepare.confirmed}
                  onChange={(event) => setPrepare((value) => ({ ...value, confirmed: event.target.checked }))} />
                I have confirmed this person's identity and request for an account.
              </label>
              <button className="admin-button primary" type="submit" disabled={working || !prepare.confirmed}>
                {busy === 'prepare-account' ? 'Preparing…' : 'Continue to access & setup'}
              </button>
            </fieldset>
          </form>
        </section>
      )}
      {tab === 'accounts' && !selectedRow && (
        <section className="account-directory" aria-label="Account directory">
          <div className="account-roster-filters">
            <label className="account-roster-search">
              <Search size={17} aria-hidden="true" />
              <span className="sr-only">Find an account</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by name"
              />
            </label>
            <label>
              <span className="sr-only">Account type</span>
              <select value={group} onChange={(event) => setGroup(event.target.value)}>
                {ACCOUNT_GROUPS.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                    {!loading && !accountsError ? ` (${groupCounts[id]})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Account status</span>
              <select
                value={accountFilter}
                onChange={(event) => setAccountFilter(event.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
              </select>
            </label>
            <button
              className="admin-button account-directory-refresh"
              type="button"
              disabled={working || loading}
              onClick={() => run('accounts', load)}
              aria-label="Refresh accounts"
            >
              <RefreshCw size={17} aria-hidden="true" />
            </button>
          </div>
          {loading ? (
            <p role="status">Loading accounts…</p>
          ) : accountsError ? (
            <p className="admin-error" role="alert">
              Accounts could not be loaded.{' '}
              <button
                className="admin-button"
                type="button"
                disabled={working}
                onClick={() => run('accounts', load)}
              >
                Try again
              </button>
            </p>
          ) : (
            <>
              <p className="account-roster-count" role="status">
                {shownRows.length} of {rows.length} accounts
              </p>
              {(query.trim() || group !== 'all' || accountFilter !== 'all') && (
                <button
                  className="account-clear-filters"
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setGroup('all');
                    setAccountFilter('all');
                  }}
                >
                  Clear filters
                </button>
              )}
              <ul className="account-directory-list" aria-label="Account names">
                {shownRows.map((row) => (
                  <li key={row.id}>
                    <button
                      id={`account-person-${row.id}`}
                      type="button"
                      onClick={() => {
                        setSelectedId(row.id);
                        setNotice(null);
                      }}
                    >
                      <span>
                        {row.display_name || 'Unnamed account'}
                        {row.id === user?.id ? ' (you)' : ''}
                      </span>
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              {!shownRows.length && (
                <p className="account-directory-empty">No accounts match these filters.</p>
              )}
            </>
          )}
        </section>
      )}
      {tab === 'accounts' && selectedRow && (
        <section
          className="account-person-workspace"
          aria-label={`Account for ${selectedRow.display_name || 'person'}`}
        >
          <button
            className="admin-button"
            type="button"
            disabled={navigationBlocked}
            onClick={closePerson}
          >
            <ArrowLeft size={16} aria-hidden="true" /> Back to accounts
          </button>
          <header className="account-person-heading">
            <h3 ref={personHeading} tabIndex={-1}>
              {selectedRow.display_name || 'Unnamed account'}
              {own ? ' (you)' : ''}
            </h3>
            <p>
              {selectedRow.is_owner ? 'Owner · ' : ''}
              {selectedRow.is_active ? 'Enabled account' : 'Disabled account'}
            </p>
          </header>
          {dirty && (
            <p className="account-edit-note" role="status">
              Save or cancel your changes before leaving this account.
            </p>
          )}
          {isOwner && (
            <AccountRoster
              view="person"
              accountId={selectedRow.id}
              disabled={working}
              onStateChange={setRosterState}
              onChanged={load}
            />
          )}
          <AccountExperienceEditor
            account={selectedRow}
            actor={profile}
            disabled={working || !editable}
            onStateChange={setExperienceState}
          />
          <details className="account-person-section account-staff-tools">
            <summary>Staff access</summary>
            {selectedRow.is_owner ? (
              <p>Owner access is protected and cannot be changed here.</p>
            ) : (
              <AccessChecklist
                actor={profile}
                value={value}
                disabled={working || !editable}
                onChange={(next) =>
                  setPending((current) => ({ ...current, [selectedRow.id]: next }))
                }
              />
            )}
            {!editable && !selectedRow.is_owner && (
              <p>
                {own
                  ? 'Another authorised manager must change your permissions.'
                  : 'You can manage only accounts whose permissions you also hold.'}
              </p>
            )}
            {pending[selectedRow.id] && (
              <div className="admin-actions">
                <button
                  className="admin-button primary"
                  type="button"
                  disabled={working}
                  onClick={() => save().catch(() => {})}
                >
                  Save permissions
                </button>
                <button
                  className="admin-button"
                  type="button"
                  disabled={working}
                  onClick={() =>
                    setPending((current) => {
                      const next = { ...current };
                      delete next[selectedRow.id];
                      return next;
                    })
                  }
                >
                  Cancel permission changes
                </button>
              </div>
            )}
          </details>
          <details className="account-person-section account-security">
            <summary>Account security</summary>
            <div className="admin-actions">
              <button
                className="admin-button"
                type="button"
                disabled={working || dirty || !editable}
                role="switch"
                aria-checked={selectedRow.is_active}
                onClick={() =>
                  run(selectedRow.id, async () => {
                    await invoke({
                      action: 'set_active',
                      user_id: selectedRow.id,
                      is_active: !selectedRow.is_active,
                    });
                    setRows((current) =>
                      current.map((item) =>
                        item.id === selectedRow.id
                          ? { ...item, is_active: !selectedRow.is_active }
                          : item,
                      ),
                    );
                    setNotice({
                      text: `Account ${selectedRow.is_active ? 'disabled' : 'enabled'}.`,
                    });
                  })
                }
              >
                {selectedRow.is_active ? 'Disable access' : 'Enable access'}
              </button>
              <button
                className="admin-button"
                type="button"
                disabled={working || !selectedRow.is_active || (!editable && !own)}
                onClick={() =>
                  run(`setup-${selectedRow.id}`, async () => {
                    await invoke({ action: 'send_setup', user_id: selectedRow.id });
                    setNotice({ text: 'A password reset email has been sent.' });
                  })
                }
              >
                Send password reset
              </button>
            </div>
            <DeleteAccount
              actor={profile}
              account={selectedRow}
              disabled={working}
              hasPendingChanges={dirty}
              onDelete={(confirmation) =>
                run(
                  `delete-${selectedRow.id}`,
                  async () => {
                    const result = await invoke({
                      action: 'delete',
                      user_id: selectedRow.id,
                      confirmation,
                    });
                    setRows((current) => current.filter((item) => item.id !== selectedRow.id));
                    setSelectedId('');
                    setPending((current) => {
                      const next = { ...current };
                      delete next[selectedRow.id];
                      return next;
                    });
                    setNotice({ text: result.warning || 'Account deleted.' });
                  },
                  true,
                )
              }
            />
          </details>
        </section>
      )}
      {tab === 'data' && isOwner && (
        <AccountRoster
          view="data"
          disabled={working}
          onStateChange={setRosterState}
          onChanged={load}
        />
      )}
      {tab === 'requests' && (
        <AccountRequests
          key={`${profile?.id || 'unknown'}:${requestScope}`}
          focusRequestId={focusRequestId}
          requests={requests}
          drafts={requestDrafts}
          setDrafts={setRequestDrafts}
          busy={busy}
          loading={loading}
          loadError={requestError}
          total={requestsTotal}
          offset={requestOffset}
          hasMore={requestsHasMore}
          actor={profile}
          scope={requestScope}
          onScope={(scope) =>
            run('requests', () => {
              setRequests([]);
              return loadRequests(0, scope);
            })
          }
          onPage={(offset) => run('requests', () => loadRequests(offset, requestScope))}
          onRefresh={() => run('requests', () => loadRequests(requestOffset, requestScope))}
          onApprove={approveRequest}
          onReject={rejectRequest}
          onGenerateSetupLink={generateSetupLink}
        />
      )}
    </div>
  );
}
