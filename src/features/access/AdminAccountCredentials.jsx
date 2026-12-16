import React, { useEffect, useId, useRef, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { usernameValue } from '@/lib/usernameLogin';

const EMPTY_ACCESS = { permissions: [], staff_kinds: [] };
const OPERATION_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export async function invokeAccountCredentials(body) {
  const { data, error } = await supabase.functions.invoke('admin-account-credentials', { body });
  if (!error && data?.ok === true) return data;
  const details = error
    ? await error.context
        ?.clone?.()
        .json()
        .catch(() => null)
    : data;
  const message = typeof details?.error === 'string' ? details.error : '';
  const safeMessage =
    message && message.length <= 240 && (!body.password || !message.includes(body.password))
      ? message
      : 'The account change could not be confirmed. Please try again.';
  const failure = new Error(safeMessage);
  failure.retrySameOperation =
    details?.operation_status !== 'failed' || details?.retryable === true;
  if (
    details?.operation_status === 'pending' &&
    details.requested_operation_id === body.operation_id &&
    typeof details.operation_id === 'string' &&
    OPERATION_ID.test(details.operation_id)
  )
    failure.operationId = details.operation_id;
  failure.passwordRejected = Boolean(failure.operationId && details?.password_rejected === true);
  throw failure;
}

/** Passwords live only in this mounted form and its current in-memory retry. */
export default function AdminAccountCredentials({
  accountId,
  request,
  initialUsername = '',
  operationId = '',
  access = EMPTY_ACCESS,
  requirePassword = false,
  disabled = false,
  onSaved,
  onStateChange,
}) {
  const creating = !accountId;
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState(initialUsername || '');
  const [savedUsername, setSavedUsername] = useState(initialUsername || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retryPending, setRetryPending] = useState(false);
  const [passwordRejected, setPasswordRejected] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const attempt = useRef(null);
  const lock = useRef(false);
  const mounted = useRef(false);
  const helpId = useId();
  const dirty = Boolean(
    username !== savedUsername || password || displayName || email || retryPending,
  );
  const passwordRequired = creating || requirePassword;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      attempt.current = null;
    };
  }, []);
  useEffect(() => {
    onStateChange?.({ dirty, busy, locked: retryPending });
  }, [dirty, busy, retryPending, onStateChange]);
  useEffect(() => () => onStateChange?.({ dirty: false, busy: false }), [onStateChange]);

  const clearDraft = () => {
    if (lock.current || retryPending) return;
    attempt.current = null;
    setUsername(savedUsername);
    setDisplayName('');
    setEmail('');
    setPassword('');
    setShowPassword(false);
    setPasswordRejected(false);
    setError('');
    setNotice('');
  };

  const save = async (event) => {
    event.preventDefault();
    if (disabled || lock.current) return;
    if (passwordRejected) {
      if (password.length < 12 || new TextEncoder().encode(password).length > 72) {
        setError('Choose a new password with at least 12 characters.');
        return;
      }
      attempt.current = { ...attempt.current, password };
    }
    if (!attempt.current) {
      const alias = usernameValue(username);
      if (!alias) {
        setError('Choose a username with 3–32 letters, numbers, dots, underscores or hyphens.');
        return;
      }
      if ((passwordRequired || password) && password.length < 12) {
        setError('Use a password with at least 12 characters.');
        return;
      }
      if (new TextEncoder().encode(password).length > 72) {
        setError('This password is too long. Use fewer characters.');
        return;
      }
      attempt.current = {
        action: creating ? 'create_account' : 'set_credentials',
        operation_id: operationId || crypto.randomUUID(),
        username: alias,
        ...(password ? { password } : {}),
        ...(creating
          ? {
              display_name: request?.display_name || displayName.trim() || alias,
              ...(request?.email || email.trim() ? { email: request?.email || email.trim() } : {}),
              ...(request ? { request_id: request.id } : {}),
              permissions: [...(access.permissions || [])],
              staff_kinds: [...(access.staff_kinds || [])],
            }
          : { account_id: accountId }),
      };
    }
    lock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    let result;
    try {
      result = await invokeAccountCredentials(attempt.current);
      if (!mounted.current) return;
      if (
        typeof result.account_id !== 'string' ||
        !OPERATION_ID.test(result.account_id) ||
        (!creating && result.account_id !== accountId) ||
        result.username !== attempt.current.username ||
        result.requested_operation_id !== attempt.current.operation_id ||
        typeof result.operation_id !== 'string' ||
        !OPERATION_ID.test(result.operation_id) ||
        result.operation_status !== 'done'
      ) {
        const failure = new Error('The saved account could not be confirmed. Retry this save.');
        failure.retrySameOperation = true;
        throw failure;
      }
      if (!mounted.current) return;
      attempt.current = null;
      setRetryPending(false);
      setPasswordRejected(false);
      setSavedUsername(result.username);
      setUsername(result.username);
      setDisplayName('');
      setEmail('');
      setPassword('');
      setShowPassword(false);
      setNotice(creating ? 'Account created.' : 'Sign-in details saved.');
      try {
        await onSaved?.(result);
      } catch {
        if (mounted.current)
          setNotice('Sign-in details saved. Refresh accounts to load the latest details.');
      }
    } catch (failure) {
      if (!mounted.current) return;
      setError(failure.message);
      setRetryPending(failure.retrySameOperation !== false);
      setPasswordRejected(failure.passwordRejected === true);
      if (failure.retrySameOperation === false) attempt.current = null;
      else if (failure.operationId && attempt.current)
        attempt.current = { ...attempt.current, operation_id: failure.operationId };
      if (failure.passwordRejected && attempt.current) {
        attempt.current = { ...attempt.current, password: '' };
        setPassword('');
        setShowPassword(false);
      }
      return;
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const blocked = disabled || busy;
  const fieldsBlocked = blocked || retryPending;
  return (
    <section
      className="account-person-section admin-credentials"
      aria-label="Username and password"
    >
      <h4>{creating ? 'Create account' : 'Username & password'}</h4>
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="admin-success" role="status">
          {notice}
        </p>
      )}
      {passwordRejected ? (
        <p role="status">Enter a new password to finish this account change.</p>
      ) : (
        retryPending && (
          <p role="status">Save status is unconfirmed. Retry to check this same save.</p>
        )
      )}
      <form className="admin-credentials-form" onSubmit={save}>
        <label>
          Username
          <input
            value={username}
            maxLength={32}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            disabled={fieldsBlocked || Boolean(operationId)}
            onChange={(event) => setUsername(event.target.value)}
            required
          />
        </label>
        <label>
          {creating || requirePassword ? 'Password' : 'New password'}
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            minLength={12}
            maxLength={72}
            autoComplete="new-password"
            aria-describedby={helpId}
            disabled={blocked || (retryPending && !passwordRejected)}
            onChange={(event) => setPassword(event.target.value)}
            required={passwordRequired}
          />
        </label>
        <p id={helpId} className="account-request-delivery">
          {passwordRequired
            ? 'Use at least 12 characters.'
            : 'Use at least 12 characters, or leave blank to keep the current password.'}
        </p>
        <div className="admin-actions">
          <button
            className="admin-button"
            type="button"
            aria-pressed={showPassword}
            disabled={blocked}
            onClick={() => setShowPassword((value) => !value)}
          >
            {showPassword ? 'Hide password' : 'Show password'}
          </button>
        </div>
        {creating && !request && (
          <details className="account-request-access">
            <summary>Details (optional)</summary>
            <label>
              Full name
              <input
                value={displayName}
                maxLength={120}
                autoComplete="name"
                disabled={fieldsBlocked}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </label>
            <label>
              Email address
              <input
                type="email"
                value={email}
                maxLength={254}
                autoComplete="email"
                disabled={fieldsBlocked}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
          </details>
        )}
        <div className="admin-actions">
          <button className="admin-button primary" disabled={blocked || (!creating && !dirty)}>
            {busy
              ? 'Saving…'
              : retryPending
                ? 'Retry save'
                : creating
                  ? operationId
                    ? 'Finish account creation'
                    : 'Create account'
                  : 'Save sign-in details'}
          </button>
          <button
            className="admin-button"
            type="button"
            disabled={blocked || retryPending || !dirty}
            onClick={clearDraft}
          >
            Clear changes
          </button>
        </div>
      </form>
    </section>
  );
}
