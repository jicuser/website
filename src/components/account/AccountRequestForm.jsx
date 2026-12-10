import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import HumanCheck from '@/components/HumanCheck';
import { supabase } from '@/lib/supabaseClient';
import { FAJR_CLUB_NAME } from '@/features/fajr-club/model';
import {
  ACCOUNT_REQUEST_ROLES,
  ACCOUNT_REQUEST_FEATURES,
  accountRequestPayload,
} from '../../../supabase/functions/_shared/account-request.mjs';
import '@/features/account/account-request.css';

export default function AccountRequestForm({
  initialEmail = '',
  initialName = '',
  disabled = false,
  onBusyChange,
}) {
  const protection = useRef(null);
  const submitting = useRef(false);
  const [form, setForm] = useState({
    display_name: initialName,
    email: initialEmail,
    requested_role: 'member',
    requested_features: [],
    message: '',
    website: '',
    consent: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const change = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  const toggleFeature = (value) =>
    setForm((current) => ({
      ...current,
      requested_features: current.requested_features.includes(value)
        ? current.requested_features.filter((item) => item !== value)
        : [...current.requested_features, value],
    }));
  async function submit(event) {
    event.preventDefault();
    if (submitting.current || disabled) return;
    setError('');
    let body;
    try {
      body = { ...accountRequestPayload(form), security: protection.current.proof() };
    } catch (failure) {
      setError(failure.message);
      return;
    }
    submitting.current = true;
    setBusy(true);
    onBusyChange?.(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('request-access', {
        body,
      });
      if (invokeError || !data?.ok) {
        throw new Error(
          invokeError?.context?.status === 429
            ? 'Too many requests. Please try again in an hour.'
            : 'Your request could not be saved. Please try again or contact the office.',
        );
      }
      setSent(true);
    } catch (failure) {
      setError(failure.message || 'Your request could not be saved. Please try again.');
    } finally {
      submitting.current = false;
      protection.current?.reset();
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  if (sent)
    return (
      <section
        className="account-request-receipt"
        role="status"
        aria-labelledby="account-request-receipt-title"
      >
        <span className="account-request-receipt-mark">
          <Check aria-hidden="true" size={28} />
        </span>
        <h3 id="account-request-receipt-title">Your request is with the JIC team</h3>
        <p>
          An admin will review your request and choose your access. If approved, the team will
          create your account and contact you with a secure setup link.
        </p>
        <p className="workspace-meta">
          If this email already has a pending request, it remains in the same review queue. Please
          do not submit another.
        </p>
        <Link className="workspace-button" to="/portal">
          Back to sign in
        </Link>
      </section>
    );
  return (
    <form
      className="workspace-form account-request-form"
      aria-label="Request a JIC account"
      onSubmit={submit}
    >
      <ol className="account-request-steps" aria-label="How account requests work">
        <li>
          <UserPlus size={18} aria-hidden="true" />
          <span>Your request</span>
        </li>
        <li>
          <ShieldCheck size={18} aria-hidden="true" />
          <span>Admin review</span>
        </li>
        <li>
          <KeyRound size={18} aria-hidden="true" />
          <span>Account setup</span>
        </li>
      </ol>
      <fieldset disabled={busy || disabled}>
        <div className="account-request-fields">
          <label className="workspace-field">
            <span>Your name</span>
            <input
              name="display_name"
              autoComplete="name"
              minLength={2}
              maxLength={120}
              required
              value={form.display_name}
              onChange={(event) => change('display_name', event.target.value)}
            />
          </label>
          <label className="workspace-field">
            <span>Email address</span>
            <input
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              aria-describedby="member-request-email-guidance"
              value={form.email}
              onChange={(event) => change('email', event.target.value)}
            />
          </label>
        </div>
        <p id="member-request-email-guidance" className="workspace-meta">
          Each member needs a separate sign-in email, which a parent or guardian can manage for a
          child. Using an existing account’s email will not create another account.
        </p>
        <label className="workspace-field">
          <span>How are you connected to JIC?</span>
          <select
            name="requested_role"
            required
            aria-describedby="member-request-type-guidance"
            value={form.requested_role}
            onChange={(event) => change('requested_role', event.target.value)}
          >
            {ACCOUNT_REQUEST_ROLES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <p id="member-request-type-guidance" className="workspace-meta">
          Choose Community member for {FAJR_CLUB_NAME} and personal plans, for adults or children. A
          madrasah place is not required.
        </p>
        <details className="account-request-options">
          <summary>
            Tell us what you need <span>Optional</span>
          </summary>
          <fieldset>
            <legend>Which parts would you like to use?</legend>
            <div className="account-request-features">
              {ACCOUNT_REQUEST_FEATURES.map(([value, label]) => (
                <label className="workspace-check" key={value}>
                  <input
                    type="checkbox"
                    checked={form.requested_features.includes(value)}
                    onChange={() => toggleFeature(value)}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="workspace-field">
            <span>
              Anything else? <small>(optional)</small>
            </span>
            <textarea
              name="message"
              rows="3"
              maxLength={2000}
              value={form.message}
              onChange={(event) => change('message', event.target.value)}
            />
          </label>
          <p className="workspace-meta">
            Please leave out children’s private details, safeguarding concerns and DBS information.
          </p>
        </details>
        <label className="workspace-check account-request-consent">
          <input
            name="consent"
            type="checkbox"
            required
            checked={form.consent}
            onChange={(event) => change('consent', event.target.checked)}
          />
          <span>
            I agree that JIC can use these details to review and respond to my request.{' '}
            <Link to="/privacy">Privacy information</Link>.
          </span>
        </label>
        <HumanCheck ref={protection} />
        {error && (
          <p className="account-request-error" role="alert">
            {error}
          </p>
        )}
        <button className="account-request-submit" type="submit" disabled={busy || disabled}>
          {busy ? 'Sending request…' : 'Send account request'}
        </button>
      </fieldset>
      <p className="workspace-meta account-request-boundary">
        <ShieldCheck size={16} aria-hidden="true" />
        The team creates accounts and approves access. Sending this form does not sign you in or
        enable any tools.
      </p>
    </form>
  );
}
