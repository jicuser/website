import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ClockTimeInput from '@/components/admin/ClockTimeInput';
import { normalizeClock } from '@/lib/clockTime';
import { Upload, Download, Save, Clock3, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { useRegisterAdminSave } from '@/context/AdminSaveContext';
import {
  prayerFields,
  jummahFields,
  defaultJummah,
  londonDate,
  parseTimetable,
  displayTime,
} from '@/lib/timetable';

import AdditionalTimesEditor from '@/features/prayer-details/AdditionalTimesEditor';
import MonthTimetableEditor from './MonthTimetableEditor';
import { parseJummahSettings, isFriday, resolveJummah } from '@/lib/jummahSchedule';

const CSV_TEMPLATE =
  'd_date,fajr_begins,fajr_jamah,sunrise,zuhr_begins,zuhr_jamah,asr_begins,asr_jamah,maghrib_begins,maghrib_jamah,isha_begins,isha_jamah,is_ramadan\r\n';
const comparable = (value) => JSON.stringify(value || {});

export default function PrayerEditor({ initialView = 'month' }) {
  const [view, setView] = useState(() =>
    ['month', 'daily', 'jummah', 'csv', 'additional', 'design'].includes(initialView)
      ? initialView
      : 'month',
  );
  const [additionalDirty, setAdditionalDirty] = useState(false);
  const [monthDirty, setMonthDirty] = useState(false);
  const [date, setDate] = useState(londonDate);
  const [form, setForm] = useState({});
  const [savedForm, setSavedForm] = useState({});
  const [jummah, setJummah] = useState(defaultJummah);
  const [savedJummah, setSavedJummah] = useState(defaultJummah);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [dates, setDates] = useState([]);
  const weeklyLoaded = useRef(false);

  const dirtyDay = comparable(form) !== comparable(savedForm);
  const dirtyJummah = comparable(jummah) !== comparable(savedJummah);
  const dirty = dirtyDay || dirtyJummah || Boolean(pending);

  const load = useCallback(async (targetDate) => {
    setLoading(true);
    setLoadFailed(false);
    setError('');
    try {
      const [dayResult, jummahResult, listResult] = await Promise.all([
        supabase.from('prayer_times').select('*').eq('d_date', targetDate).maybeSingle(),
        weeklyLoaded.current
          ? Promise.resolve({ data: null, error: null })
          : supabase
              .from('page_content')
              .select('content_value')
              .eq('content_key', 'jummah_settings')
              .maybeSingle(),
        supabase
          .from('prayer_times')
          .select('d_date,jummah_1_start,jummah_1_jamah,jummah_2_begins,jummah_2_jamah')
          .order('d_date')
          .limit(1000),
      ]);
      const failure = dayResult.error || jummahResult.error || listResult.error;
      if (failure) throw failure;
      const day = dayResult.data || {};
      setForm(day);
      setSavedForm(day);
      // Weekly settings are independent of the date editor. Date reads must not
      // replace an unsaved weekly draft when staff switch between tasks.
      if (!weeklyLoaded.current) {
        const weekly = jummahResult.data
          ? parseJummahSettings(jummahResult.data.content_value)
          : defaultJummah;
        setJummah(weekly);
        setSavedJummah(weekly);
        weeklyLoaded.current = true;
      }
      setDates(listResult.data || []);
    } catch (loadError) {
      setLoadFailed(true);
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(date);
  }, [date, load]);

  const onMonthSaved = useCallback(() => load(date), [date, load]);

  const notifyUpdated = () => window.dispatchEvent(new Event('jic-content-updated'));

  const saveDay = useCallback(async () => {
    if (!dirtyDay) return;
    const payload = { d_date: date, is_ramadan: Boolean(form.is_ramadan) };
    for (const [key, label] of [...prayerFields, ...jummahFields]) {
      const required = prayerFields.some(([field]) => field === key);
      const time = normalizeClock(form[key]);
      if ((required || form[key]) && !time) throw new Error(`Enter ${label} and choose AM or PM.`);
      payload[key] = time;
    }
    const { data, error: saveError } = await supabase
      .from('prayer_times')
      .upsert(payload, { onConflict: 'd_date' })
      .select('d_date');
    if (saveError) throw saveError;
    if (data?.length !== 1) throw new Error('The prayer date was not saved.');
    setSavedForm({ ...form });
  }, [date, form, dirtyDay]);

  const saveJummah = useCallback(
    async ({ dateEditsSaved = false } = {}) => {
      if (!dirtyJummah) return;
      if (monthDirty || (dirtyDay && !dateEditsSaved))
        throw new Error('Save or discard the date edits before changing weekly Jummah times.');
      for (const [key, label] of jummahFields)
        if (jummah[key] && !normalizeClock(jummah[key]))
          throw new Error(`Enter ${label} and choose AM or PM.`);
      const { data, error: saveError } = await supabase.rpc('save_jummah_settings', {
        p_settings: parseJummahSettings(jummah),
        p_expected: savedJummah,
      });
      if (saveError) throw saveError;
      setJummah(data);
      setSavedJummah(data);
      await load(date);
    },
    [jummah, dirtyJummah, savedJummah, monthDirty, dirtyDay, load, date],
  );

  const publishCsv = useCallback(async () => {
    if (!pending) return;
    const rows = pending.rows;
    const { data, error: saveError } = await supabase
      .from('prayer_times')
      .upsert(rows, { onConflict: 'd_date', defaultToNull: false })
      .select('d_date');
    if (saveError) throw saveError;
    if (data?.length !== rows.length) throw new Error('Could not verify every imported date.');
    setPending(null);
    setDates((current) => {
      const merged = new Set([
        ...current.map((item) => item.d_date),
        ...rows.map((item) => item.d_date),
      ]);
      return [...merged].sort().map((d_date) => ({ d_date }));
    });
  }, [pending]);

  const saveAll = useCallback(async () => {
    if (!dirty || busy || loading || loadFailed) return false;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (dirtyJummah && monthDirty)
        throw new Error('Save or discard the month edits before changing weekly Jummah times.');
      // Save dated edits first. The weekly transaction can then update matching
      // imported copies without a later date save bringing stale values back.
      if (dirtyDay) await saveDay();
      if (pending) await publishCsv();
      if (dirtyJummah) await saveJummah({ dateEditsSaved: true });
      notifyUpdated();
      setMessage('Timetable saved.');
    } catch (saveError) {
      setError(saveError.message);
      throw saveError;
    } finally {
      setBusy(false);
    }
  }, [
    dirty,
    busy,
    loading,
    loadFailed,
    pending,
    publishCsv,
    dirtyJummah,
    monthDirty,
    saveJummah,
    dirtyDay,
    saveDay,
  ]);

  const saveOne = async (task) => {
    if (busy || loading || loadFailed) return false;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await task();
      notifyUpdated();
      setMessage('Timetable saved.');
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  useRegisterAdminSave(saveAll, dirty, 'Save timetable changes', busy || loading);

  const importCsv = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setMessage('');
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('CSV must be under 2 MB.');
      setPending({ name: file.name, rows: parseTimetable(await file.text()) });
    } catch (importError) {
      setError(importError.message);
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob(['\uFEFF', CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'jic-timetable-template.csv';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const changeDate = (event) => {
    const nextDate = event.target.value;
    if (dirtyDay && !window.confirm('Discard unsaved changes for this date?')) return;
    setDate(nextDate);
  };

  const storedRange = useMemo(
    () =>
      dates.length
        ? `${dates.length} dates · ${dates[0].d_date} to ${dates.at(-1).d_date}`
        : 'No timetable loaded',
    [dates],
  );

  return (
    <div className="admin-workspace">
      <div className="admin-heading">
        <div>
          <span className="admin-eyebrow">PRAYER TIMES</span>
          <h2>Prayer timetable</h2>
        </div>
        <a href="/prayer-times" target="_blank" rel="noreferrer" className="admin-button">
          View timetable ↗
        </a>
      </div>
      {error && (
        <div role="alert" className="admin-error">
          {error}
        </div>
      )}
      {message && (
        <div role="status" className="admin-success">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}

      <p className="admin-time-preview">
        Stored coverage: {loading ? 'Loading dates…' : storedRange}
      </p>
      <p className="admin-time-preview">
        {weeklyLoaded.current ? (
          <>
            Weekly Jummah: 1st Jama’ah {displayTime(jummah.jummah_1_jamah)} · 2nd Jama’ah{' '}
            {displayTime(jummah.jummah_2_jamah)}
          </>
        ) : loading ? (
          'Loading weekly Jummah…'
        ) : (
          'Weekly Jummah unavailable.'
        )}
      </p>
      <nav className="admin-actions prayer-task-views" aria-label="Timetable tasks">
        {[
          ['month', 'Create / edit month'],
          ['design', 'Design & downloads'],
          ['daily', 'Daily times'],
          ['jummah', 'Jummah'],
          ['csv', 'CSV import'],
          ['additional', 'Sunset & Zawal'],
        ].map(([id, label]) => (
          <button
            type="button"
            className="admin-button"
            key={id}
            aria-pressed={view === id}
            aria-controls={`prayer-view-${id}`}
            disabled={busy || loading}
            onClick={() => {
              if (id === view) return;
              if (monthDirty || dirty || additionalDirty) {
                setError('Save your changes before switching timetable tasks.');
                return;
              }
              setView(id);
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      {view === 'additional' && <AdditionalTimesEditor onDirty={setAdditionalDirty} />}
      {['month', 'design'].includes(view) && weeklyLoaded.current && !loadFailed && (
        <MonthTimetableEditor
          onDirty={setMonthDirty}
          onSaved={onMonthSaved}
          key={`${view}-${JSON.stringify(savedJummah)}`}
          weeklyJummah={savedJummah}
          initialStep={view === 'design' ? 3 : 1}
        />
      )}
      <section
        className="admin-panel"
        id="prayer-view-csv"
        aria-label="CSV import"
        hidden={view !== 'csv'}
      >
        <div className="admin-section-title">
          <Upload />
          <div>
            <h3>CSV timetable</h3>
            <p>{storedRange}</p>
          </div>
        </div>
        <div className="admin-upload">
          <div className="admin-actions">
            <label className="admin-button primary">
              <Upload size={17} />
              Choose CSV
              <input
                disabled={busy || loading || loadFailed}
                type="file"
                accept=".csv,text/csv"
                onChange={importCsv}
                hidden
              />
            </label>
            <button type="button" onClick={downloadTemplate} className="admin-button">
              <Download size={17} />
              CSV template
            </button>
          </div>
        </div>
        {pending && (
          <div className="admin-import-preview">
            <h3>
              {pending.name} · {pending.rows.length} dates
            </h3>
            <div className="admin-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Fajr</th>
                    <th>Dhuhr</th>
                    <th>Asr</th>
                    <th>Maghrib</th>
                    <th>Isha</th>
                  </tr>
                </thead>
                <tbody>
                  {pending.rows.slice(0, 5).map((row) => (
                    <tr key={row.d_date}>
                      <td>{row.d_date}</td>
                      {['fajr', 'zuhr', 'asr', 'maghrib', 'isha'].map((key) => (
                        <td key={key}>{displayTime(row[`${key}_jamah`])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="admin-actions">
              <button
                disabled={busy || loading || loadFailed}
                onClick={() => saveOne(publishCsv)}
                className="admin-button primary"
              >
                Save CSV
              </button>
              <button disabled={busy} className="admin-button" onClick={() => setPending(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      <section
        className="admin-panel"
        id="prayer-view-jummah"
        aria-label="Jummah"
        hidden={view !== 'jummah'}
      >
        <div className="admin-section-title">
          <Clock3 />
          <div>
            <h3>Weekly Jummah</h3>
            <p>
              Used across the website, app, TV and Salah alerts. Matching future Fridays follow
              these times; different date-specific exceptions stay as entered.
            </p>
          </div>
        </div>
        <div className="admin-field-grid">
          {jummahFields.map(([key, title]) => (
            <div className="admin-time-field" key={key}>
              <span>
                {title}
                {key === 'jummah_1_start' || key === 'jummah_2_begins' ? ' (optional)' : ''}
              </span>
              <ClockTimeInput
                aria-label={title}
                disabled={loading || busy || loadFailed}

                value={jummah[key] || ''}
                onChange={(value) => setJummah({ ...jummah, [key]: value })}
              />
            </div>
          ))}
        </div>
        <p className="admin-time-preview">
          1st Jama’ah {displayTime(jummah.jummah_1_jamah)} · 2nd Jama’ah{' '}
          {displayTime(jummah.jummah_2_jamah)}
        </p>
        <details>
          <summary>Upcoming Friday exceptions</summary>
          <p>
            These dates keep their own times. Edit the date in the month timetable to change or
            clear an exception.
          </p>
          {dates
            .filter(
              (row) =>
                row.d_date >= londonDate() &&
                isFriday(row.d_date) &&
                jummahFields.some(([key]) => row[key] && row[key].slice(0, 5) !== savedJummah[key]),
            )
            .map((row) => (
              <p key={row.d_date}>
                <strong>{row.d_date}</strong> ·{' '}
                {resolveJummah(row, savedJummah)
                  .map((session) => `${session.name}: ${displayTime(session.prayer)}`)
                  .join(' · ')}
              </p>
            ))}
        </details>
        <button
          disabled={busy || loading || loadFailed || !dirtyJummah}
          onClick={() => saveOne(saveJummah)}
          className="admin-button primary"
        >
          <Save size={16} />
          Save Jummah
        </button>
      </section>

      <section
        className="admin-panel"
        id="prayer-view-daily"
        aria-label="Daily times"
        hidden={view !== 'daily'}
      >
        <h3>Daily times</h3>
        <label className="admin-date">
          Date
          <input disabled={busy || loading} type="date" value={date} onChange={changeDate} />
        </label>
        <table className="prayer-daily-fields" aria-label="Daily prayer times">
          <thead>
            <tr>
              <th scope="col">Prayer</th>
              <th scope="col">Start</th>
              <th scope="col">Jama’ah</th>
            </tr>
          </thead>
          <tbody>
            {['fajr', 'zuhr', 'asr', 'maghrib', 'isha'].map((prayer) => (
              <tr key={prayer}>
                <th scope="row">
                  {prayerFields
                    .find(([key]) => key === `${prayer}_begins`)[1]
                    .replace(' begins', '')}
                </th>
                {prayerFields
                  .filter(([key]) => key.startsWith(`${prayer}_`))
                  .map(([key, title]) => (
                    <td key={key}>
                      <ClockTimeInput
                        aria-label={title}
                        disabled={loading || busy || loadFailed}

                        value={form[key] || ''}
                        onChange={(value) => setForm({ ...form, [key]: value })}
                      />
                    </td>
                  ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="prayer-sunrise admin-time-field">
          <span>Sunrise</span>
          <ClockTimeInput
            aria-label="Sunrise"
            disabled={loading || busy || loadFailed}

            value={form.sunrise || ''}
            onChange={(value) => setForm({ ...form, sunrise: value })}
          />
        </div>
        <p className="admin-time-preview">
          Ishraq is calculated from Sunrise + 20 minutes. Edit Sunset and Zawal in their own tab or
          in the month editor.
        </p>
        <label className="admin-check">
          <input
            type="checkbox"
            disabled={loading || busy || loadFailed}
            checked={Boolean(form.is_ramadan)}
            onChange={(event) => setForm({ ...form, is_ramadan: event.target.checked })}
          />{' '}
          Ramadan day
        </label>
        <details>
          <summary>Jummah overrides</summary>
          <div className="admin-field-grid">
            {jummahFields.map(([key, title]) => (
              <div className="admin-time-field" key={key}>
                <span>{title}</span>
                <ClockTimeInput
                  aria-label={title}
                  disabled={loading || busy || loadFailed}

                  value={form[key] || ''}
                  onChange={(value) => setForm({ ...form, [key]: value })}
                />
              </div>
            ))}
          </div>
        </details>
        <button
          disabled={busy || loading || loadFailed || !dirtyDay}
          onClick={() => saveOne(saveDay)}
          className="admin-button primary"
        >
          <Save size={16} />
          Save date
        </button>
      </section>
    </div>
  );
}
