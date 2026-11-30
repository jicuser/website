import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabaseClient';
import GoogleSignInButton from '@/components/account/GoogleSignInButton';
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
  const [name, setName] = useState('');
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
    setError('');
    setNotice('');
  };
  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    const form = new FormData(event.currentTarget);
    let options;
    if (mode !== 'password') {
      try {
        options = portalEmailOptions(mode, email, name, window.location.origin, returnTo);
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
          mode === 'create'
            ? 'Check your inbox and spam folder. Open the newest link to verify your address and finish setting up your account.'
            : 'If this email has an eligible account, check your inbox and spam folder for a sign-in link. Open the newest link.',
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
      <div className="portal-account-choices" role="group" aria-label="Account options">
        <button
          type="button"
          disabled={busy || auth.loading}
          aria-pressed={mode !== 'create'}
          onClick={() => changeMode('password')}
        >
          {mode === 'create' ? 'Back to sign in' : 'Existing account'}
        </button>
        <button
          type="button"
          disabled={busy || auth.loading}
          aria-pressed={mode === 'create'}
          onClick={() => changeMode('create')}
        >
          Create account
        </button>
      </div>
      <h2 id="portal-signin-title">
        {mode === 'create' ? 'Create your JIC account' : 'Welcome to your JIC account'}
      </h2>
      <p>
        {mode === 'create'
          ? 'Start with your name and email. Confirm your email to get started.'
          : mode === 'email'
            ? 'No password needed. Request a link to open your existing account.'
            : 'Sign in to your plans, family updates and account records.'}
      </p>
      {mode !== 'create' && (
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
      <form
        className="workspace-form"
        onSubmit={submit}
        aria-label={mode === 'create' ? 'Create a JIC account' : 'Portal sign in'}
      >
        <fieldset disabled={busy || auth.loading}>
          {mode === 'create' && (
            <label className="workspace-field">
              <span>Your name</span>
              <input
                name="display_name"
                autoComplete="name"
                minLength={2}
                maxLength={120}
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
          )}
          <label className="workspace-field">
            <span>Email address</span>
            <input
              name="email"
              type="email"
              autoComplete={mode === 'create' ? 'email' : 'username'}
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
            <label className="workspace-field">
              <span>Password</span>
              <input name="password" type="password" autoComplete="current-password" required />
            </label>
          )}
          <button type="submit" disabled={busy || (mode !== 'password' && wait > 0)}>
            {busy
              ? 'Please wait…'
              : mode !== 'password' && wait > 0
                ? `Request another link in ${wait}s`
                : mode === 'password'
                  ? 'Sign in'
                  : mode === 'create'
                    ? 'Email my account link'
                    : 'Email me a sign-in link'}
          </button>
        </fieldset>
      </form>
      {mode !== 'password' && wait > 0 && notice && (
        <p className="workspace-meta">You can request another link when the countdown ends.</p>
      )}
      {notice && (
        <div className="portal-signin-feedback" role="status">
          <strong>Check your email</strong>
          <p>{notice}</p>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <GoogleSignInButton returnTo={returnTo} disabled={busy || auth.loading} />
      <div className="portal-signin-help">
        {mode === 'password' && <Link to="/account/recovery">Forgot password?</Link>}
        <Link to="/account/request" state={{ email }}>
          Account help
        </Link>
      </div>
      {mode === 'create' && (
        <p className="workspace-meta">
          Family links and staff access are approved separately.{' '}
          <Link to="/privacy">Privacy information</Link>.
        </p>
      )}
      {returnTo && (
        <p className="workspace-meta">
          After signing in, you will return to {signInReturnLabel(returnTo)}.
        </p>
      )}
      <p className="workspace-meta">
        You can <Link to="/services">make a service enquiry</Link> without signing in.
      </p>
    </section>
  );
}
