import React, { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import HumanCheck from '@/components/HumanCheck';
import { fullDate } from '@/lib/bookingCalendar';
import { money } from '@/features/operations/model';
import { sponsorshipPledge, sponsorshipRequestProblem } from './publicBooking';

export default function PublicSponsorshipRequest({
  kind,
  selected,
  values,
  onChange,
  onChangeDates,
  onSubmit,
  protection,
  busy,
  unavailable,
  error,
}) {
  const [review, setReview] = useState(false);
  const [problem, setProblem] = useState(null);
  const heading = useRef(null);
  const sending = useRef(false);
  const total = sponsorshipPledge(values.amount, selected.length);
  const focusHeading = () => requestAnimationFrame(() => heading.current?.focus());
  const change = (field, value) => {
    onChange({ ...values, [field]: value });
    setProblem(null);
  };
  async function submit(event) {
    event.preventDefault();
    if (busy || unavailable || sending.current) return;
    const next = sponsorshipRequestProblem({ ...values, kind });
    if (next) {
      setProblem(next);
      setReview(false);
      requestAnimationFrame(() => document.getElementById(next.field)?.focus());
      return;
    }
    setProblem(null);
    if (!review) {
      setReview(true);
      focusHeading();
      return;
    }
    sending.current = true;
    try {
      await onSubmit();
    } finally {
      sending.current = false;
    }
  }
  return (
    <form className="booking-panel ramadan-public-request" noValidate onSubmit={submit}>
      <div className="ramadan-public-form-heading">
        <span className="ramadan-public-step">2</span>
        <div>
          <h2 ref={heading} tabIndex={-1}>
            {review ? 'Check your request' : 'Your details'}
          </h2>
          <p>
            {review
              ? 'Your sponsorship is confirmed by the team after you send this request.'
              : 'We’ll use these details to confirm your sponsorship.'}
          </p>
        </div>
      </div>
      <div className="ramadan-public-selection">
        <div>
          <strong>
            {selected.length} {selected.length === 1 ? 'day' : 'days'} selected
          </strong>
          <p>
            {selected.length === 1
              ? fullDate(selected[0])
              : `${fullDate(selected[0])} – ${fullDate(selected.at(-1))}`}
          </p>
        </div>
        <button className="booking-button" type="button" disabled={busy} onClick={onChangeDates}>
          Change dates
        </button>
      </div>
      {selected.length > 1 && (
        <details className="ramadan-public-selected-dates">
          <summary>View all selected dates</summary>
          <ul>
            {selected.map((date) => (
              <li key={date}>{fullDate(date)}</li>
            ))}
          </ul>
        </details>
      )}
      {review ? (
        <dl className="ramadan-public-review">
          <div>
            <dt>Your name</dt>
            <dd>{values.name}</dd>
          </div>
          <div>
            <dt>Phone or email</dt>
            <dd>{values.contact}</dd>
          </div>
          <div>
            <dt>Amount per day</dt>
            <dd>
              {total === null ? 'To be confirmed with the centre' : money(total / selected.length)}
            </dd>
          </div>
          <div>
            <dt>Sponsorship board</dt>
            <dd>{values.showName ? values.name : 'Anonymous'}</dd>
          </div>
        </dl>
      ) : (
        <fieldset disabled={busy}>
          <legend className="sr-only">Your sponsorship details</legend>
          <label className="booking-field" htmlFor="sponsor-name">
            Your name
            <input
              id="sponsor-name"
              name="sponsor_name"
              autoComplete="name"
              required
              maxLength={120}
              value={values.name}
              onChange={(event) => change('name', event.target.value)}
              aria-invalid={problem?.field === 'sponsor-name'}
            />
          </label>
          <label className="booking-field" htmlFor="sponsor-contact">
            Phone or email
            <input
              id="sponsor-contact"
              name="contact"
              required
              maxLength={254}
              value={values.contact}
              onChange={(event) => change('contact', event.target.value)}
              aria-invalid={problem?.field === 'sponsor-contact'}
            />
          </label>
          <label className="booking-field" htmlFor="sponsor-amount">
            Amount per day (£){kind !== 'daily' && ' · optional'}
            <input
              id="sponsor-amount"
              name="amount"
              type="text"
              inputMode="decimal"
              required={kind === 'daily'}
              placeholder={kind === 'daily' ? 'Enter an amount' : 'Confirm with the centre'}
              value={values.amount}
              onChange={(event) => change('amount', event.target.value)}
              aria-invalid={problem?.field === 'sponsor-amount'}
            />
          </label>
          <label className="ramadan-check">
            <input
              type="checkbox"
              checked={values.showName}
              onChange={(event) => change('showName', event.target.checked)}
            />
            Show my name on the sponsorship board
          </label>
        </fieldset>
      )}
      {total !== null && (
        <p className="ramadan-public-total">
          <span>Total pledge</span>
          <strong>{money(total)}</strong>
        </p>
      )}
      <HumanCheck ref={protection} />
      {(problem || error) && (
        <p className="ramadan-public-error" role="alert">
          {problem?.message || error}
        </p>
      )}
      {unavailable && <p role="status">Checking current availability before continuing…</p>}
      <div className="ramadan-public-form-actions">
        <button
          className="booking-button"
          type="button"
          disabled={busy}
          onClick={() => {
            if (review) {
              setReview(false);
              focusHeading();
            } else onChangeDates();
          }}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {review ? 'Edit details' : 'Back to dates'}
        </button>
        <button className="booking-button primary" type="submit" disabled={busy || unavailable}>
          {busy ? 'Sending…' : review ? 'Request sponsorship' : 'Review request'}
          {review ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <ArrowRight size={16} aria-hidden="true" />
          )}
        </button>
      </div>
      <p className="ramadan-public-note">
        No payment is taken here. The team will confirm your booking and arrange payment.
      </p>
    </form>
  );
}
