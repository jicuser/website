import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Download, Monitor, Plus, QrCode, RefreshCw, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabaseClient';
import { attendanceCsv, attendanceError, readFajrPass } from './attendanceModel';
import { fajrDateLabel, londonFajrDate } from './model';
import FajrQr from './FajrQr';
import FajrDialog from './FajrDialog';
import './attendance.css';

export default function FajrAttendanceManager() {
  const { can } = useAuth();
  const allowed = can('forms_madrassah');
  const [data, setData] = useState(null);
  const [season, setSeason] = useState('');
  const [date, setDate] = useState(londonFajrDate());
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [rules, setRules] = useState('');
  const [editingSeason, setEditingSeason] = useState(null);
  const [seasonEnabled, setSeasonEnabled] = useState(true);
  const seasonFormRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [display, setDisplay] = useState(null);
  const [clock, setClock] = useState(Date.now());
  const [passText, setPassText] = useState('');
  const [sessionChoice, setSessionChoice] = useState('');
  const [statusFilter, setStatusFilter] = useState('pending');
  const [nameFilter, setNameFilter] = useState('');
  const activeSeason = data?.seasons.find((item) => item.id === season) || data?.seasons[0];
  const sessions = (data?.sessions || []).filter((item) => item.season_id === activeSeason?.id);
  const today = londonFajrDate();
  const activeSession =
    sessions.find((item) => item.id === sessionChoice && item.date === today) ||
    sessions.find((item) => item.date === today);
  const rows = (data?.attendance || []).filter((item) => item.season_id === activeSeason?.id);
  const filteredRows = rows.filter(
    (item) => (statusFilter === 'all' || item.status === statusFilter) &&
      String(item.display_name || '').toLocaleLowerCase('en-GB').includes(nameFilter.trim().toLocaleLowerCase('en-GB')),
  );

  const load = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    try {
      const result = await supabase.rpc('manage_fajr_attendance');
      if (result.error || !Array.isArray(result.data?.seasons)) throw result.error || new Error();
      setData(result.data);
    } catch {
      setError('Attendance management could not be loaded. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, [allowed]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    const url = new URL(window.location.href);
    const token = readFajrPass(url.searchParams.get('attendancePass'));
    if (token) {
      setPassText(token);
      url.searchParams.delete('attendancePass');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
  }, []);
  useEffect(() => {
    if (!display) return undefined;
    let stopped = false;
    const sessionId = display.session_id;
    const tick = window.setInterval(() => setClock(Date.now()), 1000);
    const refresh = window.setInterval(async () => {
      if (Date.parse(display.closes_at) <= Date.now()) return;
      const result = await supabase.rpc('refresh_fajr_checkin_code', { p_session: sessionId });
      if (stopped) return;
      if (result.error) {
        setError('The screen could not refresh its check-in code. Close it and try again.');
        setDisplay(null);
      } else setDisplay(result.data);
    }, 75000);
    return () => {
      stopped = true;
      window.clearInterval(refresh);
      window.clearInterval(tick);
    };
  }, [display?.session_id, display?.closes_at]);

  const run = async (name, args, success, done) => {
    if (lock.current || !allowed) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await supabase.rpc(name, args);
      if (result.error) throw result.error;
      if (done) done(result.data);
      setMessage(typeof success === 'function' ? success(result.data) : success);
      await load();
    } catch (failure) {
      setError(
        attendanceError(
          failure,
          'This attendance change could not be saved. Check the details and try again.',
        ),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const download = () => {
    const link = document.createElement('a');
    const url = URL.createObjectURL(
      new Blob(['\ufeff', attendanceCsv(rows)], { type: 'text/csv;charset=utf-8' }),
    );
    link.href = url;
    link.download = 'jic-fajr-attendance.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const clearSeasonForm = () => {
    setEditingSeason(null);
    setTitle('');
    setStart('');
    setEnd('');
    setRules('');
    setSeasonEnabled(true);
  };
  const saveSeason = (event) => {
    event.preventDefault();
    const args = { p_title: title, p_start: start, p_end: end, p_prize_note: rules };
    if (editingSeason)
      run(
        'update_fajr_season',
        {
          ...args,
          p_season: editingSeason.id,
          p_enabled: seasonEnabled,
          p_version: editingSeason.version,
        },
        'Season updated.',
        clearSeasonForm,
      );
    else
      run('manage_fajr_season', args, 'Attendance season created.', (id) => {
        setSeason(id);
        clearSeasonForm();
      });
  };
  if (!allowed) return null;
  const codeLive =
    display &&
    Date.parse(display.token_expires_at) > clock &&
    Date.parse(display.closes_at) > clock;
  const checkinUrl = display
    ? `${window.location.origin}/fajr-club?checkin=${display.session_id}&code=${display.token}`
    : '';
  return (
    <section className="fajr-attendance-manager" aria-labelledby="fajr-staff-title">
      <header className="fajr-attendance-heading">
        <QrCode size={30} />
        <div>
          <h2 id="fajr-staff-title">Club attendance</h2>
          <p>Club mornings, check-in and attendance review.</p>
        </div>
        <button type="button" className="ops-secondary" onClick={load} disabled={loading || busy}>
          <RefreshCw size={16} /> Refresh
        </button>
      </header>
      {error && (
        <p className="fajr-attendance-notice is-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="fajr-attendance-notice" role="status">
          {message}
        </p>
      )}
      {loading && <p role="status">Loading attendance…</p>}
      {data && (
        <>
          <details
            ref={seasonFormRef}
            className="fajr-staff-setup"
            open={data.seasons.length === 0 || Boolean(editingSeason)}
          >
            <summary>
              <Plus size={18} />{' '}
              {editingSeason ? 'Edit attendance season' : 'New attendance season'}
            </summary>
            <form onSubmit={saveSeason}>
              <label>
                Season title
                <input
                  required
                  maxLength={120}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </label>
              <div className="fajr-attendance-selectors">
                <label>
                  Starts
                  <input
                    type="date"
                    required
                    value={start}
                    onChange={(event) => setStart(event.target.value)}
                  />
                </label>
                <label>
                  Ends
                  <input
                    type="date"
                    required
                    min={start || undefined}
                    value={end}
                    onChange={(event) => setEnd(event.target.value)}
                  />
                </label>
              </div>
              <label>
                Confirmed prize arrangements (optional)
                <textarea
                  rows={3}
                  maxLength={1200}
                  value={rules}
                  onChange={(event) => setRules(event.target.value)}
                />
              </label>
              <p className="fajr-admin-help">
                Enter the confirmed eligibility, review and prize arrangements. Attendance badges do
                not set prize eligibility automatically.
              </p>
              {editingSeason && (
                <label className="fajr-season-enabled">
                  <input
                    type="checkbox"
                    checked={seasonEnabled}
                    onChange={(event) => setSeasonEnabled(event.target.checked)}
                  />{' '}
                  Show season and allow attendance
                </label>
              )}
              <div className="fajr-register-actions">
                <button className="ops-primary" disabled={busy} type="submit">
                  {editingSeason ? 'Save season' : 'Create season'}
                </button>
                {editingSeason && (
                  <button
                    className="ops-secondary"
                    type="button"
                    disabled={busy}
                    onClick={clearSeasonForm}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </details>
          {activeSeason && (
            <>
              <div className="fajr-attendance-selectors">
                <label>
                  Attendance season
                  <select
                    value={activeSeason.id}
                    onChange={(event) => {
                      setSeason(event.target.value);
                      setSessionChoice('');
                    }}
                  >
                    {data.seasons.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                        {item.enabled ? '' : ' (hidden)'}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="ops-secondary"
                  onClick={() => {
                    setEditingSeason(activeSeason);
                    setTitle(activeSeason.title);
                    setStart(activeSeason.starts_on);
                    setEnd(activeSeason.ends_on);
                    setRules(activeSeason.prize_note);
                    setSeasonEnabled(activeSeason.enabled);
                    seasonFormRef.current?.scrollIntoView({ block: 'nearest' });
                  }}
                >
                  Edit season
                </button>
                <button
                  type="button"
                  className="ops-secondary"
                  onClick={download}
                  disabled={!rows.length}
                >
                  <Download size={16} /> Export attendance
                </button>
              </div>
              <div className="fajr-staff-controls">
                <form
                  className="fajr-attendance-action"
                  onSubmit={(event) => {
                    event.preventDefault();
                    run(
                      'schedule_fajr_session',
                      { p_season: activeSeason.id, p_date: date },
                      'Club morning added.',
                    );
                  }}
                >
                  <h3>Club mornings</h3>
                  <label>
                    Date
                    <input
                      type="date"
                      required
                      min={activeSeason.starts_on}
                      max={activeSeason.ends_on}
                      value={date}
                      onChange={(event) => setDate(event.target.value)}
                    />
                  </label>
                  <button className="ops-primary" disabled={busy} type="submit">
                    Add morning
                  </button>
                  <ul className="fajr-session-list">
                    {sessions.slice(0, 12).map((item) => (
                      <li key={item.id}>
                        <time dateTime={item.date}>{fajrDateLabel(item.date)}</time>
                        {item.open && <span>Open</span>}
                      </li>
                    ))}
                  </ul>
                  {sessions.length > 12 && <p>{sessions.length} club mornings in this season.</p>}
                </form>
                <div className="fajr-attendance-action">
                  <h3>Today’s check-in</h3>
                  {activeSession ? (
                    <>
                      <p>{fajrDateLabel(activeSession.date)}</p>
                      <button
                        type="button"
                        className="ops-primary"
                        disabled={busy}
                        onClick={() =>
                          run(
                            'open_fajr_session',
                            { p_session: activeSession.id, p_minutes: 60 },
                            'Check-in is open for one hour.',
                            (value) => {
                              setClock(Date.now());
                              setDisplay(value);
                            },
                          )
                        }
                      >
                        <Monitor size={17} />{' '}
                        {activeSession.open ? 'Display new code' : 'Open check-in screen'}
                      </button>
                      {activeSession.open && (
                        <button
                          type="button"
                          className="ops-secondary"
                          disabled={busy}
                          onClick={() =>
                            run(
                              'close_fajr_session',
                              { p_session: activeSession.id },
                              'Check-in closed.',
                              () => setDisplay(null),
                            )
                          }
                        >
                          Close check-in
                        </button>
                      )}
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          const token = readFajrPass(passText);
                          if (token)
                            run(
                              'checkin_fajr_pass',
                              { p_session: activeSession.id, p_token: token },
                              (value) =>
                                value.status === 'verified'
                                  ? `${value.display_name}: attendance verified.`
                                  : `${value.display_name}: this record needs staff review.`,
                              () => setPassText(''),
                            );
                        }}
                      >
                        <label>
                          Member pass
                          <input
                            value={passText}
                            onChange={(event) => setPassText(event.target.value)}
                            autoComplete="off"
                            maxLength={500}
                            placeholder="Scan or type the member’s pass"
                          />
                        </label>
                        <button
                          className="ops-secondary"
                          type="submit"
                          disabled={busy || !activeSession.open || !readFajrPass(passText)}
                        >
                          Confirm attendance
                        </button>
                      </form>
                    </>
                  ) : (
                    <p>Add today’s club morning to open check-in.</p>
                  )}
                </div>
              </div>
              <div className="fajr-attendance-selectors">
                <h3>Attendance register</h3>
                <label>
                  Find a name in this register
                  <input type="search" value={nameFilter}
                    onChange={(event) => setNameFilter(event.target.value)}
                    placeholder="Member or pupil name" />
                </label>
                <label className="fajr-register-filter">
                  Show
                  <select
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                  >
                    <option value="pending">Awaiting review</option>
                    <option value="verified">Verified</option>
                    <option value="rejected">Not approved</option>
                    <option value="all">All</option>
                  </select>
                </label>
              </div>
              <div className="fajr-staff-register">
                {filteredRows.length === 0 ? (
                  <p>
                    No{' '}
                    {statusFilter === 'all'
                      ? ''
                      : statusFilter === 'pending'
                        ? 'pending '
                        : `${statusFilter} `}
                    attendance records.
                  </p>
                ) : (
                  filteredRows.map((row) => (
                    <article key={row.id}>
                      <div>
                        <h4>{row.display_name}</h4>
                        <p>
                          {fajrDateLabel(row.date)} ·{' '}
                          {row.source === 'self'
                            ? 'Self-recorded'
                            : row.source === 'qr'
                              ? 'Masjid QR'
                              : 'Staff check-in'}
                        </p>
                        <span>
                          {row.status === 'pending'
                            ? 'Awaiting review'
                            : row.status === 'verified'
                              ? 'Verified'
                              : 'Not approved'}
                        </span>
                      </div>
                      <div className="fajr-register-actions">
                        {row.status !== 'verified' && (
                          <button
                            type="button"
                            className="ops-secondary"
                            disabled={busy}
                            onClick={() =>
                              run(
                                'review_fajr_attendance',
                                {
                                  p_attendance: row.id,
                                  p_status: 'verified',
                                  p_version: row.version,
                                },
                                'Attendance approved.',
                              )
                            }
                          >
                            <Check size={16} /> Approve
                          </button>
                        )}
                        {row.status !== 'rejected' && (
                          <button
                            type="button"
                            className="ops-secondary"
                            disabled={busy}
                            onClick={() =>
                              run(
                                'review_fajr_attendance',
                                {
                                  p_attendance: row.id,
                                  p_status: 'rejected',
                                  p_version: row.version,
                                },
                                'Attendance marked not approved.',
                              )
                            }
                          >
                            <X size={16} />{' '}
                            {row.status === 'verified' ? 'Correct record' : 'Reject'}
                          </button>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </>
          )}
        </>
      )}
      {display && (
        <FajrDialog
          titleId="fajr-screen-title"
          onClose={() => setDisplay(null)}
          className="fajr-checkin-screen"
        >
          <JicTopicIconHeader />
          <h2 id="fajr-screen-title">Fajr check-in</h2>
          <p>Scan with your phone camera, or enter the current code in your Fajr attendance page.</p>
          {codeLive ? (
            <>
              <FajrQr value={checkinUrl} label="Masjid Fajr check-in QR code" />
              <details className="fajr-manual-display-code">
                <summary>Enter code instead</summary>
                <code>{display.token.match(/.{1,8}/g).join(' ')}</code>
                <p>Use all four groups. The code refreshes automatically.</p>
              </details>
            </>
          ) : (
            <p role="status">
              {Date.parse(display.closes_at) <= clock
                ? 'Check-in has closed.'
                : 'Refreshing check-in code…'}
            </p>
          )}
          <p>{fajrDateLabel(today)}</p>
          <small>The code refreshes automatically.</small>
        </FajrDialog>
      )}
    </section>
  );
}

function JicTopicIconHeader() {
  return (
    <span className="fajr-screen-mark" aria-hidden="true">
      ✦
    </span>
  );
}
