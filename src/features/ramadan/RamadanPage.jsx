import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { useContent } from '@/context/ContentContext';
import { isPageVisible } from '@/lib/pageVisibility';
import { fullDate, seasonDays } from '@/lib/bookingCalendar';
import { unchangedReceiptContext } from '@/lib/publicFormJourney';
import { money, toPence } from '@/features/operations/model';
import SponsorshipMonth from './SponsorshipMonth';
import SponsorshipKey from './SponsorshipKey';
import SponsorshipRange from './SponsorshipRange';
import useRamadanCalendar from './useRamadanCalendar';
import RamadanHub from './RamadanHub';
import PublicSponsorshipRequest from './PublicSponsorshipRequest';
import { readRamadanProgramme } from './programme';
import { sponsorshipPledge } from './publicBooking';
import {
  RAMADAN_KINDS,
  RAMADAN_PATHS,
  canSponsorDay,
  ramadanDay,
  ramadanOpen,
  ramadanStatus,
} from './model';
import '@/styles/booking-calendars.css';
import '@/styles/ramadan.css';
import './public-booking.css';

export default function RamadanPage({ kind = null }) {
  const state = useRamadanCalendar(true);
  const season = state.data?.season;
  const { getContent } = useContent();
  const days = useMemo(() => seasonDays(season), [season]);
  const [selected, setSelected] = useState([]);
  const [range, setRange] = useState({});
  const [step, setStep] = useState('dates');
  const [values, setValues] = useState({ name: '', contact: '', amount: '', showName: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const submittedContext = useRef(undefined);
  const protection = useRef(null);
  const requestKey = useRef(crypto.randomUUID());
  const heading = useRef(null);
  const iftarDays = useMemo(
    () => readRamadanProgramme(season?.programme).iftar_days,
    [season?.programme],
  );
  function selectedDate(date) {
    const meal = kind === 'iftar' ? iftarDays[date] : null;
    return (
      <li key={date}>
        <strong>{fullDate(date)}</strong>
        {meal ? (
          <div className="ramadan-selected-meal">
            {meal.menu && <div>{meal.menu}</div>}
            {meal.people && <div>Serves {meal.people.toLocaleString('en-GB')} people</div>}
            {meal.cost_pence && <div>Meal cost: {money(meal.cost_pence)}</div>}
          </div>
        ) : (
          kind === 'iftar' && <div className="ramadan-public-note">Meal details not published</div>
        )}
      </li>
    );
  }
  const target = season?.[`${kind}_target_pence`] || 0;
  useEffect(() => {
    setSelected([]);
    setRange({});
    setStep('dates');
    setReceipt(null);
    submittedContext.current = undefined;
    setError('');
    requestKey.current = crypto.randomUUID();
    setValues((current) => ({ ...current, amount: target ? String(target / 100) : '' }));
  }, [season?.id, season?.start_date, target, kind]);
  useEffect(() => {
    if (receipt || busy || state.loading || state.error) return;
    const available = selected.filter((date) => canSponsorDay(state.data, kind, date));
    if (available.length !== selected.length) {
      setSelected(available);
      setStep('dates');
      setError(
        (current) =>
          current || 'Some selected days are no longer available. Please check your dates again.',
      );
    }
  }, [state.data, state.loading, state.error, kind, receipt, busy, selected]);
  useEffect(() => {
    if (step === 'details') heading.current?.focus({ preventScroll: false });
  }, [step]);
  const open =
    kind && ramadanOpen(state.data, kind) && isPageVisible(getContent, RAMADAN_PATHS[kind]);
  const eligible = days.filter((day) => canSponsorDay(state.data, kind, day.date));
  const blocked = busy || state.loading || Boolean(state.error);
  const total = sponsorshipPledge(values.amount, selected.length);
  function selectDay(date) {
    if (blocked || receipt || !canSponsorDay(state.data, kind, date)) return;
    setError('');
    setSelected((current) =>
      (current.includes(date)
        ? current.filter((value) => value !== date)
        : [...current, date]
      ).sort(),
    );
  }
  async function submit() {
    if (blocked || !selected.length || !open) return;
    if (selected.some((date) => !canSponsorDay(state.data, kind, date))) {
      setStep('dates');
      setError('Please choose available days before sending your request.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const email = values.contact.includes('@') ? values.contact.trim() : '';
      const security = protection.current.proof();
      const amountPerDay = values.amount ? toPence(values.amount) : 0;
      submittedContext.current = unchangedReceiptContext(submittedContext.current, {
        dates: selected,
        total: amountPerDay * selected.length,
      });
      const result = await supabase.functions.invoke('ramadan-request', {
        body: {
          security,
          season_id: season.id,
          kind,
          dates: selected,
          sponsor_name: values.name.trim(),
          phone: email ? '' : values.contact.trim(),
          email,
          amount_pence: amountPerDay,
          show_name: values.showName,
          consent: true,
          request_key: requestKey.current,
        },
      });
      if (result.error) {
        let message = 'Your request was not saved. Please try again.';
        try {
          message = (await result.error.context.json()).error || message;
        } catch {}
        throw new Error(message);
      }
      if (!result.data?.reference)
        throw new Error('The receipt could not be confirmed. Please try again.');
      setReceipt({ reference: result.data.reference, context: submittedContext.current });
      state.refresh();
    } catch (failure) {
      setError(failure.message);
      state.refresh();
    } finally {
      protection.current?.reset();
      setBusy(false);
    }
  }
  if (!kind) return <RamadanHub state={state} />;
  const title = RAMADAN_KINDS[kind];
  const awaitingSeason = !state.loading && !state.error && !season;
  return (
    <div className="booking-workspace sponsorship-page ramadan-public-booking">
      <header className="ramadan-public-header">
        <Link to="/ramadan">
          <ArrowLeft size={16} aria-hidden="true" />
          Ramadan at JIC
        </Link>
        <h1>{title}</h1>
        <p>
          {kind === 'daily'
            ? 'Choose your days, add your details and send your pledge.'
            : 'Choose an available day and send your sponsorship request. The team will confirm your booking.'}
        </p>
      </header>
      {state.loading && !season && <p role="status">Loading sponsorships…</p>}
      {state.error && (
        <p className="ramadan-public-error" role="alert">
          {state.error}{' '}
          <button className="booking-button" onClick={state.refresh}>
            Try again
          </button>
        </p>
      )}
      {awaitingSeason && (
        <section className="booking-panel ramadan-public-empty">
          <CalendarDays size={24} aria-hidden="true" />
          <h2>{kind === 'daily' ? 'Daily Giving coming soon' : 'Meal bookings coming soon'}</h2>
          <p>The centre will open sponsorship days here once the dates are confirmed.</p>
          <Link className="booking-button" to="/contact">
            Contact the centre
          </Link>
        </section>
      )}
      {season && !open && (
        <section className="booking-panel ramadan-public-empty">
          <h2>Bookings are closed</h2>
          <p>Please choose another sponsorship option or contact the centre.</p>
          <Link className="booking-button" to="/ramadan">
            View sponsorships
          </Link>
        </section>
      )}
      {season &&
        open &&
        (receipt ? (
          <section
            className="booking-panel sponsorship-receipt ramadan-public-receipt"
            role="status"
          >
            <CheckCircle2 size={30} aria-hidden="true" />
            <h2>Booking request received</h2>
            <p>The team will contact you to confirm your sponsorship and arrange payment.</p>
            <dl className="ramadan-public-review">
              <div>
                <dt>For</dt>
                <dd>{{ iftar: 'Iftar', suhoor: 'Suhoor', daily: 'Ramadan daily giving' }[kind]}</dd>
              </div>
              {receipt.context && (
                <>
                  <div>
                    <dt>Selected dates</dt>
                    <dd>
                      <ul>
                        {receipt.context.dates.map((date) => (
                          <li key={date}>
                            <time dateTime={date}>{fullDate(date)}</time>
                          </li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                  <div>
                    <dt>Total pledged</dt>
                    <dd>
                      {receipt.context.total
                        ? money(receipt.context.total)
                        : 'To be agreed with JIC'}
                    </dd>
                  </div>
                </>
              )}
              <div>
                <dt>Payment status</dt>
                <dd>No payment was taken by this form</dd>
              </div>
            </dl>
            {!receipt.context && (
              <p>
                Use your reference to check the details with the team if you changed them while
                retrying.
              </p>
            )}
            <p className="ramadan-public-reference">
              Your reference <strong>{receipt.reference}</strong>
            </p>
            <button
              className="booking-button"
              onClick={() => {
                setReceipt(null);
                submittedContext.current = undefined;
                setSelected([]);
                setStep('dates');
                setError('');
                requestKey.current = crypto.randomUUID();
              }}
            >
              {kind === 'daily' ? 'Make another request' : 'Sponsor another meal'}
            </button>
          </section>
        ) : (
          <>
            <ol className="ramadan-public-steps" aria-label="Sponsorship steps">
              <li aria-current={step === 'dates' ? 'step' : undefined}>
                <span>1</span>Choose dates
              </li>
              <li aria-current={step === 'details' ? 'step' : undefined}>
                <span>2</span>Details & review
              </li>
            </ol>
            {step === 'dates' ? (
              <div className="booking-layout ramadan-public-layout">
                <section
                  className="booking-panel ramadan-public-calendar"
                  aria-labelledby="ramadan-date-heading"
                  aria-busy={state.loading}
                >
                  <div className="ramadan-public-calendar-heading">
                    <div>
                      <h2 id="ramadan-date-heading">Choose your days</h2>
                      <p>
                        {season.title} · {fullDate(days[0]?.date)} – {fullDate(days.at(-1)?.date)}
                      </p>
                    </div>
                    <span>{eligible.length} available</span>
                  </div>
                  {error && (
                    <p role="alert" className="ramadan-public-error">
                      {error}
                    </p>
                  )}
                  <SponsorshipMonth
                    days={days}
                    visibleDates={new Set(days.map((day) => day.date))}
                    kind={kind}
                    selected={selected}
                    onSelect={selectDay}
                    disabled={blocked}
                    dayInfo={(date) => ({
                      ...ramadanDay(state.data, kind, date),
                      disabled: !canSponsorDay(state.data, kind, date),
                    })}
                    help="Tap an available day. You can choose more than one."
                  />
                  <SponsorshipKey kind={kind} />
                  <details className="sponsorship-range-options">
                    <summary>Select several days</summary>
                    <SponsorshipRange
                      days={days}
                      value={range}
                      onChange={setRange}
                      disabled={blocked}
                      onSelect={(dates) => {
                        const available = dates.filter((date) =>
                          canSponsorDay(state.data, kind, date),
                        );
                        setSelected((current) => [...new Set([...current, ...available])].sort());
                        setError('');
                      }}
                    />
                  </details>
                  {kind === 'daily' && (
                    <button
                      type="button"
                      className="booking-button"
                      disabled={blocked || !eligible.length}
                      onClick={() => setSelected(eligible.map((day) => day.date))}
                    >
                      Choose all open days
                    </button>
                  )}
                </section>
                <section
                  className="booking-panel ramadan-public-summary"
                  aria-label="Your sponsorship"
                  aria-live="polite"
                >
                  <CalendarDays size={24} aria-hidden="true" />
                  <h2>
                    {selected.length
                      ? `${selected.length} ${selected.length === 1 ? 'day' : 'days'} selected`
                      : 'Your selected days'}
                  </h2>
                  {selected.length ? (
                    <>
                      <ul>{selected.slice(0, 3).map(selectedDate)}</ul>
                      {selected.length > 3 && (
                        <details>
                          <summary>{selected.length - 3} more selected days</summary>
                          <ul>{selected.slice(3).map(selectedDate)}</ul>
                        </details>
                      )}
                      {total !== null && (
                        <p className="ramadan-public-total">
                          <span>Total pledge</span>
                          <strong>{money(total)}</strong>
                        </p>
                      )}
                    </>
                  ) : (
                    <p>Choose a date on the calendar to get started.</p>
                  )}
                  {target > 0 && (
                    <p className="ramadan-public-note">
                      Suggested sponsorship: {money(target)} per day.
                    </p>
                  )}
                  <button
                    type="button"
                    className="booking-button primary"
                    disabled={blocked || !selected.length}
                    onClick={() => setStep('details')}
                  >
                    Continue
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                  {selected.length > 0 && (
                    <button
                      type="button"
                      className="ramadan-public-clear"
                      disabled={blocked}
                      onClick={() => setSelected([])}
                    >
                      Clear selection
                    </button>
                  )}
                  <p className="ramadan-public-note">
                    The team will confirm your request by phone or email.
                  </p>
                </section>
              </div>
            ) : (
              <div className="ramadan-public-details" ref={heading} tabIndex={-1}>
                <PublicSponsorshipRequest
                  key={`${season.id}:${kind}:${selected.join(',')}`}
                  kind={kind}
                  selected={selected}
                  values={values}
                  onChange={(next) => {
                    setValues(next);
                    setError('');
                  }}
                  onChangeDates={() => setStep('dates')}
                  onSubmit={submit}
                  protection={protection}
                  busy={busy}
                  unavailable={state.loading || Boolean(state.error)}
                  error={error}
                />
              </div>
            )}
            {step === 'dates' && (
              <details className="ramadan-public-sponsors">
                <summary>View sponsorships</summary>
                <div className="booking-table-wrap sponsorship-table-wrap">
                  <table className="booking-table sponsorship-mobile-table sponsorship-summary-table">
                    <thead>
                      <tr>
                        <th scope="col">Ramadan day</th>
                        <th scope="col">UK date</th>
                        <th scope="col">Status</th>
                        <th scope="col">Sponsor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {days.map((day) => {
                        const entry = ramadanDay(state.data, kind, day.date);
                        return (
                          <tr key={day.date}>
                            <th scope="row">{day.number} Ramadan</th>
                            <td>{fullDate(day.date)}</td>
                            <td>{ramadanStatus(kind, entry.status)}</td>
                            <td>
                              {entry.names?.join(', ') ||
                                (Number(entry.confirmed) > 0 ? 'Anonymous' : '—')}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
          </>
        ))}
    </div>
  );
}
