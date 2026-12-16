import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Link2,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { ACCOUNT_EMAIL_ENABLED } from '@/features/account/emailDelivery';
import AccessChecklist from './AccessChecklist';
import AccountSetupLink from './AccountSetupLink';
import AdminAccountCredentials from './AdminAccountCredentials';
import { PERMISSIONS, STAFF_KINDS } from '../../../supabase/functions/_shared/access.js';
import {
  accountRequestDate,
  accountRequestFeatures,
  accountRequestLinkState,
  accountRequestRole,
  accountRequestSetup,
  matchesAccountRequest,
  privateAccountSetupResult,
} from './accountRequests.js';

const EMPTY_ACCESS = { permissions: [], staff_kinds: [] };

function approvalStatus(setup) {
  if (!setup) return 'Awaiting review';
  if (setup.canResume) return 'Approval paused';
  return setup.processingUntil ? 'Finishing approval' : 'Check approval status';
}

export default function AccountRequests(props) {
  return props.credentialsEnabled ? (
    <ManagedAccountRequests {...props} />
  ) : (
    <LegacyAccountRequests {...props} />
  );
}

function LegacyAccountRequests({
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
  scope = 'pending',
  onScope,
  onPage,
  onRefresh,
  onApprove,
  onReject,
  onGenerateSetupLink,
}) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [confirmDecline, setConfirmDecline] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [deliveries, setDeliveries] = useState({});
  const [privateSetup, setPrivateSetup] = useState(null);
  const [setupError, setSetupError] = useState('');
  const [setupNotice, setSetupNotice] = useState('');
  const mounted = useRef(false);
  const operation = useRef(0);
  const heading = useRef(null);
  const queueHeading = useRef(null);
  const returnFocus = useRef(null);
  const previousSelection = useRef(null);
  const selected = requests.find((request) => request.id === selectedId);
  const needsSetup = scope === 'needs_setup';
  const visible = requests.filter((request) => matchesAccountRequest(request, search));
  const setup = accountRequestSetup(selected, now);
  const linkState = accountRequestLinkState(selected, now);
  const value =
    setup?.access ||
    (needsSetup && selected
      ? {
          permissions: selected.requested_permissions || [],
          staff_kinds: selected.approved_staff_kinds || [],
        }
      : selected
        ? drafts[selected.id] || EMPTY_ACCESS
        : EMPTY_ACCESS);
  const delivery =
    ACCOUNT_EMAIL_ENABLED && selected ? deliveries[selected.id] || 'manual_link' : 'manual_link';
  const labels = PERMISSIONS.filter(([id]) => value.permissions.includes(id)).map(
    ([, label]) => label,
  );
  const roleLabels = STAFF_KINDS.filter(([id]) => value.staff_kinds.includes(id)).map(
    ([, label]) => label,
  );
  const requestedFeatures = accountRequestFeatures(selected?.requested_features);
  // Update list badges too, even when nobody has opened a request yet.
  const nextExpiry = Math.min(
    ...requests
      .map(
        (request) =>
          (needsSetup ? accountRequestLinkState : accountRequestSetup)(request, now)
            ?.processingUntil,
      )
      .filter((until) => Number.isFinite(until) && until > now),
  );
  const processingUntil = Number.isFinite(nextExpiry) ? nextExpiry : null;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      operation.current += 1;
    };
  }, []);

  useEffect(() => {
    const until = processingUntil;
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
  }, [processingUntil, now]);

  useEffect(() => {
    setConfirmDecline(false);
    if (privateSetup) return;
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
  }, [selectedId, selected, privateSetup]);

  const clearSetup = () => {
    operation.current += 1;
    setPrivateSetup(null);
    setSetupError('');
    setSetupNotice('');
  };

  const finishSetup = async (request, action) => {
    clearSetup();
    const currentOperation = operation.current;
    const result = await action();
    if (!mounted.current || operation.current !== currentOperation || !result) return;
    try {
      setPrivateSetup(privateAccountSetupResult(result, request));
    } catch (error) {
      setSetupError(error.message);
    }
  };

  const closeReview = () => {
    clearSetup();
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
            {needsSetup ? 'Accounts needing setup' : 'Pending requests'}
          </h3>
          <p>
            {needsSetup
              ? 'Approved new accounts that have not completed their first sign-in.'
              : 'Review requests, choose access and finish account setup in one place.'}
          </p>
        </div>
        <button
          type="button"
          className="admin-button"
          onClick={() => {
            clearSetup();
            onRefresh();
          }}
          disabled={Boolean(busy) || loading}
        >
          <RefreshCw size={16} aria-hidden="true" />
          Refresh
        </button>
      </div>
      <div className="account-request-scopes" role="group" aria-label="Account request queues">
        {[
          ['pending', 'Awaiting review'],
          ['needs_setup', 'Needs setup'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="admin-button"
            aria-pressed={scope === id}
            disabled={Boolean(busy) || loading}
            onClick={() => {
              clearSetup();
              if (scope !== id) onScope(id);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {setupError && (
        <p className="admin-error" role="alert">
          {setupError}
        </p>
      )}
      {setupNotice && <p role="status">{setupNotice}</p>}
      {privateSetup ? (
        <AccountSetupLink
          setup={privateSetup}
          onDismiss={clearSetup}
          onIdle={() => {
            clearSetup();
            setSetupNotice(
              'The setup link was hidden after five idle minutes. This only clears it from this view. Open Needs setup if you need another link.',
            );
          }}
        />
      ) : loadError ? (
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
          <h4>{needsSetup ? 'No accounts need setup' : 'No requests waiting'}</h4>
          <p>
            {needsSetup
              ? 'New accounts awaiting their first sign-in will appear here after approval.'
              : 'New account requests will appear here for review before an account is created.'}
          </p>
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
              <span className="sr-only">
                {needsSetup ? 'Find an account needing setup' : 'Find a pending request'}
              </span>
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
                  : `${offset + 1}–${offset + requests.length} of ${total} ${needsSetup ? 'needing setup' : 'pending'} · oldest first`}
            </p>
            <ul
              className="account-request-list"
              aria-label={needsSetup ? 'Accounts needing setup' : 'Pending account requests'}
            >
              {visible.map((request) => (
                <li key={request.id}>
                  <button
                    type="button"
                    aria-pressed={selectedId === request.id}
                    aria-label={`${needsSetup ? 'Manage setup for' : 'Review request from'} ${request.display_name}`}
                    disabled={Boolean(busy)}
                    onClick={(event) => {
                      clearSetup();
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
                        {needsSetup
                          ? 'Awaiting first sign-in'
                          : approvalStatus(accountRequestSetup(request, now))}{' '}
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
                  {needsSetup ? 'Awaiting first sign-in' : approvalStatus(setup)}
                </span>
              </header>
              <h4 id="account-request-review-title" ref={heading} tabIndex={-1}>
                {selected.display_name}
              </h4>
              <p className="account-request-email">{selected.email}</p>
              <dl className="account-request-facts">
                {selected.requested_role && selected.requested_role !== 'member' && (
                  <div>
                    <dt>Previous request note</dt>
                    <dd>{accountRequestRole(selected.requested_role)} (not approved access)</dd>
                  </div>
                )}
                <div>
                  <dt>Received</dt>
                  <dd>{accountRequestDate(selected.created_at)}</dd>
                </div>
                {typeof selected.account_exists === 'boolean' && (
                  <div>
                    <dt>Account</dt>
                    <dd>
                      {selected.account_exists
                        ? setup
                          ? 'An account matches this email'
                          : 'Already has an account'
                        : 'New account request'}
                    </dd>
                  </div>
                )}
              </dl>
              {requestedFeatures.length > 0 && (
                <div className="account-request-purpose">
                  <h5>Requested previously (not approved access)</h5>
                  <ul>
                    {requestedFeatures.map((feature) => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                </div>
              )}
              {selected.message && (
                <div className="account-request-message">
                  <h5>Request details</h5>
                  <p className="account-request-detail-text">{selected.message}</p>
                </div>
              )}
              <div className="account-request-grant-summary">
                <ShieldCheck size={20} aria-hidden="true" />
                <div>
                  <h5>
                    {setup || needsSetup ? 'Approved access' : 'Access added by this approval'}
                  </h5>
                  <p>
                    {labels.length
                      ? `${labels.length} selected staff ${labels.length === 1 ? 'permission' : 'permissions'}. Existing access is kept.`
                      : setup || needsSetup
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
              {needsSetup ? (
                <p className="account-request-delivery">
                  This account was created from an approved request. A new setup link is available
                  only while it has not completed its first sign-in. Existing accounts use their
                  usual sign-in or password reset.
                </p>
              ) : setup ? (
                <p className="account-request-delivery">
                  Access is locked to the reviewed choices while setup finishes. You can manage
                  permissions from the account once setup is complete.
                </p>
              ) : (
                <details className="account-request-access" key={selected.id}>
                  <summary>
                    Choose roles and staff permissions{' '}
                    <span>
                      {value.permissions.length
                        ? `${value.permissions.length} selected`
                        : 'Optional'}
                    </span>
                  </summary>
                  <p>
                    A site owner can set the account type (member, student, parent or guardian,
                    volunteer) in Account details after approval. Portal sections are managed on the
                    approved account.
                  </p>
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
              {ACCOUNT_EMAIL_ENABLED &&
                !setup &&
                !needsSetup &&
                selected.account_exists !== true && (
                  <fieldset className="account-request-delivery-options" disabled={Boolean(busy)}>
                    <legend>How should they finish setup?</legend>
                    <label>
                      <input
                        type="radio"
                        name={`delivery-${selected.id}`}
                        value="manual_link"
                        checked={delivery === 'manual_link'}
                        onChange={() =>
                          setDeliveries((current) => ({ ...current, [selected.id]: 'manual_link' }))
                        }
                      />
                      <span>
                        <strong>One-time setup link</strong>
                        <small>Copy a private link to share directly.</small>
                      </span>
                    </label>
                    <label>
                      <input
                        type="radio"
                        name={`delivery-${selected.id}`}
                        value="email"
                        checked={delivery === 'email'}
                        onChange={() =>
                          setDeliveries((current) => ({ ...current, [selected.id]: 'email' }))
                        }
                      />
                      <span>
                        <strong>Email invitation</strong>
                        <small>Request an invitation through the email service.</small>
                      </span>
                    </label>
                  </fieldset>
                )}
              <p className="account-request-delivery">
                {needsSetup
                  ? linkState?.canGenerate
                    ? 'Create another one-time link for this same account if the previous link expired or was lost.'
                    : 'Setup is being checked or is no longer available. Refresh before trying again.'
                  : setup
                    ? setup.canResume
                      ? 'Approval paused before it finished. Resume using the access already selected. The server checks for a matching account before continuing.'
                      : setup.processingUntil
                        ? 'Approval is in progress. Check the latest status before doing anything else.'
                        : 'The current approval status could not be confirmed. Check the latest status before continuing.'
                    : selected.account_exists === true
                      ? 'Approval adds the selected permissions to this existing account. Use Access & permissions to remove existing access.'
                      : delivery === 'manual_link'
                        ? 'Approval creates a new account and provides a private setup link. If this person already has an account, their selected access is added without creating a sign-in link.'
                        : 'Approval creates a new account and requests an invitation email. Existing accounts keep their usual sign-in and receive the selected extra access.'}
              </p>
              {needsSetup ? (
                <div className="admin-actions account-request-decisions">
                  <button
                    type="button"
                    className="admin-button primary"
                    disabled={Boolean(busy) || !linkState?.canGenerate}
                    onClick={() => finishSetup(selected, () => onGenerateSetupLink(selected))}
                  >
                    <Link2 size={17} aria-hidden="true" />
                    {busy === `setup-link-${selected.id}`
                      ? 'Preparing setup link…'
                      : 'Create another setup link'}
                  </button>
                </div>
              ) : setup ? (
                <div className="admin-actions account-request-decisions">
                  {(setup.canResume || busy === `approve-${selected.id}`) && (
                    <button
                      type="button"
                      className="admin-button primary"
                      disabled={Boolean(busy) || !setup.canResume}
                      onClick={() => finishSetup(selected, () => onApprove(selected))}
                    >
                      <RefreshCw size={17} aria-hidden="true" />
                      {busy === `approve-${selected.id}`
                        ? 'Resuming setup…'
                        : 'Resume account setup'}
                    </button>
                  )}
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
                    onClick={() => finishSetup(selected, () => onApprove(selected, delivery))}
                  >
                    <UserPlus size={17} aria-hidden="true" />
                    {busy === `approve-${selected.id}`
                      ? 'Approving…'
                      : selected.account_exists === true
                        ? 'Approve access'
                        : delivery === 'manual_link'
                          ? 'Create account & one-time link'
                          : 'Approve & request email invitation'}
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
              <h4>
                {needsSetup ? 'Choose an account to finish setup' : 'Choose a request to review'}
              </h4>
              <p>
                {needsSetup
                  ? 'Recover a lost or expired setup link for an approved new account. This does not create another account.'
                  : 'See what they need and select their access in one place. Each request starts with no staff permissions selected.'}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ManagedAccountRequests({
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
  scope = 'pending',
  onScope,
  onPage,
  onRefresh,
  onApprove,
  onHold,
  onResume,
  onDeleteRequest,
  onCredentialSaved,
  onStateChange,
}) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formState, setFormState] = useState({ dirty: false, busy: false });
  const [now, setNow] = useState(Date.now);
  const heading = useRef(null);
  const selected = requests.find((request) => request.id === selectedId);
  const visible = requests.filter((request) => matchesAccountRequest(request, search));
  const needsSetup = scope === 'needs_setup';
  const setup = accountRequestSetup(selected, now);
  const working = Boolean(busy) || formState.busy;
  const navigationBlocked = working || formState.dirty;
  const access = setup?.access || (selected ? drafts[selected.id] || EMPTY_ACCESS : EMPTY_ACCESS);

  useEffect(() => {
    onStateChange?.(formState);
  }, [formState, onStateChange]);
  useEffect(() => () => onStateChange?.({ dirty: false, busy: false }), [onStateChange]);
  useEffect(() => {
    const until = setup?.processingUntil;
    if (!until || until <= now) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, until - Date.now() + 50));
    return () => clearTimeout(timer);
  }, [setup?.processingUntil, now]);
  useEffect(() => {
    setConfirmDelete(false);
    if (selectedId && !selected) setSelectedId(null);
    else if (selectedId) heading.current?.focus({ preventScroll: true });
  }, [selectedId, selected]);

  const requestState = (request) =>
    request.status === 'held'
      ? 'On hold'
      : request.status === 'approving'
        ? 'Finishing approval'
        : needsSetup
          ? 'Needs username & password'
          : 'Awaiting review';
  const deletable = selected && ['pending', 'held', 'rejected'].includes(selected.status);

  return (
    <section
      className="account-requests-workspace"
      aria-labelledby="account-requests-title"
      aria-busy={loading || working}
    >
      <div className="account-requests-heading">
        <div>
          <h3 id="account-requests-title">Account requests</h3>
          <p>Create an account, put a request on hold or remove it from this queue.</p>
        </div>
        <button
          className="admin-button"
          type="button"
          disabled={navigationBlocked || loading}
          onClick={onRefresh}
        >
          <RefreshCw size={16} aria-hidden="true" />
          Refresh
        </button>
      </div>
      <div className="account-request-scopes" role="group" aria-label="Account request queues">
        {[
          ['pending', 'Awaiting review'],
          ['needs_setup', 'Needs setup'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="admin-button"
            aria-pressed={scope === id}
            disabled={navigationBlocked || loading}
            onClick={() => {
              setSelectedId(null);
              onScope(id);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {loadError ? (
        <p className="admin-error" role="alert">
          Requests could not be loaded. Refresh to try again.
        </p>
      ) : loading ? (
        <p role="status">Loading account requests…</p>
      ) : !requests.length ? (
        <div className="account-request-empty" role="status">
          <CheckCircle2 size={28} aria-hidden="true" />
          <h4>{needsSetup ? 'No accounts need setup' : 'No requests waiting'}</h4>
          {offset > 0 && (
            <button className="admin-button" type="button" onClick={() => onPage(0)}>
              Back to first page
            </button>
          )}
        </div>
      ) : (
        <div className={`account-request-layout${selected ? ' has-review' : ''}`}>
          <div className="account-request-queue">
            <label className="account-roster-search">
              <Search size={17} aria-hidden="true" />
              <span className="sr-only">Find an account request</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Find a name or email"
              />
            </label>
            <p className="account-request-count" role="status">
              {search.trim()
                ? `${visible.length} matching requests`
                : total == null
                  ? `${requests.length} requests shown`
                  : `${offset + 1}–${offset + requests.length} of ${total}`}
            </p>
            <ul className="account-request-list" aria-label="Account requests">
              {visible.map((request) => (
                <li key={request.id}>
                  <button
                    type="button"
                    aria-pressed={selectedId === request.id}
                    aria-label={`Review request from ${request.display_name}`}
                    disabled={navigationBlocked}
                    onClick={() => setSelectedId(request.id)}
                  >
                    <span className="account-request-list-body">
                      <strong>{request.display_name}</strong>
                      <span>{request.email}</span>
                      <small>
                        {requestState(request)} · {accountRequestDate(request.created_at)}
                      </small>
                    </span>
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {!visible.length && <p>No requests match this search.</p>}
            {(offset > 0 || hasMore) && (
              <div className="account-request-pagination">
                <button
                  className="admin-button"
                  type="button"
                  disabled={navigationBlocked || offset === 0}
                  onClick={() => {
                    setSelectedId(null);
                    onPage(Math.max(0, offset - 25));
                  }}
                >
                  Previous
                </button>
                <button
                  className="admin-button"
                  type="button"
                  disabled={navigationBlocked || !hasMore}
                  onClick={() => {
                    setSelectedId(null);
                    onPage(offset + 25);
                  }}
                >
                  Next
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
                  className="admin-button account-review-back"
                  type="button"
                  disabled={navigationBlocked}
                  onClick={() => setSelectedId(null)}
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                  All requests
                </button>
                <span className="account-request-state">{requestState(selected)}</span>
              </header>
              <h4 id="account-request-review-title" ref={heading} tabIndex={-1}>
                {selected.display_name}
              </h4>
              <p className="account-request-email">{selected.email}</p>
              {selected.message && (
                <div className="account-request-message">
                  <h5>Request details</h5>
                  <p>{selected.message}</p>
                </div>
              )}
              {!needsSetup && !setup && (
                <details className="account-request-access">
                  <summary>
                    Choose roles and staff permissions{' '}
                    <span>{access.permissions.length || 'Optional'}</span>
                  </summary>
                  <AccessChecklist
                    actor={actor}
                    value={access}
                    disabled={working || formState.locked}
                    onChange={(next) =>
                      setDrafts((current) => ({ ...current, [selected.id]: next }))
                    }
                  />
                </details>
              )}
              {formState.dirty && (
                <p className="account-edit-note">
                  Save or clear these changes before choosing another request.
                </p>
              )}
              {setup && selected.delivery === 'admin_password' ? (
                typeof selected.credential_operation_id === 'string' &&
                typeof selected.credential_username === 'string' ? (
                  <AdminAccountCredentials
                    key={selected.id}
                    request={selected}
                    operationId={selected.credential_operation_id}
                    initialUsername={selected.credential_username}
                    access={setup.access}
                    disabled={Boolean(busy) || !setup.canResume}
                    onStateChange={setFormState}
                    onSaved={(result) => onCredentialSaved(result, selected)}
                  />
                ) : (
                  <div className="account-request-delivery">
                    <p>Account creation is in progress. Refresh to check its status.</p>
                    <button
                      className="admin-button"
                      type="button"
                      disabled={working}
                      onClick={onRefresh}
                    >
                      Check setup status
                    </button>
                  </div>
                )
              ) : setup ? (
                <div className="account-request-delivery">
                  <p>
                    Approval has started. Finish the existing approval before setting sign-in
                    details.
                  </p>
                  <div className="admin-actions">
                    <button
                      className="admin-button primary"
                      type="button"
                      disabled={working || !setup.canResume}
                      onClick={() => onApprove(selected)}
                    >
                      Resume account setup
                    </button>
                    <button
                      className="admin-button"
                      type="button"
                      disabled={working}
                      onClick={onRefresh}
                    >
                      Check setup status
                    </button>
                  </div>
                </div>
              ) : needsSetup ? (
                typeof selected.auth_user_id === 'string' ? (
                  <AdminAccountCredentials
                    key={selected.id}
                    accountId={selected.auth_user_id}
                    initialUsername={selected.username || ''}
                    requirePassword
                    disabled={Boolean(busy)}
                    onStateChange={setFormState}
                    onSaved={(result) => onCredentialSaved(result, selected)}
                  />
                ) : (
                  <p role="status">Refresh to confirm which account needs setup.</p>
                )
              ) : selected.account_exists === true ? (
                <div className="account-request-delivery">
                  <p>
                    {selected.status === 'held'
                      ? 'Resume this request before approving access.'
                      : 'This person already has an account. Approve the selected access for that account.'}
                  </p>
                  <button
                    className="admin-button primary"
                    type="button"
                    disabled={working || selected.status === 'held'}
                    onClick={() => onApprove(selected)}
                  >
                    Approve access
                  </button>
                </div>
              ) : (
                <AdminAccountCredentials
                  key={selected.id}
                  request={selected}
                  access={access}
                  disabled={Boolean(busy) || confirmDelete}
                  onStateChange={setFormState}
                  onSaved={(result) => onCredentialSaved(result, selected)}
                />
              )}
              {deletable &&
                (confirmDelete ? (
                  <div
                    className="account-request-decline"
                    role="group"
                    aria-label="Confirm request deletion"
                  >
                    <p>
                      Delete this request from the queue? Its private admin record and any existing
                      account are kept.
                    </p>
                    <div className="admin-actions">
                      <button
                        className="admin-button"
                        type="button"
                        disabled={working}
                        onClick={() => onDeleteRequest(selected)}
                      >
                        Delete request
                      </button>
                      <button
                        className="admin-button"
                        type="button"
                        disabled={working}
                        onClick={() => setConfirmDelete(false)}
                      >
                        Keep request
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="admin-actions account-request-decisions">
                    <button
                      className="admin-button"
                      type="button"
                      disabled={working || formState.dirty}
                      onClick={() =>
                        selected.status === 'held' ? onResume(selected) : onHold(selected)
                      }
                    >
                      {selected.status === 'held' ? 'Resume request' : 'Hold'}
                    </button>
                    <button
                      className="admin-button"
                      type="button"
                      disabled={working || formState.dirty}
                      onClick={() => setConfirmDelete(true)}
                    >
                      Delete
                    </button>
                  </div>
                ))}
            </article>
          ) : (
            <div className="account-request-start">
              <Inbox size={30} aria-hidden="true" />
              <h4>Choose a request</h4>
              <p>Open a name to review their details.</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
