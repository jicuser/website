import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Save, Sunrise } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useContent } from '@/context/ContentContext';
import { useRegisterAdminSave } from '@/context/AdminSaveContext';
import { supabase } from '@/lib/supabaseClient';
import { Field, Notice } from '@/features/operations/shared';
import { isPageVisible } from '@/lib/pageVisibility';
import {
  FAJR_CLUB_CONFIG_KEY,
  FAJR_CLUB_PATH,
  FAJR_LESSONS,
  readFajrClubConfig,
  validateFajrClubConfig,
} from './model';
import { DawnArt } from './FajrArt';
import './fajr-club.css';

export default function FajrClubManager() {
  const { can } = useAuth();
  const { getContent, saveContent } = useContent();
  const allowed = can('content');
  const [draft, setDraft] = useState(() => readFajrClubConfig(null));
  const [saved, setSaved] = useState(() => readFajrClubConfig(null));
  const [tab, setTab] = useState('page');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const lock = useRef(false);
  const mounted = useRef(true);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!allowed) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20000);
    setLoading(true);
    setLoadError('');
    supabase
      .from('page_content')
      .select('content_value')
      .eq('content_key', FAJR_CLUB_CONFIG_KEY)
      .maybeSingle()
      .abortSignal(controller.signal)
      .then(({ data, error: failure }) => {
        if (failure) throw failure;
        if (active) {
          const next = readFajrClubConfig(data?.content_value);
          setDraft(next);
          setSaved(next);
        }
      })
      .catch(() => {
        if (active)
          setLoadError(
            'The saved Fajr Club page could not be loaded. Reload before making changes.',
          );
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [allowed, revision]);
  const save = useCallback(async () => {
    if (!allowed) throw new Error('Website content permission is required.');
    if (loading || loadError) throw new Error('Load the saved page before saving.');
    if (!dirty) return;
    if (lock.current) throw new Error('Fajr Club is already saving.');
    const submitted = draft;
    const clean = validateFajrClubConfig(submitted);
    lock.current = true;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await saveContent(FAJR_CLUB_CONFIG_KEY, JSON.stringify(clean), 'json');
      if (mounted.current) {
        setSaved(clean);
        setDraft((current) => (current === submitted ? clean : current));
        setMessage('Fajr Club saved. The website now uses these settings.');
      }
      window.dispatchEvent(new Event('jic-content-updated'));
    } finally {
      lock.current = false;
      if (mounted.current) setSaving(false);
    }
  }, [allowed, loading, loadError, dirty, draft, saveContent]);
  useRegisterAdminSave(save, allowed && dirty && !loading && !loadError, 'Save Fajr Club', saving);
  function change(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError('');
    setMessage('');
  }
  function changeEvent(key, value) {
    setDraft((current) => ({ ...current, event: { ...current.event, [key]: value } }));
    setError('');
    setMessage('');
  }
  if (!allowed) return <p>Website content access is required to manage Fajr Club.</p>;
  return (
    <section className="fajr-manager" aria-labelledby="fajr-manager-title">
      <header className="fajr-manager-heading">
        <div>
          <p className="fajr-eyebrow">
            <Sunrise size={17} />
            COMMUNITY & LEARNING
          </p>
          <h2 id="fajr-manager-title">Fajr Club</h2>
          <p>Set the welcome, learning tools and confirmed sessions in one place.</p>
        </div>
        <Link className="ops-secondary" to={FAJR_CLUB_PATH} target="_blank">
          View page
          <ArrowUpRight size={16} />
        </Link>
      </header>
      {loading && <p role="status">Loading Fajr Club settings…</p>}
      {loadError && (
        <div role="alert" className="ops-notice ops-error">
          {loadError}
          <button
            type="button"
            className="ops-secondary"
            onClick={() => setRevision((value) => value + 1)}
          >
            Reload settings
          </button>
        </div>
      )}
      <Notice error={error} message={message} />
      <div className="fajr-manager-tabs" role="group" aria-label="Fajr Club settings">
        {[
          ['page', 'Welcome & community'],
          ['tools', 'Journey & learning'],
          ['session', 'Session & registration'],
        ].map(([id, label]) => (
          <button type="button" key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="fajr-manager-grid">
        <fieldset
          disabled={loading || saving || Boolean(loadError)}
          className="fajr-manager-fields"
        >
          <legend className="sr-only">Fajr Club content</legend>
          {tab === 'page' && (
            <>
              <Field label="Main heading">
                <input
                  value={draft.title}
                  maxLength={80}
                  onChange={(event) => change('title', event.target.value)}
                />
              </Field>
              <Field label="Welcome message">
                <textarea
                  value={draft.introduction}
                  rows={3}
                  maxLength={400}
                  onChange={(event) => change('introduction', event.target.value)}
                />
              </Field>
              <Field label="Community heading">
                <input
                  value={draft.communityTitle}
                  maxLength={100}
                  onChange={(event) => change('communityTitle', event.target.value)}
                />
              </Field>
              <Field label="Community message">
                <textarea
                  value={draft.communityText}
                  rows={4}
                  maxLength={800}
                  onChange={(event) => change('communityText', event.target.value)}
                />
              </Field>
              <Field label="Family attendance guidance">
                <textarea
                  value={draft.familyNote}
                  rows={3}
                  maxLength={400}
                  onChange={(event) => change('familyNote', event.target.value)}
                />
              </Field>
            </>
          )}
          {tab === 'tools' && (
            <>
              <Field
                label="Default journey goal"
                hint="Visitors can choose a different goal. Existing progress is kept."
              >
                <select
                  value={draft.defaultGoal}
                  onChange={(event) => change('defaultGoal', Number(event.target.value))}
                >
                  <option value={7}>7 days</option>
                  <option value={14}>14 days</option>
                </select>
              </Field>
              {[
                ['showJourney', 'Show the daily journey'],
                ['showLearning', 'Show the short learning cards'],
                ['showBadges', 'Show the badge collection'],
              ].map(([key, label]) => (
                <label className="fajr-manager-check" key={key}>
                  <input
                    type="checkbox"
                    checked={draft[key]}
                    onChange={(event) => change(key, event.target.checked)}
                  />
                  {label}
                </label>
              ))}
              <div className="fajr-manager-note">
                <strong>Private, gentle progress</strong>
                <p>
                  Guest steps and badges are saved on that browser. Staff do not see a child’s
                  learning history. Progress counts learning and reflection, with no public rankings
                  or attendance claims.
                </p>
                <p>
                  Hiding a section keeps saved progress intact. Badges linked to a hidden section
                  can still show existing achievements.
                </p>
              </div>
              <div className="fajr-manager-note">
                <strong>Prayer times and teaching sources</strong>
                <p>
                  The page reads the published masjid timetable automatically. Update Fajr in the
                  timetable editor.
                </p>
                <Link to="/admin?section=prayer">Open prayer timetable controls</Link>
                <ul>
                  {FAJR_LESSONS.map((lesson) => (
                    <li key={lesson.id}>
                      <a href={lesson.source} target="_blank" rel="noopener noreferrer">
                        {lesson.sourceLabel}
                      </a>
                    </li>
                  ))}
                </ul>
                <p>The learning cards keep their source links with the teaching.</p>
              </div>
            </>
          )}
          {tab === 'session' && (
            <>
              <label className="fajr-manager-check">
                <input
                  type="checkbox"
                  checked={draft.event.enabled}
                  onChange={(event) => changeEvent('enabled', event.target.checked)}
                />
                Show a confirmed organised session
              </label>
              <p>
                Without a session, the page shows a simple family morning plan. Past sessions
                disappear automatically after their end date in London.
              </p>
              <Field label="Session title">
                <input
                  value={draft.event.title}
                  maxLength={120}
                  onChange={(event) => changeEvent('title', event.target.value)}
                />
              </Field>
              <div className="fajr-manager-date-pair">
                <Field label="Start date">
                  <input
                    type="date"
                    value={draft.event.startDate}
                    onChange={(event) => changeEvent('startDate', event.target.value)}
                  />
                </Field>
                <Field label="End date (optional)">
                  <input
                    type="date"
                    min={draft.event.startDate || undefined}
                    value={draft.event.endDate}
                    onChange={(event) => changeEvent('endDate', event.target.value)}
                  />
                </Field>
              </div>
              <Field label="Venue">
                <input
                  value={draft.event.venue}
                  maxLength={180}
                  onChange={(event) => changeEvent('venue', event.target.value)}
                />
              </Field>
              <Field
                label="Confirmed session details"
                hint="Include the meeting time, activities, suitable ages and supervision arrangements. Mention refreshments or rewards only when agreed."
              >
                <textarea
                  value={draft.event.details}
                  maxLength={1200}
                  rows={5}
                  onChange={(event) => changeEvent('details', event.target.value)}
                />
              </Field>
              <Field
                label="Registration or session-details link (optional)"
                hint="Use an existing JIC form path or a secure https:// address."
              >
                <input
                  value={draft.event.registrationUrl}
                  maxLength={1000}
                  placeholder="/forms/your-form"
                  onChange={(event) => changeEvent('registrationUrl', event.target.value)}
                />
              </Field>
              <Field label="Link button text">
                <input
                  value={draft.event.registrationLabel}
                  maxLength={60}
                  onChange={(event) => changeEvent('registrationLabel', event.target.value)}
                />
              </Field>
            </>
          )}
          <div className="fajr-manager-save">
            <button
              type="button"
              className="ops-button"
              disabled={!dirty}
              onClick={() =>
                save().catch((failure) => setError(failure.message || 'Could not save Fajr Club.'))
              }
            >
              <Save size={17} />
              {saving ? 'Saving…' : 'Save Fajr Club'}
            </button>
            <span>{dirty ? 'Unsaved changes' : 'Up to date'}</span>
          </div>
        </fieldset>
        <aside className="fajr-manager-preview">
          <div className="fajr-manager-preview-art">
            <DawnArt />
          </div>
          <span className="fajr-eyebrow">JIC · FAJR CLUB</span>
          <h3>{draft.title}</h3>
          <p>{draft.introduction}</p>
          <small>Welcome preview</small>
          <div className="fajr-manager-visibility">
            <strong>
              {isPageVisible(getContent, FAJR_CLUB_PATH) ? 'Page is visible' : 'Page is hidden'}
            </strong>
            <p>Use page visibility controls to change where visitors can find it.</p>
            <Link to="/admin?section=visibility">Manage page visibility</Link>
          </div>
        </aside>
      </div>
    </section>
  );
}
