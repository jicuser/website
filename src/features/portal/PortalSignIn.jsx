import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabaseClient';
import { accountSetupCodeHref } from '@/lib/accountSetup';
import { ACCOUNT_EMAIL_ENABLED } from '@/features/account/emailDelivery';
import GoogleSignInButton from '@/components/account/GoogleSignInButton';
import AccountRequestForm from '@/components/account/AccountRequestForm';
import {
  emailLinkErrorMessage,
  emailLinkWait,
  isEmailRateLimit,
  portalEmailOptions,
  signInReturnLabel,
} from './signInFeedback';

export default function PortalSignIn({ auth, returnTo = '', initialMode = 'password' }) {
  const [mode, setMode] = useState(initialMode === 'create' ? 'create' : 'password');
  const [email, setEmail] = useState('');
  const [useUsername, setUseUsername] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const pending = useRef(false);
  const lastSent = useRef(null);
  const [clock, setClock] = useState(Date.now);
  const wait = emailLinkWait(lastSent.current, email, clock);
  useEffect(() => {
    if (!wait || mode === 'password') return undefined;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [wait, mode]);
  const changeMode = (value) => {
    setMode(value);
    setShowPassword(false);
    setError('');
    setNotice('');
  };
  async function submit(event) {
    event.preventDefault();
    if (pending.current || mode === 'create' || (mode === 'email' && !ACCOUNT_EMAIL_ENABLED))
      return;
    const form = new FormData(event.currentTarget);
    let options;
    if (mode !== 'password') {
      try {
        options = portalEmailOptions(mode, email, '', window.location.origin, returnTo);
      } catch (failure) {
        setNotice('');
        setError(failure.message);
        return;
      }
    }
    pending.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'password') {
        await auth.signInMember(email.trim(), String(form.get('password') || ''));
      } else {
        const remaining = emailLinkWait(lastSent.current, email);
        if (remaining) {
          setError(
            `Your last link request was recent. You can request another in ${remaining} seconds.`,
          );
          return;
        }
        const result = await supabase.auth.signInWithOtp(options);
        if (result.error) {
          if (isEmailRateLimit(result.error)) {
            lastSent.current = { email: email.trim().toLowerCase(), sentAt: Date.now() };
            setClock(Date.now());
          }
          setError(emailLinkErrorMessage(result.error, mode));
          return;
        }
        lastSent.current = { email: email.trim().toLowerCase(), sentAt: Date.now() };
        setClock(Date.now());
        setNotice(
          'If this email has an eligible account, check your inbox and spam folder for a sign-in link. Open the newest link.',
        );
      }
    } catch (failure) {
      setError(
        mode === 'password'
          ? 'Sign-in failed. Check your details or use password recovery.'
          : emailLinkErrorMessage(failure, mode),
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="portal-signin workspace-card" aria-labelledby="portal-signin-title">
      <h2 id="portal-signin-title">{mode === 'create' ? 'Request a JIC account' : 'Sign in'}</h2>
      {mode !== 'password' && (
        <p>
          {mode === 'create'
            ? 'The JIC team will review your request and arrange access.'
            : 'We’ll email a sign-in link to your account address.'}
        </p>
      )}
      {ACCOUNT_EMAIL_ENABLED && mode !== 'create' && (
        <div className="portal-signin-modes" aria-label="Sign-in method">
          {[
            ['password', 'Password'],
            ['email', 'Email sign-in link'],
          ].map(([id, label]) => (
            <button
              type="button"
              key={id}
              disabled={busy || auth.loading}
              aria-pressed={mode === id}
              onClick={() => changeMode(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {mode === 'create' ? (
        <AccountRequestForm initialEmail={email} disabled={auth.loading} onBusyChange={setBusy} />
      ) : (
        <form className="workspace-form" onSubmit={submit} aria-label="Portal sign in">
          <fieldset disabled={busy || auth.loading}>
            <label className="workspace-field">
              <span>{mode === 'password' && useUsername ? 'Username' : 'Email address'}</span>
              <input
                name="email"
                type={mode === 'password' && useUsername ? 'text' : 'email'}
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="username"
                maxLength={254}
                required
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setNotice('');
                  setError('');
                }}
              />
            </label>
            {mode === 'password' && (
              <button className="portal-identifier-toggle" type="button" onClick={() => { setUseUsername(value => !value); setEmail(''); setError(''); }}>
                {useUsername ? 'Use email instead' : 'Use username instead'}
              </button>
            )}
            {mode === 'password' && (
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
            )}
            <button type="submit" disabled={busy || (mode === 'email' && wait > 0)}>
              {busy
                ? 'Please wait…'
                : mode === 'email' && wait > 0
                  ? `Request another link in ${wait}s`
                  : mode === 'password'
                    ? 'Sign in'
                    : 'Email me a sign-in link'}
            </button>
          </fieldset>
        </form>
      )}
      {notice && (
        <div className="portal-signin-feedback" role="status">
          <strong>Check your email</strong>
          <p>{notice}</p>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {mode !== 'create' && (
        <GoogleSignInButton returnTo={returnTo} disabled={busy || auth.loading} />
      )}
      <div className="portal-signin-help">
        {mode === 'password' && <Link to="/account/recovery">Forgot password?</Link>}
        {mode === 'password' && (
          <Link to={accountSetupCodeHref(returnTo)}>First-time setup code</Link>
        )}
        <button
          type="button"
          disabled={busy || auth.loading}
          onClick={() => changeMode(mode === 'create' ? 'password' : 'create')}
        >
          {mode === 'create' ? 'Back to sign in' : 'Request an account'}
        </button>
      </div>
      {mode === 'create' && (
        <p className="workspace-meta">
          Already have an account? You can use this form to request additional access.{' '}
          <Link to="/privacy">Privacy information</Link>.
        </p>
      )}
      {returnTo && mode !== 'create' && (
        <p className="workspace-meta">
          After signing in, you will return to {signInReturnLabel(returnTo)}.
        </p>
      )}
    </section>
  );
}
