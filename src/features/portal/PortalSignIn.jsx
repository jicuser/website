import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AccountRequestForm from '@/components/account/AccountRequestForm';
import { signInReturnLabel } from './signInFeedback';

export default function PortalSignIn({ auth, returnTo = '', initialMode = 'password' }) {
  const [requesting, setRequesting] = useState(initialMode === 'create');
  const [identifier, setIdentifier] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  function setRequestMode(value) {
    setRequesting(value);
    setShowPassword(false);
    setError('');
  }
  async function submit(event) {
    event.preventDefault();
    if (pending.current || requesting) return;
    const password = String(new FormData(event.currentTarget).get('password') || '');
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await auth.signInMember(identifier.trim(), password);
    } catch {
      setError('Sign-in failed. Check your details or contact the JIC team for help.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="portal-signin workspace-card" aria-labelledby="portal-signin-title">
      <h2 id="portal-signin-title">{requesting ? 'Request a JIC account' : 'Sign in'}</h2>
      {requesting ? (
        <>
          <p>The JIC team will review your request and arrange your login.</p>
          <AccountRequestForm
            initialEmail={identifier.includes('@') ? identifier : ''}
            disabled={auth.loading}
            onBusyChange={setBusy}
            returnTo={returnTo}
            onBackToSignIn={() => setRequestMode(false)}
          />
        </>
      ) : (
        <form className="workspace-form" onSubmit={submit} aria-label="Portal sign in">
          <fieldset disabled={busy || auth.loading}>
            <label className="workspace-field">
              <span>Username or email address</span>
              <input
                name="username"
                type="text"
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="username"
                maxLength={254}
                required
                value={identifier}
                onChange={(event) => {
                  setIdentifier(event.target.value);
                  setError('');
                }}
              />
            </label>
            <div className="workspace-field">
              <label htmlFor="portal-password">Password</label>
              <div className="portal-password-field">
                <input
                  id="portal-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  aria-controls="portal-password"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
            <button type="submit" disabled={busy}>
              {busy ? 'Please wait…' : 'Sign in'}
            </button>
          </fieldset>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="portal-signin-help">
        {!requesting && <Link to="/account/recovery">Need account help?</Link>}
        <button
          type="button"
          disabled={busy || auth.loading}
          onClick={() => setRequestMode(!requesting)}
        >
          {requesting ? 'Back to sign in' : 'Request an account'}
        </button>
      </div>
      {requesting && (
        <p className="workspace-meta">
          Already have an account? You can use this form to request additional access.{' '}
          <Link to="/privacy">Privacy information</Link>.
        </p>
      )}
      {returnTo && !requesting && (
        <p className="workspace-meta">
          After signing in, you will return to {signInReturnLabel(returnTo)}.
        </p>
      )}
    </section>
  );
}
