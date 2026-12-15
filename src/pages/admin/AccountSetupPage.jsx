import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import JamatiaLogo from '@/components/shell/JamatiaLogo';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/context/AuthContext';
import { passwordError, readSetupInvitation } from '@/lib/accountSetup';
import { portalDestination } from '@/lib/portalDestination';

const invitationError =
  'This invitation could not be accepted. It may have expired or already been used. Ask a JIC administrator for a new setup link.';

export default function AccountSetupPage() {
  const { refreshProfile, isAdmin } = useAuth();
  const [params] = useSearchParams();
  const invitation = useRef(null);
  if (invitation.current === null) invitation.current = readSetupInvitation(window.location.hash);
  const changing = !invitation.current.present && params.get('mode') === 'change';
  const codeMode = params.get('mode') === 'code';
  const codeEntry = useRef(!invitation.current.present && codeMode).current;
  const returnTo = codeMode ? portalDestination(params.get('next')) : '';
  const continueTo = returnTo || (isAdmin ? '/admin' : '/portal');
  const continueLabel = returnTo
    ? returnTo.startsWith('/fajr-club')
      ? 'Continue to Fajr attendance'
      : 'Continue to the page you opened'
    : isAdmin
      ? 'Return to staff workspace'
      : 'Continue to your portal';
  const [setupCode,setSetupCode]=useState('');
  const [enteringCode,setEnteringCode]=useState(codeEntry);
  const [awaitingInvitation, setAwaitingInvitation] = useState(Boolean(invitation.current.token));
  const [invitationAccepted, setInvitationAccepted] = useState(false);
  const acceptedIdentity = useRef(null);
  const mounted = useRef(false);
  const accepting = useRef(false);
  const passwordAttempt = useRef(0);
  const [account, setAccount] = useState(null);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    const cancelPendingPassword = () => {
      passwordAttempt.current += 1;
    };
    window.addEventListener('popstate', cancelPendingPassword);
    const clearFragment = () =>
      window.history.replaceState(
        window.history.state,
        '',
        changing ? '/admin/setup?mode=change' : '/admin/setup',
      );
    async function checkLink() {
      // A shared invitation is not consumed by loading the page or by a link preview.
      // Even an invalid invitation must never fall back to an existing browser account.
      if (codeEntry) { setAccount(null); setChecking(false); return; }
      if (invitation.current.present) {
        clearFragment();
        setAccount(null);
        if (!invitation.current.token) setError(invitationError);
        setChecking(false);
        return;
      }
      try {
        const params = new URLSearchParams(window.location.hash.slice(1));
        // Supabase consumes invitation/recovery tokens during client initialization.
        // Await it before verifying the resulting account with the auth server.
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (params.has('error') || params.has('error_code') || sessionError || !data.session)
          throw new Error(
            'This setup link has expired or has already been used. Ask a JIC administrator for a new setup link.',
          );
        const { data: verified, error: userError } = await supabase.auth.getUser();
        if (userError || !verified.user)
          throw new Error('Your account could not be verified. Please open a new setup link.');
        if (active) setAccount(verified.user);
      } catch (err) {
        if (active) setError(err.message || 'Your setup link could not be checked.');
      } finally {
        if (active) {
          clearFragment();
          setChecking(false);
        }
      }
    }
    checkLink();
    return () => {
      active = false;
      mounted.current = false;
      passwordAttempt.current += 1;
      window.removeEventListener('popstate', cancelPendingPassword);
    };
  }, [changing, codeEntry]);

  async function acceptInvitation() {
    if (accepting.current || (!invitation.current.token && !acceptedIdentity.current)) return;
    accepting.current = true;
    setBusy(true);
    setError('');
    setAccount(null);
    try {
      if (!acceptedIdentity.current) {
        // The hash is already Supabase's native token_hash; never hash it again.
        // Only this deliberate click may exchange it for a session.
        const { data, error: verificationError } = await supabase.auth.verifyOtp({
          token_hash: invitation.current.token,
          type: 'invite',
        });
        const expectedId = data?.user?.id;
        if (verificationError || !expectedId || data?.session?.user?.id !== expectedId)
          throw new Error(invitationError);
        // Verification consumes the invitation. A later network failure must retry
        // only the identity check, never discard the session and exchange it again.
        acceptedIdentity.current = expectedId;
        invitation.current.token = '';
        if (mounted.current) setInvitationAccepted(true);
      }
      const { data: verified, error: userError } = await supabase.auth.getUser();
      if (userError || verified.user?.id !== acceptedIdentity.current)
        throw new Error(invitationError);
      if (mounted.current) {
        setAwaitingInvitation(false);
        setAccount(verified.user);
      }
    } catch {
      if (mounted.current)
        setError(
          acceptedIdentity.current
            ? 'Your invitation was accepted, but your account could not be checked. Choose Continue setup to try again.'
            : invitationError,
        );
    } finally {
      accepting.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || !account) return;
    const problem = passwordError(password, confirmation);
    if (problem) {
      setError(problem);
      return;
    }
    const attempt = ++passwordAttempt.current;
    // Suspense can retain the old component while a new route is loading.
    // Check navigation as well as mount state before making a password mutation.
    const stillHere = () =>
      mounted.current &&
      passwordAttempt.current === attempt &&
      window.location.pathname === '/admin/setup';
    setBusy(true);
    setError('');
    try {
      // Recheck identity so a changed browser session cannot update another account.
      const { data, error: identityError } = await supabase.auth.getUser();
      if (!stillHere()) return;
      if (identityError || data.user?.id !== account.id)
        throw new Error('Your session changed. Please reopen your setup link.');
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      if (!stillHere()) return;
      setPassword('');
      setConfirmation('');
      setSaved(true);
      await refreshProfile().catch(() => {});
    } catch (err) {
      if (stillHere())
        setError(err.message || 'Your password could not be saved. Please try again.');
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <main className="admin-login-page">
      <section className="admin-login-card jic-popup-surface" aria-labelledby="account-setup-title">
        <div className="admin-login-topline">
          <Link
            to="/"
            className="admin-login-back"
            onClick={() => {
              passwordAttempt.current += 1;
            }}
          >
            <ArrowLeft size={16} />
            Website
          </Link>
          <span className="admin-login-secure">
            <ShieldCheck size={15} />
            {changing ? 'Account security' : 'Account setup'}
          </span>
        </div>
        <div className="admin-login-brand">
          <Link
            to="/"
            className="admin-login-logo"
            aria-label="Jamatia Islamic Centre home"
            onClick={() => {
              passwordAttempt.current += 1;
            }}
          >
            <JamatiaLogo variant="wordmark" />
          </Link>
          <div>
            <p>JAMATIA ISLAMIC CENTRE</p>
            <h1 id="account-setup-title">
              {enteringCode ? 'First-time setup' : awaitingInvitation
                ? 'Accept your invitation'
                : changing
                  ? 'Change password'
                  : 'Set your password'}
            </h1>
          </div>
        </div>
        {checking ? (
          <p role="status">Checking your account…</p>
        ) : saved ? (
          <div role="status">
            <p>Your password is saved.</p>
            <Link className="admin-button" to={continueTo}>
              {continueLabel}
            </Link>
          </div>
        ) : (
          <>
            {error && (
              <div className="admin-login-error" role="alert">
                {error}
              </div>
            )}
            {enteringCode ? (
              <form className="admin-login-form" onSubmit={event=>{
                event.preventDefault();
                const token=setupCode.trim();
                if(!/^[A-Za-z0-9_-]{16,2048}$/.test(token)){setError('Enter the current setup code from JIC.');return;}
                invitation.current={present:true,token};setSetupCode('');setEnteringCode(false);setAwaitingInvitation(true);acceptInvitation();
              }}>
                <p>Enter the private, one-time code from the JIC team, then choose your own password.</p>
                <label><span>Temporary setup code</span><input required type="password" autoComplete="one-time-code" maxLength={2048} value={setupCode} onChange={event=>setSetupCode(event.target.value)}/></label>
                <button>Continue setup</button>
              </form>
            ) : awaitingInvitation ? (
              <div className="admin-login-form">
                <p>
                  Continue only if this invitation was sent to you. You can then choose a password
                  for your JIC account.
                </p>
                <button type="button" disabled={busy} onClick={acceptInvitation}>
                  {busy
                    ? 'Checking your account…'
                    : invitationAccepted
                      ? 'Continue setup'
                      : 'Accept invitation'}
                </button>
              </div>
            ) : account ? (
              <form onSubmit={submit} className="admin-login-form">
                <p>
                  Set a password for <strong>{account.email}</strong>. Use at least 12 characters.
                </p>
                <label>
                  <span>New password</span>
                  <input
                    type="password"
                    required
                    minLength={12}
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </label>
                <label>
                  <span>Confirm password</span>
                  <input
                    type="password"
                    required
                    minLength={12}
                    autoComplete="new-password"
                    value={confirmation}
                    onChange={(event) => setConfirmation(event.target.value)}
                  />
                </label>
                <button disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
              </form>
            ) : (
              <Link className="admin-login-back" to="/admin/login">
                Staff sign in
              </Link>
            )}
          </>
        )}
        {!checking && !saved && !account && error && (
          <Link className="admin-login-back" to="/contact">
            Contact JIC for a new setup link
          </Link>
        )}
        {!checking && !saved && !account && !awaitingInvitation && !enteringCode && (
          <Link className="admin-login-back" to="/portal">
            Student and guardian sign in
          </Link>
        )}
      </section>
    </main>
  );
}
