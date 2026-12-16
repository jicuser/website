import React, { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { fullDate, seasonDays } from '@/lib/bookingCalendar';
import { useRegisterAdminSave } from '@/context/AdminSaveContext';
import { readRamadanProgramme, validateRamadanProgramme } from './programme';
import '@/styles/ramadan-hub.css';

export default function RamadanProgrammeEditor({ season, onSaved, onDirty }) {
  const [form, setForm] = useState(() => readRamadanProgramme(season.programme));
  const [baseline, setBaseline] = useState(() =>
    JSON.stringify(readRamadanProgramme(season.programme)),
  );
  const [revision, setRevision] = useState(season.programme_revision || 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const lock = useRef(false);
  const days = seasonDays(season);
  const [mealDate, setMealDate] = useState('');
  const activeDate = days.some(({ date }) => date === mealDate) ? mealDate : days[0]?.date;
  const hasMealFields = Object.hasOwn(season.programme ?? {}, 'iftar_days');
  const meal = form.iftar_days[activeDate] ?? {};
  const changeMeal = (patch) => {
    setForm((current) => {
      const next = {
        ...current.iftar_days,
        [activeDate]: { ...current.iftar_days[activeDate], ...patch },
      };
      const row = next[activeDate];
      if (!row.menu && row.people == null && row.cost_pence == null) delete next[activeDate];
      return { ...current, iftar_days: next };
    });
    setMessage('');
  };
  const dirty = JSON.stringify(form) !== baseline;
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  const save = useCallback(async () => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const programme = validateRamadanProgramme(form);
      const result = await supabase.rpc('save_ramadan_programme', {
        p_season: season.id,
        p_programme: programme,
        p_expected_revision: revision,
      });
      if (result.error || !result.data?.programme)
        throw new Error(result.error?.message || 'The programme could not be saved.');
      const clean = readRamadanProgramme(result.data.programme);
      setForm(clean);
      setBaseline(JSON.stringify(clean));
      setRevision(result.data.programme_revision);
      setMessage(
        season.published ? 'Ramadan page updated.' : 'Programme saved to this Ramadan draft.',
      );
      await onSaved?.(season.id);
      window.dispatchEvent(new Event('jic-content-updated'));
      return true;
    } catch (failure) {
      setError(failure.message);
      throw failure;
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }, [form, revision, season.id, season.published, onSaved]);
  useRegisterAdminSave(save, dirty, 'Save Ramadan programme', busy);
  const change = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setMessage('');
  };
  return (
    <form
      className="booking-panel ramadan-programme-editor"
      onSubmit={(event) => {
        event.preventDefault();
        save().catch(() => {});
      }}
    >
      <h3>Ramadan page & programme</h3>
      <p>
        {season.published
          ? 'These details appear on the published Ramadan page when you save.'
          : 'These details stay with this draft until you publish Ramadan.'}
      </p>
      <fieldset>
        <legend>Dates & countdown</legend>
        <label className="ramadan-programme-check">
          <input
            type="checkbox"
            checked={form.dates_confirmed}
            disabled={busy}
            onChange={(event) => change('dates_confirmed', event.target.checked)}
          />
          <span>
            The centre has confirmed these Ramadan dates
            <small>
              Show the fasting day and countdown using the saved timetable. Changing the season
              dates clears this confirmation.
            </small>
          </span>
        </label>
      </fieldset>
      <fieldset>
        <legend>Iftar at the centre</legend>
        <label className="booking-field">
          Location
          <input
            value={form.iftar_location}
            maxLength={180}
            disabled={busy}
            placeholder="Hall name and entrance"
            onChange={(event) => change('iftar_location', event.target.value)}
          />
        </label>
        <label className="booking-field">
          Arrival before Maghrib (minutes)
          <input
            type="number"
            min={0}
            max={120}
            step={1}
            value={form.iftar_arrival_minutes ?? ''}
            disabled={busy}
            placeholder="Optional"
            onChange={(event) =>
              change(
                'iftar_arrival_minutes',
                event.target.value === '' ? null : Number(event.target.value),
              )
            }
          />
          <small>The arrival clock time follows each day’s saved Maghrib time.</small>
        </label>
        <label className="booking-field">
          Attending Iftar
          <textarea
            rows={3}
            value={form.iftar_details}
            maxLength={1000}
            disabled={busy}
            placeholder="Who can attend, access arrangements and any booking details"
            onChange={(event) => change('iftar_details', event.target.value)}
          />
        </label>
      </fieldset>
      {hasMealFields && activeDate && (
        <fieldset>
          <legend>Iftar meals by date</legend>
          <p>Only enter information ready to share with visitors. Blank fields are not shown.</p>
          <label className="booking-field">
            Meal date
            <select
              value={activeDate}
              disabled={busy}
              onChange={(event) => setMealDate(event.target.value)}
            >
              {days.map(({ date }) => (
                <option key={date} value={date}>
                  {fullDate(date)}
                </option>
              ))}
            </select>
          </label>
          <label className="booking-field">
            Dishes
            <textarea
              rows={2}
              maxLength={180}
              value={meal.menu ?? ''}
              disabled={busy}
              onChange={(event) => changeMeal({ menu: event.target.value })}
            />
          </label>
          <label className="booking-field">
            People served
            <input
              type="number"
              min={1}
              max={10000}
              step={1}
              value={meal.people ?? ''}
              disabled={busy}
              onChange={(event) =>
                changeMeal({
                  people: event.target.value === '' ? null : Number(event.target.value),
                })
              }
            />
          </label>
          <label className="booking-field">
            Meal cost (£)
            <input
              type="number"
              min={0.01}
              max={100000}
              step={0.01}
              value={meal.cost_pence == null ? '' : meal.cost_pence / 100}
              disabled={busy}
              onChange={(event) =>
                changeMeal({
                  cost_pence:
                    event.target.value === '' ? null : Math.round(Number(event.target.value) * 100),
                })
              }
            />
            <small>This is the cost of the meal, not a charge or a pledge.</small>
          </label>
        </fieldset>
      )}
      <fieldset>
        <legend>Prayer & updates</legend>
        <label className="booking-field">
          Taraweeh details
          <textarea
            rows={3}
            value={form.taraweeh_details}
            maxLength={600}
            disabled={busy}
            placeholder="Confirmed arrangements and where to attend"
            onChange={(event) => change('taraweeh_details', event.target.value)}
          />
        </label>
        <label className="booking-field">
          Ramadan announcement
          <textarea
            rows={3}
            value={form.announcement}
            maxLength={600}
            disabled={busy}
            placeholder="A short update for the Ramadan page"
            onChange={(event) => change('announcement', event.target.value)}
          />
        </label>
      </fieldset>
      <fieldset>
        <legend>Page sections</legend>
        {[
          ['reading_plan_enabled', 'Show the daily Qur’an reading plan'],
          ['prayer_space_enabled', 'Show the Fund a Prayer Space tile'],
        ].map(([key, label]) => (
          <label className="ramadan-programme-check" key={key}>
            <input
              type="checkbox"
              checked={form[key]}
              disabled={busy}
              onChange={(event) => change(key, event.target.checked)}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <div className="booking-actions">
        <button className="primary" disabled={busy || !dirty}>
          {busy ? 'Saving…' : 'Save programme'}
        </button>
        <a href="/ramadan" target="_blank" rel="noopener noreferrer">
          Open Ramadan page
        </a>
      </div>
    </form>
  );
}
