import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import HumanCheck from '@/components/HumanCheck';
import { supabase } from '@/lib/supabaseClient';
import {
  accountIntakePayload, ACCOUNT_ASSOCIATIONS, ACCOUNT_AGE_BANDS,
  ACCOUNT_GENDERS, ACCOUNT_REQUEST_FEATURES,
} from '../../../supabase/functions/_shared/account-request.mjs';
import '@/features/account/account-request.css';

export default function AccountRequestForm({
  initialEmail = '',
  initialName = '',
  disabled = false,
  existingAccount = false,
  purpose = 'new',
  onBusyChange,
}) {
  const protection = useRef(null);
  const submitting = useRef(false);
  const [form, setForm] = useState({
    display_name: initialName,
    email: initialEmail,
    message: '',
    age_band: '',
    gender: '',
    associations: [],
    requested_features: [],
    website: '',
    consent: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const change = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  const toggle = (name, id) => setForm((current) => ({
    ...current,
    [name]: current[name].includes(id)
      ? current[name].filter((value) => value !== id)
      : [...current[name], id],
  }));
  async function submit(event) {
    event.preventDefault();
    if (submitting.current || disabled) return;
    setError('');
    let body;
    try {
      body = {
        ...accountIntakePayload({ ...form, purpose }),
        ...(existingAccount ? { existing_account: true } : {}),
        security: protection.current.proof(),
      };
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
            : existingAccount && [401, 403].includes(invokeError?.context?.status)
              ? 'Please sign in to your active JIC account again before requesting access.'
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
          {existingAccount
            ? 'The team will review your request and contact you. Your current access stays unchanged until an administrator approves any changes.'
            : 'An admin will review your request and choose your access. If approved, the team will create your account and contact you with a secure setup link.'}
        </p>
        <p className="workspace-meta">
          If this email already has a pending request, it remains in the same review queue. Please
          do not submit another.
        </p>
        <Link className="workspace-button" to="/portal">
          {existingAccount ? 'Back to My JIC' : 'Back to sign in'}
        </Link>
      </section>
    );
  return (
    <form
      className="workspace-form account-request-form"
      aria-label={existingAccount ? 'Request additional access' : 'Request a JIC account'}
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
          <span>{existingAccount ? 'Access decision' : 'Account setup'}</span>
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
              readOnly={existingAccount}
              onChange={(event) => change('email', event.target.value)}
            />
          </label>
        </div>
        <p id="member-request-email-guidance" className="workspace-meta">
          {existingAccount
            ? 'This request is for your signed-in account. A family link must be verified before information is shared.'
            : 'Each member needs a separate sign-in email, which a parent or guardian can manage for a child. Using an existing account’s email will not create another account.'}
        </p>
        <details className="account-request-options" open={existingAccount || undefined}>
          <summary>Your age, gender &amp; connection to JIC <span>Optional</span></summary>
          <div className="account-request-fields">
            <label className="workspace-field">
              <span>Age group</span>
              <select value={form.age_band} onChange={(event) => change('age_band', event.target.value)}>
                <option value="">Choose if you wish</option>
                {ACCOUNT_AGE_BANDS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <label className="workspace-field">
              <span>Gender</span>
              <select value={form.gender} onChange={(event) => change('gender', event.target.value)}>
                <option value="">Choose if you wish</option>
                {ACCOUNT_GENDERS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          </div>
          <fieldset className="account-intake-choices">
            <legend>How are you connected to JIC?</legend>
            {ACCOUNT_ASSOCIATIONS.map(([id, label]) => (
              <label key={id} className="workspace-check">
                <input type="checkbox" checked={form.associations.includes(id)} onChange={() => toggle('associations', id)} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="account-intake-choices">
            <legend>What would you like access to?</legend>
            {ACCOUNT_REQUEST_FEATURES.map(([id, label]) => (
              <label key={id} className="workspace-check">
                <input type="checkbox" checked={form.requested_features.includes(id)} onChange={() => toggle('requested_features', id)} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          <p className="workspace-meta">These details are for review. Checking a box does not grant access.</p>
        </details>
        <details className="account-request-options" open={purpose === 'family' || undefined}>
          <summary>
            {purpose === 'family' ? 'Family connection details' : 'Add a note'} <span>Optional</span>
          </summary>
          <label className="workspace-field">
            <span>
              {purpose === 'family' ? 'Name and relationship of the person you want to link' : 'Anything else?'} <small>(optional)</small>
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
          {busy ? 'Sending request…' : existingAccount ? 'Send access request' : 'Send account request'}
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
