import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Search, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useRegisterAdminSave } from '@/context/AdminSaveContext';
import { supabase } from '@/lib/supabaseClient';
import AccessChecklist from '@/features/access/AccessChecklist';
import DeleteAccount from '@/features/access/DeleteAccount';
import AccountRoster from '@/features/access/AccountRoster';
import AccountRequests from '@/features/access/AccountRequests';
import '@/features/access/account-requests.css';
import { collectPages } from '@/lib/formDownloads';
import { canManageAccount, PERMISSIONS } from '../../../supabase/functions/_shared/access.js';
import {
  ACCOUNT_GROUPS,
  accountGroup,
  accountGroupCounts,
  accountInGroup,
} from '@/features/access/accountGroups';

export default function StaffAccess({ initialView = 'requests', initialGroup = 'all' }) {
  const { user, profile, can, isOwner } = useAuth();
  const allowed = can('users');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState({});
  const [requests, setRequests] = useState([]);
  const [requestDrafts, setRequestDrafts] = useState({});
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState('');
  const [tab, setTab] = useState(() =>
    ['requests', 'accounts', 'access', 'data'].includes(initialView) &&
    (initialView !== 'data' || isOwner)
      ? initialView
      : 'requests',
  );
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
                ? 'Account created. Use the private setup link below or open Needs setup.'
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
  const shownRows = rows.filter(
    (row) =>
      accountInGroup(row, group) &&
      [row.display_name, row.id, ...(row.staff_kinds || [])]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (accountFilter === 'all' ||
        (accountFilter === 'staff' && (row.is_owner || (row.permissions || []).length > 0)) ||
        (accountFilter === 'members' && !row.is_owner && !(row.permissions || []).length) ||
        (accountFilter === 'disabled' && !row.is_active)),
  );
  const groupInfo = accountGroup(group);
  const groupCounts = accountGroupCounts(rows);
  const changingGroupBlocked =
    Boolean(busy) || rosterState.dirty || rosterState.busy || Object.keys(pending).length > 0;
  const openAccess = (id) => {
    setQuery(id);
    setGroup('all');
    setAccountFilter('all');
    setTab('access');
  };
  return (
    <div className="admin-staff-access">
      <header className="account-manager-heading">
        <div className="account-manager-title">
          <span className="account-manager-icon">
            <Users size={24} aria-hidden="true" />
          </span>
          <div>
            <p className="admin-eyebrow">PEOPLE & ACCESS</p>
            <h2>Accounts</h2>
            <p>Review account requests, create accounts and choose what each person can access.</p>
          </div>
        </div>
        <Link className="admin-button" to="/account/request">
          Open request form
        </Link>
      </header>
      {notice && (
        <p
          className={notice.error ? 'admin-error' : 'admin-success'}
          role={notice.error ? 'alert' : 'status'}
        >
          {notice.text}
        </p>
      )}
      <div className="admin-heading admin-staff-list-heading">
        <div>
          <h3>
            {loading
              ? 'Loading accounts…'
              : accountsError
                ? 'Account total unavailable'
                : `${rows.length} accounts`}
          </h3>
          <p>New accounts start with an account request. Review it before creating the account.</p>
        </div>
      </div>

      <section className="account-category-overview" aria-label="Account categories">
        <div className="account-category-heading">
          <h3>Browse accounts</h3>
          <p>A person can appear in more than one group. Includes enabled and disabled accounts.</p>
        </div>
        <div className="account-category-grid">
          {ACCOUNT_GROUPS.map(({ id, label, description }) => (
            <button
              type="button"
              key={id}
              aria-pressed={group === id && ['accounts', 'access'].includes(tab)}
              aria-label={`${label}, ${loading ? 'loading accounts' : accountsError ? 'count unavailable' : `${groupCounts[id]} account${groupCounts[id] === 1 ? '' : 's'}`}`}
              disabled={changingGroupBlocked}
              onClick={() => {
                setGroup(id);
                setQuery('');
                setAccountFilter('all');
                setTab('accounts');
              }}
            >
              <span>{label}</span>
              <strong>{loading || accountsError ? '—' : groupCounts[id]}</strong>
              <small>{description}</small>
            </button>
          ))}
        </div>
        {accountsError && (
          <p className="admin-error" role="alert">
            Account groups could not be loaded.{' '}
            <button
              type="button"
              className="admin-button"
              disabled={changingGroupBlocked}
              onClick={() => run('accounts', load)}
            >
              <RefreshCw size={16} aria-hidden="true" /> Try again
            </button>
          </p>
        )}
        {(rosterState.dirty || Object.keys(pending).length > 0) && (
          <p className="account-roster-help">
            Save or cancel the current changes before changing groups.
          </p>
        )}
      </section>

      <div className="account-admin-tabs" role="group" aria-label="Accounts and members areas">
        {[
          [
            'requests',
            `Pending requests${loading || (requestError && requestScope === 'pending') ? '' : pendingRequestsTotal == null ? '' : ` (${pendingRequestsTotal})`}`,
          ],
          ['accounts', 'Accounts & members'],
          ['access', 'Access & permissions'],
          ...(isOwner ? [['data', 'Import & export']] : []),
        ].map(([id, label]) => (
          <button
            type="button"
            key={id}
            aria-pressed={tab === id}
            disabled={Boolean(busy) || rosterState.dirty || rosterState.busy}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {isOwner && (
        <div hidden={tab !== 'accounts' && tab !== 'data'}>
          <AccountRoster
            view={tab === 'data' ? 'data' : 'accounts'}
            group={group}
            accessRows={rows}
            accessLoading={loading}
            accessError={accountsError}
            onStateChange={setRosterState}
            onManageAccess={openAccess}
            onChanged={load}
          />
        </div>
      )}
      {tab === 'accounts' && !isOwner && (
        <section className="account-basic-directory">
          <h3>{groupInfo.label}</h3>
          <p>
            Open an account to manage the access you are authorised to change. Owners manage private
            account details and imports.
          </p>
          <p>{groupInfo.description}</p>
          <label className="account-roster-search">
            <Search size={17} />
            <span className="sr-only">Find an account</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Find a name or account ID"
            />
          </label>
          {loading ? (
            <p role="status">Loading accounts…</p>
          ) : (
            !accountsError &&
            shownRows.map((row) => (
              <article key={row.id}>
                <span>
                  <strong>{row.display_name || 'Unnamed account'}</strong>
                  <small>
                    {row.is_owner ? 'Owner' : row.permissions.length ? 'Staff access' : 'Member'} ·{' '}
                    {row.is_active ? 'Enabled' : 'Disabled'}
                  </small>
                </span>
                <button type="button" className="admin-button" onClick={() => openAccess(row.id)}>
                  Open access
                </button>
              </article>
            ))
          )}
          {!loading && !accountsError && !shownRows.length && (
            <p className="account-directory-empty" role="status">
              No accounts match this group and search.
            </p>
          )}
        </section>
      )}
      {tab === 'requests' && (
        <AccountRequests
          key={`${profile?.id || 'unknown'}:${requestScope}`}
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
      {tab === 'access' && (
        <>
          {accountsError && (
            <p role="alert" className="admin-error">
              Accounts could not be loaded.{' '}
              <button
                type="button"
                className="admin-button"
                disabled={Boolean(busy)}
                onClick={() => run('accounts', load)}
              >
                <RefreshCw size={16} aria-hidden="true" />
                Try again
              </button>
            </p>
          )}
          <div className="account-access-intro">
            <h3>Access & permissions</h3>
            <p>
              Staff permissions are separate from member types. Open the account you want to manage.
            </p>
            <p>Showing: {groupInfo.label}.</p>
          </div>
          <div className="account-roster-filters">
            <label className="account-roster-search">
              <Search size={17} />
              <span className="sr-only">Search access accounts</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Find a name, account ID or staff role"
              />
            </label>
            <label>
              <span className="sr-only">Filter account access</span>
              <select
                value={accountFilter}
                onChange={(event) => setAccountFilter(event.target.value)}
              >
                <option value="all">All accounts</option>
                <option value="staff">Staff access</option>
                <option value="members">Members only</option>
                <option value="disabled">Disabled accounts</option>
              </select>
            </label>
          </div>
          <p className="account-roster-count" role="status">
            {shownRows.length} matching accounts
            {Object.keys(pending).length
              ? ` · ${Object.keys(pending).length} unsaved permission changes`
              : ''}
          </p>
          {loading ? (
            <p role="status">Loading people…</p>
          ) : (
            !accountsError &&
            shownRows.map((row) => {
              const own = row.id === user?.id;
              const editable = !own && canManageAccount(profile, row);
              const value = pending[row.id] || {
                permissions: row.permissions,
                staff_kinds: row.staff_kinds,
              };
              return (
                <details
                  className="admin-panel"
                  key={row.id}
                  open={query === row.id ? true : undefined}
                >
                  <summary>
                    {row.display_name || 'Person'}
                    {own ? ' (you)' : ''} ·{' '}
                    {row.is_owner
                      ? 'Owner'
                      : row.permissions.length
                        ? `${row.permissions.length} staff permissions`
                        : 'Portal only'}{' '}
                    · {row.is_active ? 'Enabled' : 'Disabled'}
                  </summary>
                  {row.is_owner ? (
                    <p>Owner access is protected and cannot be changed here.</p>
                  ) : (
                    <AccessChecklist
                      actor={profile}
                      value={value}
                      disabled={Boolean(busy) || !editable}
                      onChange={(next) => setPending((current) => ({ ...current, [row.id]: next }))}
                    />
                  )}
                  {!editable && !row.is_owner && (
                    <p>
                      {own
                        ? 'Another authorised manager must change your permissions.'
                        : 'You can manage only accounts whose permissions you also hold.'}
                    </p>
                  )}
                  <div className="admin-actions">
                    <button
                      className="admin-button"
                      type="button"
                      disabled={Boolean(busy) || !editable}
                      role="switch"
                      aria-checked={row.is_active}
                      onClick={() =>
                        run(row.id, async () => {
                          await invoke({
                            action: 'set_active',
                            user_id: row.id,
                            is_active: !row.is_active,
                          });
                          setRows((current) =>
                            current.map((item) =>
                              item.id === row.id ? { ...item, is_active: !row.is_active } : item,
                            ),
                          );
                          setNotice({ text: `Account ${row.is_active ? 'disabled' : 'enabled'}.` });
                        })
                      }
                    >
                      {row.is_active ? 'Disable access' : 'Enable access'}
                    </button>
                    <button
                      className="admin-button"
                      type="button"
                      disabled={Boolean(busy) || !row.is_active || (!editable && !own)}
                      onClick={() =>
                        run(`setup-${row.id}`, async () => {
                          await invoke({ action: 'send_setup', user_id: row.id });
                          setNotice({ text: 'A password reset email has been sent.' });
                        })
                      }
                    >
                      Send password reset
                    </button>
                  </div>
                  <DeleteAccount
                    actor={profile}
                    account={row}
                    disabled={Boolean(busy)}
                    hasPendingChanges={Boolean(pending[row.id])}
                    onDelete={(confirmation) =>
                      run(
                        `delete-${row.id}`,
                        async () => {
                          const result = await invoke({
                            action: 'delete',
                            user_id: row.id,
                            confirmation,
                          });
                          setRows((current) => current.filter((item) => item.id !== row.id));
                          setPending((current) => {
                            const remaining = { ...current };
                            delete remaining[row.id];
                            return remaining;
                          });
                          setNotice({ text: result.warning || 'Account deleted.' });
                        },
                        true,
                      )
                    }
                  />
                  {pending[row.id] && (
                    <button
                      className="admin-button primary"
                      disabled={Boolean(busy)}
                      onClick={() => save().catch(() => {})}
                    >
                      Save permissions
                    </button>
                  )}
                  {!row.permissions.length && !row.is_owner && (
                    <p>Portal account only. No staff areas assigned.</p>
                  )}
                </details>
              );
            })
          )}
          {!loading && !accountsError && !shownRows.length && (
            <p className="account-directory-empty" role="status">
              No accounts match these access filters.
            </p>
          )}
          <p className="admin-tv-help">
            People with “{PERMISSIONS.find(([id]) => id === 'users')[1]}” can grant only permissions
            they already have.
          </p>
        </>
      )}
    </div>
  );
}
