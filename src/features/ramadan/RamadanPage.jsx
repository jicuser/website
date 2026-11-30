import HumanCheck from '@/components/HumanCheck';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Moon, Sun, ArrowRight } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { useContent } from '@/context/ContentContext';
import { isPageVisible } from '@/lib/pageVisibility';
import { daysInRange, fullDate, seasonDays } from '@/lib/bookingCalendar';
import { money, toPence } from '@/features/operations/model';
import { printTable } from '@/lib/printTable';
import SponsorshipMonth from './SponsorshipMonth';
import SponsorshipKey from './SponsorshipKey';
import SponsorshipRange from './SponsorshipRange';
import SponsorshipTable from './SponsorshipTable';
import useRamadanCalendar from './useRamadanCalendar';
import RamadanHub from './RamadanHub';
import SmartForm from '@/components/workspace/SmartForm';
import '@/styles/workspace.css';
import '@/styles/custom-forms.css';
import '@/styles/booking-calendars.css';
import '@/styles/ramadan.css';
import '@/styles/journey-design.css';
import {
  RAMADAN_KINDS,
  RAMADAN_PATHS,
  canSponsorDay,
  ramadanDay,
  ramadanOpen,
  ramadanStatus,
} from './model';

const icons = { iftar: Moon, suhoor: Sun, daily: Heart };
export default function RamadanPage({ kind = null }) {
  const state = useRamadanCalendar(true),
    season = state.data?.season;
  const { getContent } = useContent();
  const days = useMemo(() => seasonDays(season), [season]);
  const [selected, setSelected] = useState([]),
    [range, setRange] = useState({}),
    [dayView, setDayView] = useState('month'),
    [name, setName] = useState(''),
    [contact, setContact] = useState(''),
    [amount, setAmount] = useState(''),
    [showName, setShowName] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [receipt, setReceipt] = useState('');
  const protection = useRef(null);
  const requestKey = useRef(crypto.randomUUID()),
    table = useRef(null);
  const target = season?.[`${kind}_target_pence`] || 0;
  useEffect(() => {
    setSelected([]);
    setRange({});
    setReceipt('');
    setError('');
    requestKey.current = crypto.randomUUID();
    setAmount(kind === 'daily' ? '5' : target ? String(target / 100) : '');
  }, [season?.id, season?.start_date, target, kind]);
  useEffect(() => {
    if (receipt || busy) return;
    setSelected((current) => {
      const available = current.filter((date) => canSponsorDay(state.data, kind, date));
      return available.length === current.length ? current : available;
    });
  }, [state.data, kind, receipt, busy]);
  const choices = Object.entries(RAMADAN_KINDS).filter(
    ([key]) => ramadanOpen(state.data, key) && isPageVisible(getContent, RAMADAN_PATHS[key]),
  );
  const eligible = days.filter((day) => canSponsorDay(state.data, kind, day.date));
  const open = kind && ramadanOpen(state.data, kind);
  const visibleDays = daysInRange(days, range);
  const selectDay = (date) => {
    if (busy || receipt) return;
    setSelected((current) =>
      current.includes(date) ? current.filter((value) => value !== date) : [...current, date],
    );
  };
  const dayInfo = (date) => ({
    ...ramadanDay(state.data, kind, date),
    disabled: !canSponsorDay(state.data, kind, date),
  });
  const requestFields = [
    {
      id: 'amount',
      type: 'number',
      label: 'Amount per day (£)',
      required: kind === 'daily',
      minimum: 0.01,
      maximum: 1000000,
    },
    { id: 'name', type: 'text', label: 'Your name', required: true },
    { id: 'contact', type: 'text', label: 'Phone or email', required: true },
    { id: 'show_name', type: 'checkbox', label: 'Show my name on the sponsorship board' },
  ];
  function requestProblem(fields, values) {
    for (const field of fields) {
      if (field.id === 'name' && (values.name.trim().length < 2 || values.name.length > 120))
        return { field: field.id, message: 'Enter your name using 2–120 characters.' };
      if (field.id === 'contact') {
        const value = values.contact.trim();
        const valid = value.includes('@')
          ? value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
          : value.length <= 80 &&
            /^[+\d\s().-]+$/.test(value) &&
            value.replace(/\D/g, '').length >= 6;
        if (!valid)
          return { field: field.id, message: 'Enter a valid phone number or email address.' };
      }
      if (field.id === 'amount' && values.amount !== '') {
        try {
          toPence(values.amount);
        } catch (failure) {
          return { field: field.id, message: failure.message };
        }
      }
    }
    return null;
  }
  async function submit() {
    if (busy || !selected.length || !open) return;
    setError('');
    let pence;
    try {
      pence = amount ? toPence(amount) : 0;
      if (kind === 'daily' && !pence) throw new Error('Enter your amount per day.');
    } catch (failure) {
      setError(failure.message);
      return;
    }
    setBusy(true);
    try {
      const email = contact.includes('@') ? contact.trim() : '',
        phone = email ? '' : contact.trim();
      const result = await supabase.functions.invoke('ramadan-request', {
        body: {
          security: protection.current.proof(),
          season_id: season.id,
          kind,
          dates: selected,
          sponsor_name: name.trim(),
          phone,
          email,
          amount_pence: pence,
          show_name: showName,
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
      setReceipt(result.data.reference);
      state.refresh();
    } catch (failure) {
      setError(failure.message);
      state.refresh();
    } finally {
      protection.current?.reset();
      setBusy(false);
    }
  }
  const title = kind ? RAMADAN_KINDS[kind] : 'Ramadan';
  const awaitingSeason = !state.loading && !state.error && !season;
  if (!kind) return <RamadanHub state={state} />;
  return (
    <div className="booking-workspace sponsorship-page jic-journey">
      <header className="jic-journey-hero">
        <Link to="/ramadan" className="jic-journey-kicker">Ramadan at JIC</Link>
        <h1>{title}</h1>
        <p>
          {kind === 'daily'
            ? 'Choose the days you would like to support.'
            : kind
              ? 'Choose a day to sponsor a meal.'
              : 'Prayer times, meal sponsorships and daily giving.'}
        </p>
      </header>
      {!kind && (
        <section
          className="booking-panel ramadan-timetable-notice"
          aria-labelledby="ramadan-timetable-heading"
        >
          <h2 id="ramadan-timetable-heading">Ramadan timetable coming soon</h2>
          <p>Prayer, Suhoor and Iftar times will be shared here once confirmed.</p>
          {awaitingSeason && (
            <div className="ramadan-meal-notice">
              <h2>Meal bookings coming soon</h2>
              <p>The centre will open sponsorship days here.</p>
              <Link className="booking-button" to="/contact">
                Contact the centre
              </Link>
            </div>
          )}
        </section>
      )}
      {(!state.loading || season) && choices.length > 0 && (!kind || choices.length > 1) && (
        <nav className="sponsorship-kind-links" aria-label="Ramadan sponsorship options">
          {choices.map(([key, label]) => {
            const Icon = icons[key];
            return (
              <Link
                key={key}
                to={RAMADAN_PATHS[key]}
                aria-current={kind === key ? 'page' : undefined}
              >
                <Icon size={19} />
                <span>{label}</span>
                <ArrowRight size={16} />
              </Link>
            );
          })}
        </nav>
      )}
      {state.loading && !season && <p role="status">Loading sponsorships…</p>}
      {state.error && (
        <p role="alert">
          {state.error}{' '}
          <button className="booking-button" onClick={state.refresh}>
            Try again
          </button>
        </p>
      )}
      {kind && awaitingSeason && (
        <section className="booking-panel">
          <h2>Meal bookings coming soon</h2>
          <p>The centre will open sponsorship days here.</p>
          <Link className="booking-button" to="/contact">
            Contact the centre
          </Link>
        </section>
      )}
      {season && kind && !open && (
        <section className="booking-panel">
          <h2>Bookings are closed</h2>
          <p>Please choose another sponsorship option or contact the centre.</p>
          <Link className="booking-button" to="/ramadan">
            View sponsorships
          </Link>
        </section>
      )}
      {season && kind && open && (
        <>
          <div className="booking-layout">
            <section className="booking-panel">
              <div className="sponsorship-days-heading">
                <h2>Choose your days</h2>
                <span>
                  {selected.length ? `${selected.length} selected · ` : ''}
                  {eligible.length} {kind === 'daily' ? 'days open' : 'days available'}
                </span>
              </div>
              <div
                className="booking-choices sponsorship-view-choice"
                role="group"
                aria-label="Sponsorship view"
              >
                {[
                  ['month', 'Month'],
                  ['table', 'Table'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={dayView === value}
                    onClick={() => setDayView(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <details className="sponsorship-range-options">
                <summary>Choose a date range</summary>
                <SponsorshipRange
                  days={days}
                  value={range}
                  onChange={setRange}
                  disabled={busy || !!receipt}
                  onSelect={(dates) => {
                    const available = dates.filter((date) => canSponsorDay(state.data, kind, date));
                    setSelected((current) => [...new Set([...current, ...available])]);
                  }}
                />
              </details>
              {dayView === 'table' ? (
                <SponsorshipTable
                  days={visibleDays}
                  kind={kind}
                  selected={selected}
                  onSelect={selectDay}
                  dayInfo={dayInfo}
                  disabled={busy || !!receipt}
                />
              ) : (
                <SponsorshipMonth
                  days={days}
                  visibleDates={new Set(visibleDays.map((day) => day.date))}
                  kind={kind}
                  selected={selected}
                  onSelect={selectDay}
                  disabled={busy || !!receipt}
                  dayInfo={dayInfo}
                  help="Choose one or more available days. Numbers are Ramadan days; dates are UK dates."
                />
              )}
              <SponsorshipKey kind={kind} />
              {!receipt && (
                <div className="booking-actions">
                  {kind === 'daily' && (
                    <button
                      disabled={busy}
                      onClick={() => setSelected(eligible.map((day) => day.date))}
                    >
                      Choose all open days
                    </button>
                  )}
                  <button disabled={busy || !selected.length} onClick={() => setSelected([])}>
                    Clear selection
                  </button>
                </div>
              )}
            </section>
            {receipt ? (
              <section className="booking-panel sponsorship-receipt" role="status">
                <h2>Booking request received</h2>
                <p>The team will contact you to confirm your sponsorship.</p>
                <strong>{receipt}</strong>
                <div className="booking-actions">
                  <button
                    onClick={() => {
                      setReceipt('');
                      setSelected([]);
                      requestKey.current = crypto.randomUUID();
                    }}
                  >
                    {kind === 'daily' ? 'Make another request' : 'Sponsor another meal'}
                  </button>
                </div>
              </section>
            ) : selected.length ? (
              <SmartForm
                key={`${season.id}:${kind}:${[...selected].sort().join(',')}`}
                className="booking-panel sponsorship-request"
                fields={requestFields}
                answers={{
                  name,
                  contact,
                  amount: amount === '' ? '' : Number(amount),
                  show_name: showName,
                }}
                onAnswersChange={(values) => {
                  setName(values.name || '');
                  setContact(values.contact || '');
                  setAmount(
                    values.amount === '' || values.amount == null ? '' : String(values.amount),
                  );
                  setShowName(values.show_name === true);
                  setError('');
                }}
                busy={busy}
                onSubmit={submit}
                submitLabel="Request sponsorship"
                validateStep={requestProblem}
                reviewContext={
                  <div className="smart-form-booking-summary">
                    <strong>Selected dates</strong>
                    <ul>
                      {[...selected].sort().map((date) => (
                        <li key={date}>{fullDate(date)}</li>
                      ))}
                    </ul>
                    {amount && <p>Total pledge: {money(Number(amount) * 100 * selected.length)}</p>}
                  </div>
                }
              >
                <h2>
                  {selected.length
                    ? `${selected.length} ${selected.length === 1 ? 'day' : 'days'} selected`
                    : 'Your sponsorship'}
                </h2>
                <p>
                  {selected.length === 1
                    ? fullDate(selected[0])
                    : selected.length
                      ? `${fullDate([...selected].sort()[0])} + ${selected.length - 1} more`
                      : 'Tap an available day to get started.'}
                </p>
                <small>The team will arrange confirmation and payment.</small>
                <HumanCheck ref={protection} />
              </SmartForm>
            ) : (
              <section className="booking-panel sponsorship-request-prompt">
                <h2>Choose your dates first</h2>
                <p>Select one or more available days above to add your details.</p>
              </section>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          <details className="booking-panel ramadan-public-table">
            <summary>Sponsorship list & print</summary>
            <div className="booking-actions">
              <button
                onClick={() => {
                  try {
                    printTable(table.current, `${season.title} — ${title}`);
                  } catch (failure) {
                    setError(failure.message);
                  }
                }}
              >
                Print sponsorships
              </button>
            </div>
            <div className="booking-table-wrap sponsorship-table-wrap">
              <table
                className="booking-table sponsorship-mobile-table sponsorship-summary-table"
                ref={table}
              >
                <thead>
                  <tr>
                    <th scope="col" className="sponsorship-day-cell">
                      Ramadan day
                    </th>
                    <th scope="col" className="sponsorship-date-cell">
                      UK date
                    </th>
                    <th scope="col" className="sponsorship-status-cell">
                      Status
                    </th>
                    <th>Sponsor</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleDays.map((day) => {
                    const entry = ramadanDay(state.data, kind, day.date);
                    return (
                      <tr key={day.date}>
                        <th scope="row" className="sponsorship-day-cell">
                          {day.number} Ramadan
                        </th>
                        <td className="sponsorship-date-cell">{fullDate(day.date)}</td>
                        <td className="sponsorship-status-cell">
                          {ramadanStatus(kind, entry.status)}
                        </td>
                        <td className="sponsorship-sponsor-cell">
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
        </>
      )}
    </div>
  );
}
