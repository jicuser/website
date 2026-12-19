import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import HumanCheck from '@/components/HumanCheck';
import { supabase } from '@/lib/supabaseClient';
import { portalLoginHref } from '@/lib/portalDestination';
import {
  connectedAccountRequestPayload,
  REQUEST_ASSOCIATIONS,
  REQUEST_AGE_GROUPS,
  REQUEST_GENDERS,
} from '../../../supabase/functions/_shared/account-request.mjs';
import '@/features/account/account-request.css';

export default function AccountRequestForm({
  initialEmail = '',
  initialName = '',
  disabled = false,
  onBusyChange,
  staffIntake = false,
  returnTo = '',
  onBackToSignIn,
  onComplete,
}) {
  const protection = useRef(null);
  const submitting = useRef(false);
  const [form, setForm] = useState({
    display_name: initialName,
    email: initialEmail,
    message: '',
    associations: [],
    phone: '',
    age_group: '',
    gender: '',
    website: '',
    consent: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const change = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  async function submit(event) {
    event.preventDefault();
    if (submitting.current || disabled) return;
    setError('');
    let body;
    try {
      const payload = connectedAccountRequestPayload(form);
      body = staffIntake
        ? { action: 'create_access_request', request: payload }
        : { ...payload, security: protection.current.proof() };
    } catch (failure) {
      setError(failure.message);
      return;
    }
    submitting.current = true;
    setBusy(true);
    onBusyChange?.(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke(
        staffIntake ? 'manage-user' : 'request-access',
        { body },
      );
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
      if (!staffIntake) protection.current?.reset();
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
        <h3 id="account-request-receipt-title">
          {staffIntake ? 'Person added to account requests' : 'Your request is with the JIC team'}
        </h3>
        <p>
          {staffIntake
            ? 'Open Pending requests to review the request, assign access and arrange sign-in.'
            : 'An admin will review your request and choose your access. If approved, the JIC team will explain how to sign in.'}
        </p>
        <p className="workspace-meta">
          If this email already has a pending request, it remains in the same review queue. Please
          do not submit another.
        </p>
        {staffIntake ? (
          <button type="button" className="workspace-button" onClick={onComplete}>Review pending requests</button>
        ) : (
          <Link className="workspace-button" to={portalLoginHref(returnTo)} onClick={(event) => {
            if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey)
              onBackToSignIn?.();
          }}>
            Back to sign in
          </Link>
        )}
      </section>
    );
  return (
    <form
      className="workspace-form account-request-form"
      aria-label={staffIntake ? 'Add a person' : 'Request a JIC account'}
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
        <details className="account-request-options">
          <summary>Connection to JIC <span>Optional</span></summary>
          <fieldset className="connected-associations">
            <legend>Choose all that apply</legend>
            {REQUEST_ASSOCIATIONS.map(([id, name]) => (
              <label key={id} className="workspace-check">
                <input type="checkbox" checked={form.associations.includes(id)}
                  onChange={(event) => change('associations', event.target.checked
                    ? [...form.associations, id]
                    : form.associations.filter((value) => value !== id))} />
                <span>{name}</span>
              </label>
            ))}
          </fieldset>
          <div className="account-request-fields">
            <label className="workspace-field">
              <span>Age group (optional)</span>
              <select aria-label="Age group (optional)" value={form.age_group} onChange={(event) => change('age_group', event.target.value)}>
                <option value="">Not provided</option>
                {REQUEST_AGE_GROUPS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className="workspace-field">
              <span>Gender (optional)</span>
              <select aria-label="Gender (optional)" value={form.gender} onChange={(event) => change('gender', event.target.value)}>
                <option value="">Not provided</option>
                {REQUEST_GENDERS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className="workspace-field">
              <span>Contact number (optional)</span>
              <input aria-label="Contact number (optional)" type="tel" autoComplete="tel" maxLength={24} value={form.phone}
                onChange={(event) => change('phone', event.target.value)} />
            </label>
          </div>
          <p className="workspace-meta">For a child, use a parent or guardian’s contact number. These details help the JIC team review the request; they do not grant access.</p>
        </details>
        <details className="account-request-options">
          <summary>
            Add a note <span>Optional</span>
          </summary>
          <label className="workspace-field">
            <span>
              Anything else? <small>(optional)</small>
            </span>
            <textarea
              name="message"
              rows="3"
              maxLength={1500}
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
            {staffIntake
              ? 'I confirm this person or their guardian has agreed to JIC using these details to review and arrange their account.'
              : 'I agree that JIC can use these details to review and respond to my request.'}{' '}
            <Link to="/privacy">Privacy information</Link>.
          </span>
        </label>
        {!staffIntake && <HumanCheck ref={protection} />}
        {error && (
          <p className="account-request-error" role="alert">
            {error}
          </p>
        )}
        <button className="account-request-submit" type="submit" disabled={busy || disabled}>
          {busy ? 'Sending request…' : staffIntake ? 'Add to account requests' : 'Send account request'}
        </button>
      </fieldset>
      <p className="workspace-meta account-request-boundary">
        <ShieldCheck size={16} aria-hidden="true" />
        The JIC team decides which sections you can use. Sending a request does not create an
        account or sign you in.
      </p>
    </form>
  );
}
