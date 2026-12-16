import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Check, Clock, QrCode, RefreshCw, Send, Ticket } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import useConnectedAccess from '@/features/portal/useConnectedAccess';
import { canViewAccountFeature } from '@/features/access/accountExperience';
import { supabase } from '@/lib/supabaseClient';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import { fajrDateLabel, londonFajrDate } from './model';
import { attendanceError, readFajrCheckin, verifiedMornings } from './attendanceModel';
import FajrQr from './FajrQr';
import FajrDialog from './FajrDialog';
import './attendance.css';

export default function FajrAttendance({ subject: suppliedSubject }) {
  const auth = useAuth();
  const connected = useConnectedAccess(auth);
  const location = useLocation();
  const allowed = canViewAccountFeature(auth, 'personal.fajr');
  const [chosenSubject, setChosenSubject] = useState('self');
  const subject = suppliedSubject || chosenSubject;
  const identity = `${auth.user?.id || ''}:${subject}`;
  const currentIdentity = useRef(identity);
  currentIdentity.current = identity;
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const operation = useRef(0);
  const [message, setMessage] = useState('');
  const [reportSession, setReportSession] = useState('');
  const [manualLink, setManualLink] = useState('');
  const [pass, setPass] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [season, setSeason] = useState('');
  const data = record?.identity === identity ? record.data : null;
  const incoming = readFajrCheckin(
    `${location.pathname}${location.search}`,
    window.location.origin,
  );
  const checkin = incoming || readFajrCheckin(manualLink, window.location.origin);
  const today = londonFajrDate();
  const selectedSeason = data?.seasons.find((item) => item.id === season) || data?.seasons[0];
  const mornings = verifiedMornings(data, selectedSeason?.id);
  const sessionIds = new Set(
    (data?.sessions || [])
      .filter((item) => item.season_id === selectedSeason?.id)
      .map((item) => item.id),
  );
  const pending = (data?.attendance || []).filter(
    (item) => item.status === 'pending' && sessionIds.has(item.session_id),
  );

  const reload = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    setError('');
    try {
      const result = await supabase.rpc('read_fajr_attendance', { p_subject: subject });
      if (currentIdentity.current !== identity) return;
      if (result.error || !Array.isArray(result.data?.sessions)) throw result.error || new Error();
      setRecord({ identity, data: result.data });
    } catch {
      if (currentIdentity.current === identity)
        setError('Attendance is unavailable right now. Please refresh or ask the club team.');
    } finally {
      if (currentIdentity.current === identity) setLoading(false);
    }
  }, [allowed, identity, subject]);

  useEffect(() => {
    operation.current += 1;
    setBusy(false);
    busyRef.current = false;
    setPass(null);
    setRecord(null);
    setMessage('');
    setReportSession('');
    reload();
  }, [reload]);
  useEffect(() => {
    if (!pass) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [pass]);

  const act = async (name, args, success) => {
    if (!allowed || busyRef.current || !data) return;
    busyRef.current = true;
    const ticket = ++operation.current;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await supabase.rpc(name, args);
      if (currentIdentity.current !== identity || operation.current !== ticket) return;
      if (result.error) throw result.error;
      if (name === 'issue_fajr_pass') {
        setNow(Date.now());
        setPass(result.data);
      } else {
        setMessage(
          result.data?.status === 'verified'
            ? 'Attendance verified. Your badge is saved.'
            : result.data?.status === 'rejected'
              ? 'The club team has reviewed this morning. Ask them if it needs correcting.'
              : success,
        );
        setManualLink('');
        await reload();
      }
    } catch (failure) {
      if (currentIdentity.current === identity && operation.current === ticket)
        setError(attendanceError(failure));
    } finally {
      if (operation.current === ticket) {
        busyRef.current = false;
        if (currentIdentity.current === identity) setBusy(false);
      }
    }
  };

  if (!auth.user)
    return (
      <section
        className="fajr-attendance fajr-section"
        id="fajr-attendance"
        aria-labelledby="fajr-attendance-heading"
      >
        <div className="fajr-attendance-heading">
          <JicTopicIcon topic="fajr" size={52} />
          <div>
            <h2 id="fajr-attendance-heading">Attendance badges</h2>
            <p>Sign in to collect your badges.</p>
          </div>
        </div>
        <Link
          className="fajr-button"
          to={`/portal?next=${encodeURIComponent(`/fajr-club${incoming ? location.search : ''}#fajr-attendance`)}`}
        >
          Sign in <Ticket size={18} />
        </Link>
        <Link className="fajr-text-button" to="/portal?mode=create&next=%2Ffajr-club%23fajr-attendance">
          Request an account
        </Link>
      </section>
    );
  if (!allowed)
    return (
      <section
        className="fajr-attendance fajr-section"
        id="fajr-attendance"
        aria-label="Attendance badges"
      >
        <h2>Attendance badges</h2>
        <p>
          {auth.loading || auth.accountAccess?.loading
            ? 'Checking your access…'
            : 'Attendance is unavailable for this account. Ask the JIC team to review your access.'}
        </p>
      </section>
    );

  const passValid = pass && Date.parse(pass.expires_at) > now;
  const passLink = passValid
    ? connected.ready ? `${window.location.origin}/portal?tab=fajr-scanner#pass=${encodeURIComponent(pass.token)}` : `${window.location.origin}/admin?section=fajr_club&attendancePass=${encodeURIComponent(pass.token)}`
    : '';
  return (
    <section
      className="fajr-attendance fajr-section"
      id="fajr-attendance"
      aria-labelledby="fajr-attendance-heading"
    >
      <header className="fajr-attendance-heading">
        <JicTopicIcon topic="fajr" size={52} />
        <div>
          <h2 id="fajr-attendance-heading">Attendance badges</h2>
          <p>{data?.display_name}</p>
        </div>
      </header>
      {loading && <p role="status">Loading attendance…</p>}
      {error && (
        <div className="fajr-attendance-notice is-error" role="alert">
          <p>{error}</p>
          <button type="button" className="fajr-text-button" onClick={reload} disabled={busy}>
            <RefreshCw size={16} /> Refresh
          </button>
          {!suppliedSubject && subject !== 'self' && (
            <button
              type="button"
              className="fajr-text-button"
              onClick={() => setChosenSubject('self')}
              disabled={busy}
            >
              My attendance
            </button>
          )}
        </div>
      )}
      {data && (
        <>
          <div className="fajr-attendance-selectors">
            {!suppliedSubject && data.profiles.length > 1 && (
              <label>
                Profile
                <select
                  value={subject}
                  onChange={(event) => setChosenSubject(event.target.value)}
                  disabled={busy}
                >
                  {data.profiles.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.display_name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {data.seasons.length > 1 && (
              <label>
                Season
                <select
                  value={selectedSeason?.id || ''}
                  onChange={(event) => setSeason(event.target.value)}
                >
                  {data.seasons.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {selectedSeason ? (
            <>
              <div className="fajr-attendance-summary">
                <div>
                  <span className="fajr-attendance-count">{mornings.length}</span>
                  <span>verified {mornings.length === 1 ? 'morning' : 'mornings'}</span>
                </div>
                <div>
                  <h3>{selectedSeason.title}</h3>
                  <p>
                    {fajrDateLabel(selectedSeason.starts_on)} –{' '}
                    {fajrDateLabel(selectedSeason.ends_on)}
                  </p>
                  {pending.length > 0 && (
                    <p>
                      <Clock size={14} /> {pending.length} awaiting review
                    </p>
                  )}
                </div>
              </div>
              {selectedSeason.prize_note && (
                <p className="fajr-attendance-rules">{selectedSeason.prize_note}</p>
              )}
              <div className="fajr-attendance-badges" aria-label="Verified morning badges">
                {mornings.map((morning) => (
                  <div className="fajr-attendance-badge" key={morning.id}>
                    <JicTopicIcon topic="fajr" variant="arch" size={64} />
                    <Check className="fajr-attendance-tick" size={20} />
                    <time dateTime={morning.date}>{fajrDateLabel(morning.date)}</time>
                  </div>
                ))}
              </div>
              {mornings.length === 0 && (
                <p className="fajr-attendance-empty">Your verified mornings will appear here.</p>
              )}
              <div className="fajr-attendance-actions">
                <div className="fajr-attendance-action">
                  <QrCode size={24} />
                  <h3>Check in at the masjid</h3>
                  <p>Scan the morning’s QR code with your phone camera.</p>
                  {checkin ? (
                    <button
                      type="button"
                      className="fajr-button"
                      disabled={busy || loading}
                      onClick={() =>
                        act(
                          'record_fajr_attendance',
                          {
                            p_session: checkin.session,
                            p_subject: subject,
                            p_token: checkin.token,
                          },
                          'Attendance submitted.',
                        )
                      }
                    >
                      {busy ? 'Saving…' : 'Confirm check-in'} <Check size={17} />
                    </button>
                  ) : (
                    <details>
                      <summary>Paste a check-in link</summary>
                      <label className="fajr-attendance-field">
                        Check-in link
                        <input
                          type="url"
                          value={manualLink}
                          onChange={(event) => setManualLink(event.target.value)}
                          maxLength={500}
                          autoComplete="off"
                        />
                      </label>
                      {manualLink && !checkin && (
                        <p>Paste the full link from the masjid’s QR code.</p>
                      )}
                    </details>
                  )}
                </div>
                <div className="fajr-attendance-action">
                  <Ticket size={24} />
                  <h3>My check-in pass</h3>
                  <p>Show your pass to the team at the check-in screen.</p>
                  <button
                    type="button"
                    className="fajr-button fajr-button-outline"
                    disabled={busy || loading}
                    onClick={() => act('issue_fajr_pass', { p_subject: subject })}
                  >
                    Show my pass
                  </button>
                </div>
                <form
                  className="fajr-attendance-action"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (reportSession)
                      act(
                        'record_fajr_attendance',
                        { p_session: reportSession, p_subject: subject },
                        'Attendance sent to the club team for review.',
                      );
                  }}
                >
                  <Send size={24} />
                  <h3>Record a morning</h3>
                  <label>
                    Club morning
                    <select
                      required
                      value={reportSession}
                      onChange={(event) => setReportSession(event.target.value)}
                      disabled={busy}
                    >
                      <option value="">Choose a date</option>
                      {data.sessions
                        .filter(
                          (item) =>
                            item.season_id === selectedSeason.id &&
                            item.date <= today &&
                            !data.attendance.some((row) => row.session_id === item.id),
                        )
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {fajrDateLabel(item.date)}
                          </option>
                        ))}
                    </select>
                  </label>
                  <button
                    className="fajr-button fajr-button-outline"
                    type="submit"
                    disabled={busy || !reportSession}
                  >
                    Send for review
                  </button>
                </form>
              </div>
            </>
          ) : (
            <p>Club mornings will appear here when the team opens attendance.</p>
          )}
          {message && (
            <p className="fajr-attendance-notice" role="status">
              {message}
            </p>
          )}
        </>
      )}
      {pass && (
        <FajrDialog
          titleId="fajr-pass-title"
          onClose={() => setPass(null)}
          className="fajr-pass-dialog"
        >
          <h3 id="fajr-pass-title">{pass.display_name}</h3>
          {passValid ? (
            <>
              <FajrQr value={passLink} label="Personal check-in pass for club staff" />
              <p>Show this pass to the club team.</p>
              <small>
                Expires in {Math.ceil((Date.parse(pass.expires_at) - now) / 60000)} minutes
              </small>
              <details>
                <summary>Pass code</summary>
                <input
                  aria-label="Pass code"
                  value={pass.token}
                  readOnly
                  onFocus={(event) => event.target.select()}
                />
              </details>
            </>
          ) : (
            <p>This pass has expired. Close this window and open a new pass.</p>
          )}
          <button type="button" className="fajr-button" onClick={() => setPass(null)}>
            Close
          </button>
        </FajrDialog>
      )}
    </section>
  );
}
