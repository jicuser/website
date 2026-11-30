import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import AccessChecklist from './AccessChecklist';
import { PERMISSIONS, STAFF_KINDS } from '../../../supabase/functions/_shared/access.js';
import {
  accountRequestDate,
  accountRequestFeatures,
  accountRequestRole,
  accountRequestSetup,
  matchesAccountRequest,
} from './accountRequests';

const EMPTY_ACCESS = { permissions: [], staff_kinds: [] };

export default function AccountRequests({
  requests,
  drafts,
  setDrafts,
  busy,
  loading,
  loadError,
  total,
  offset,
  hasMore,
  actor,
  onPage,
  onRefresh,
  onApprove,
  onReject,
}) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [confirmDecline, setConfirmDecline] = useState(false);
  const [now, setNow] = useState(Date.now);
  const heading = useRef(null);
  const queueHeading = useRef(null);
  const returnFocus = useRef(null);
  const previousSelection = useRef(null);
  const selected = requests.find((request) => request.id === selectedId);
  const visible = requests.filter((request) => matchesAccountRequest(request, search));
  const setup = accountRequestSetup(selected, now);
  const value = setup?.access || (selected ? drafts[selected.id] || EMPTY_ACCESS : EMPTY_ACCESS);
  const labels = PERMISSIONS.filter(([id]) => value.permissions.includes(id)).map(
    ([, label]) => label,
  );
  const roleLabels = STAFF_KINDS.filter(([id]) => value.staff_kinds.includes(id)).map(
    ([, label]) => label,
  );
  const requestedFeatures = accountRequestFeatures(selected?.requested_features);

  useEffect(() => {
    const until = setup?.processingUntil;
    if (until == null || until <= now) return;
    const currentTime = Date.now();
    if (until <= currentTime) {
      setNow(currentTime);
      return;
    }
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.min(until - currentTime + 50, 2_147_483_647),
    );
    return () => clearTimeout(timer);
  }, [setup?.processingUntil, now]);

  useEffect(() => {
    setConfirmDecline(false);
    if (selectedId && selected) heading.current?.focus({ preventScroll: true });
    else if (selectedId) {
      setSelectedId(null);
      queueHeading.current?.focus({ preventScroll: true });
    } else if (previousSelection.current) {
      const previous = returnFocus.current;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
      else queueHeading.current?.focus({ preventScroll: true });
    }
    previousSelection.current = selectedId;
  }, [selectedId, selected]);

  const closeReview = () => {
    setSelectedId(null);
    setConfirmDecline(false);
  };

  return (
    <section
      className="account-requests-workspace"
      aria-labelledby="account-requests-title"
      aria-busy={loading || busy === 'requests'}
    >
      <div className="account-requests-heading">
        <div>
          <h3 id="account-requests-title" ref={queueHeading} tabIndex={-1}>
            Pending requests
          </h3>
          <p>Review requests, choose access and finish account setup in one place.</p>
        </div>
        <button
          type="button"
          className="admin-button"
          onClick={onRefresh}
          disabled={Boolean(busy) || loading}
        >
          <RefreshCw size={16} aria-hidden="true" />
          Refresh
        </button>
      </div>
      {loadError ? (
        <div className="account-request-empty" role="alert">
          <Inbox size={28} aria-hidden="true" />
          <h4>Requests could not be loaded</h4>
          <p>Refresh to try again. No pending requests have been removed.</p>
        </div>
      ) : loading ? (
        <p role="status">Loading account requests…</p>
      ) : requests.length === 0 ? (
        <div className="account-request-empty" role="status">
          <CheckCircle2 size={30} aria-hidden="true" />
          <h4>No requests waiting</h4>
          <p>New sign-up requests will appear here for review before an account is created.</p>
          {offset > 0 && (
            <button
              type="button"
              className="admin-button"
              onClick={() => onPage(0)}
              disabled={Boolean(busy)}
            >
              Back to first page
            </button>
          )}
        </div>
      ) : (
        <div className={`account-request-layout${selected ? ' has-review' : ''}`}>
          <div className="account-request-queue">
            <label className="account-roster-search">
              <Search size={17} aria-hidden="true" />
              <span className="sr-only">Find a pending request</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Find a name, email or role"
              />
            </label>
            <p className="account-request-count" role="status">
              {search.trim()
                ? `${visible.length} matching requests on this page`
                : total == null
                  ? `${requests.length} requests shown · oldest first`
                  : `${offset + 1}–${offset + requests.length} of ${total} pending · oldest first`}
            </p>
            <ul className="account-request-list" aria-label="Pending account requests">
              {visible.map((request) => (
                <li key={request.id}>
                  <button
                    type="button"
                    aria-pressed={selectedId === request.id}
                    aria-label={`Review request from ${request.display_name}`}
                    disabled={Boolean(busy)}
                    onClick={(event) => {
                      returnFocus.current = event.currentTarget;
                      setSelectedId(request.id);
                    }}
                  >
                    <span className="account-request-avatar" aria-hidden="true">
                      {String(request.display_name || '?')
                        .trim()
                        .slice(0, 1)
                        .toUpperCase()}
                    </span>
                    <span className="account-request-list-body">
                      <strong>{request.display_name}</strong>
                      <span>{request.email}</span>
                      <small>
                        {request.status === 'approving'
                          ? 'Finishing account setup'
                          : accountRequestRole(request.requested_role)}{' '}
                        · {accountRequestDate(request.created_at)}
                      </small>
                    </span>
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {!visible.length && (
              <p className="account-request-count">
                No requests match this search on the current page.
              </p>
            )}
            {(offset > 0 || hasMore) && (
              <div className="account-request-pagination">
                <button
                  type="button"
                  className="admin-button"
                  disabled={Boolean(busy) || offset === 0}
                  onClick={() => {
                    setSearch('');
                    setSelectedId(null);
                    onPage(Math.max(0, offset - 25));
                  }}
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                  Previous
                </button>
                <button
                  type="button"
                  className="admin-button"
                  disabled={Boolean(busy) || !hasMore}
                  onClick={() => {
                    setSearch('');
                    setSelectedId(null);
                    onPage(offset + 25);
                  }}
                >
                  Next
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
          {selected ? (
            <article
              className="account-request-review"
              aria-labelledby="account-request-review-title"
            >
              <header>
                <button
                  type="button"
                  className="admin-button account-review-back"
                  onClick={closeReview}
                  disabled={Boolean(busy)}
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                  All requests
                </button>
                <span className="account-request-state">
                  {setup ? 'Finishing account setup' : 'Awaiting your decision'}
                </span>
              </header>
              <h4 id="account-request-review-title" ref={heading} tabIndex={-1}>
                {selected.display_name}
              </h4>
              <p className="account-request-email">{selected.email}</p>
              <dl className="account-request-facts">
                <div>
                  <dt>Requested account</dt>
                  <dd>{accountRequestRole(selected.requested_role)}</dd>
                </div>
                <div>
                  <dt>Received</dt>
                  <dd>{accountRequestDate(selected.created_at)}</dd>
                </div>
                {typeof selected.account_exists === 'boolean' && (
                  <div>
                    <dt>Account</dt>
                    <dd>
                      {selected.account_exists ? 'Already has an account' : 'New account request'}
                    </dd>
                  </div>
                )}
              </dl>
              {requestedFeatures.length > 0 && (
                <div className="account-request-purpose">
                  <h5>They would like to use</h5>
                  <ul>
                    {requestedFeatures.map((feature) => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                </div>
              )}
              {selected.message && (
                <div className="account-request-message">
                  <h5>Their message</h5>
                  <p>{selected.message}</p>
                </div>
              )}
              <div className="account-request-grant-summary">
                <ShieldCheck size={20} aria-hidden="true" />
                <div>
                  <h5>{setup ? 'Approved access' : 'Access added by this approval'}</h5>
                  <p>
                    {labels.length
                      ? `${labels.length} selected staff ${labels.length === 1 ? 'permission' : 'permissions'}. Existing access is kept.`
                      : setup
                        ? 'No extra staff tools approved. Existing access is kept.'
                        : 'Personal access for a new account. No extra staff tools selected.'}
                  </p>
                  {roleLabels.length > 0 && <p>Role labels: {roleLabels.join(', ')}.</p>}
                </div>
              </div>
              {labels.length > 0 && (
                <ul className="account-request-permissions" aria-label="Selected staff permissions">
                  {labels.map((label) => (
                    <li key={label}>
                      <Check size={14} aria-hidden="true" />
                      {label}
                    </li>
                  ))}
                </ul>
              )}
              {setup ? (
                <p className="account-request-delivery">
                  Access is locked to the reviewed choices while setup finishes. You can manage
                  permissions from the account once setup is complete.
                </p>
              ) : (
                <details className="account-request-access" key={selected.id}>
                  <summary>
                    Choose roles & staff tools{' '}
                    <span>
                      {value.permissions.length
                        ? `${value.permissions.length} selected`
                        : 'Optional'}
                    </span>
                  </summary>
                  <AccessChecklist
                    actor={actor}
                    value={value}
                    onChange={(next) =>
                      setDrafts((current) => ({ ...current, [selected.id]: next }))
                    }
                    disabled={Boolean(busy)}
                  />
                </details>
              )}
              <p className="account-request-delivery">
                {setup
                  ? setup.canResume
                    ? 'This request is approved, but setup is not complete. Resume using the approved access. The account will be checked before continuing.'
                    : 'This request is approved and account setup is in progress. Refresh to see the latest status. You can resume if this attempt does not finish.'
                  : selected.account_exists === true
                    ? 'Approval adds the selected permissions to this existing account. Use Access & permissions to remove existing access.'
                    : selected.account_exists === false
                      ? 'Approval creates the account and emails an invitation to this address. They must open the email to complete setup.'
                      : 'Approval creates an account and sends an invitation if one is needed. For existing accounts, selected permissions are added to current access.'}
              </p>
              {setup ? (
                <div className="admin-actions account-request-decisions">
                  <button
                    type="button"
                    className="admin-button primary"
                    disabled={Boolean(busy) || !setup.canResume}
                    onClick={() => onApprove(selected)}
                  >
                    <RefreshCw size={17} aria-hidden="true" />
                    {busy === `approve-${selected.id}`
                      ? 'Resuming setup…'
                      : setup.canResume
                        ? 'Resume account setup'
                        : 'Finishing account setup…'}
                  </button>
                  <button
                    type="button"
                    className="admin-button"
                    disabled={Boolean(busy)}
                    onClick={onRefresh}
                  >
                    Check setup status
                  </button>
                </div>
              ) : confirmDecline ? (
                <div
                  className="account-request-decline"
                  role="group"
                  aria-label="Confirm declined request"
                >
                  <p>Decline this request? No account or access will be created.</p>
                  <div className="admin-actions">
                    <button
                      type="button"
                      className="admin-button"
                      disabled={Boolean(busy)}
                      onClick={() => onReject(selected)}
                    >
                      {busy === `reject-${selected.id}` ? 'Declining…' : 'Decline request'}
                    </button>
                    <button
                      type="button"
                      className="admin-button"
                      disabled={Boolean(busy)}
                      onClick={() => setConfirmDecline(false)}
                    >
                      Keep reviewing
                    </button>
                  </div>
                </div>
              ) : (
                <div className="admin-actions account-request-decisions">
                  <button
                    type="button"
                    className="admin-button primary"
                    disabled={Boolean(busy)}
                    onClick={() => onApprove(selected)}
                  >
                    <UserPlus size={17} aria-hidden="true" />
                    {busy === `approve-${selected.id}`
                      ? 'Approving…'
                      : selected.account_exists === true
                        ? 'Approve access'
                        : selected.account_exists === false
                          ? 'Create account & send invitation'
                          : 'Approve request'}
                  </button>
                  <button
                    type="button"
                    className="admin-button"
                    disabled={Boolean(busy)}
                    onClick={() => setConfirmDecline(true)}
                  >
                    Decline
                  </button>
                </div>
              )}
            </article>
          ) : (
            <div className="account-request-start">
              <ShieldCheck size={34} aria-hidden="true" />
              <h4>Choose a request to review</h4>
              <p>
                See what they need and select their access in one place. Each request starts with no
                staff permissions selected.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
