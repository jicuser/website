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
  FAJR_CLUB_NAME,
  FAJR_CLUB_PATH,
  readFajrClubConfig,
  validateFajrClubConfig,
} from './model';
import { DawnArt } from './FajrArt';
import PageEffectPicker from '@/components/admin/PageEffectPicker';
import './fajr-club.css';
import './holiday-fajr-manager.css';
import FajrAttendanceManager from './FajrAttendanceManager';

export default function FajrClubManager() {
  const { can } = useAuth();
  const { getContent, saveContent } = useContent();
  const allowed = can('content');
  const [draft, setDraft] = useState(() => readFajrClubConfig(null));
  const [saved, setSaved] = useState(() => readFajrClubConfig(null));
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
            `The saved ${FAJR_CLUB_NAME} page could not be loaded. Reload before making changes.`,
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
    if (lock.current) throw new Error(`${FAJR_CLUB_NAME} is already saving.`);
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
        setMessage(`${FAJR_CLUB_NAME} saved. The website now uses these settings.`);
      }
      window.dispatchEvent(new Event('jic-content-updated'));
    } finally {
      lock.current = false;
      if (mounted.current) setSaving(false);
    }
  }, [allowed, loading, loadError, dirty, draft, saveContent]);
  useRegisterAdminSave(
    save,
    allowed && dirty && !loading && !loadError,
    `Save ${FAJR_CLUB_NAME}`,
    saving,
  );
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
  if (!allowed)
    return can('forms_madrassah') ? (
      <FajrAttendanceManager />
    ) : (
      <p>Staff access is required to manage {FAJR_CLUB_NAME}.</p>
    );
  return (
    <section className="fajr-manager" aria-labelledby="fajr-manager-title">
      <header className="fajr-manager-heading">
        <div>
          <p className="fajr-eyebrow">
            <Sunrise size={17} />
            HOLIDAY MORNINGS
          </p>
          <h2 id="fajr-manager-title">{FAJR_CLUB_NAME}</h2>
          <p>Set the holiday mornings, children’s breakfast and support details.</p>
        </div>
        <Link
          className="ops-secondary"
          to={FAJR_CLUB_PATH}
          target="_blank"
          rel="noopener noreferrer"
        >
          View page
          <ArrowUpRight size={16} />
        </Link>
      </header>
      {loading && <p role="status">Loading {FAJR_CLUB_NAME} settings…</p>}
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
      <div className="fajr-manager-grid">
        <fieldset
          disabled={loading || saving || Boolean(loadError)}
          className="fajr-manager-fields"
        >
          <legend className="sr-only">{FAJR_CLUB_NAME} content</legend>
          <section className="fajr-manager-section" aria-labelledby="fajr-holidays-heading">
            <div>
              <h3 id="fajr-holidays-heading">Holiday mornings</h3>
              <p>Children come to Fajr with a parent or guardian, who stays with them.</p>
            </div>
            <label className="fajr-manager-check">
              <input
                type="checkbox"
                checked={draft.event.enabled}
                onChange={(event) => changeEvent('enabled', event.target.checked)}
              />
              Show confirmed holiday dates
            </label>
            <p className="fajr-manager-help">
              Until dates are confirmed, the page says they will be announced here. Past dates
              disappear automatically.
            </p>
            {draft.event.enabled && (
              <div className="fajr-manager-section-fields">
                <Field label="Session title">
                  <input
                    value={draft.event.title}
                    maxLength={120}
                    placeholder={FAJR_CLUB_NAME}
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
                    placeholder="Jamatia Islamic Centre"
                    onChange={(event) => changeEvent('venue', event.target.value)}
                  />
                </Field>
                <Field
                  label="Holiday morning details"
                  hint="Say which mornings are running and where families should meet. Fajr prayer times come from the published timetable."
                >
                  <textarea
                    value={draft.event.details}
                    maxLength={1200}
                    rows={4}
                    onChange={(event) => changeEvent('details', event.target.value)}
                  />
                </Field>
                <details className="fajr-manager-disclosure">
                  <summary>Optional details link</summary>
                  <div className="fajr-manager-section-fields">
                    <Field
                      label="Session details link (optional)"
                      hint="Use a website path or a secure https:// address."
                    >
                      <input
                        value={draft.event.registrationUrl}
                        maxLength={1000}
                        placeholder="/contact"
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
                  </div>
                </details>
              </div>
            )}
          </section>
          <section className="fajr-manager-section" aria-labelledby="fajr-breakfast-heading">
            <div>
              <h3 id="fajr-breakfast-heading">Breakfast &amp; support</h3>
              <p>A simple breakfast for the children only, supported by small donations.</p>
            </div>
            <Field label="Breakfast message">
              <textarea
                value={draft.breakfastText}
                rows={3}
                maxLength={500}
                onChange={(event) => change('breakfastText', event.target.value)}
              />
            </Field>
            <Field label="Donation message">
              <textarea
                value={draft.supportText}
                rows={3}
                maxLength={500}
                onChange={(event) => change('supportText', event.target.value)}
              />
            </Field>
            <Field
              label="Breakfast support link (optional)"
              hint="Add an approved link for breakfast donations. Leave blank to direct people to the JIC contact page."
            >
              <input
                value={draft.supportUrl}
                maxLength={1000}
                placeholder="https://"
                onChange={(event) => change('supportUrl', event.target.value)}
              />
            </Field>
          </section>
          <details className="fajr-manager-section fajr-manager-disclosure">
            <summary>Page wording</summary>
            <div className="fajr-manager-section-fields">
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
            </div>
          </details>
          <PageEffectPicker
            pagePath={FAJR_CLUB_PATH}
            disabled={loading || saving || Boolean(loadError)}
          />
          <div className="fajr-manager-save">
            <button
              type="button"
              className="ops-button"
              disabled={!dirty}
              onClick={() =>
                save().catch((failure) =>
                  setError(failure.message || `Could not save ${FAJR_CLUB_NAME}.`),
                )
              }
            >
              <Save size={17} />
              {saving ? 'Saving…' : `Save ${FAJR_CLUB_NAME}`}
            </button>
            <span>{dirty ? 'Unsaved changes' : 'Up to date'}</span>
          </div>
        </fieldset>
        <aside className="fajr-manager-preview">
          <div className="fajr-manager-preview-art">
            <DawnArt />
          </div>
          <span className="fajr-eyebrow">JIC · {FAJR_CLUB_NAME}</span>
          <h3>{draft.title}</h3>
          <p>{draft.introduction}</p>
          <small>Welcome preview</small>
          <div className="fajr-manager-preview-summary">
            <p>Parents or guardians stay with their children.</p>
            <p>Breakfast is provided for children.</p>
          </div>
          <div className="fajr-manager-visibility">
            <strong>
              {isPageVisible(getContent, FAJR_CLUB_PATH) ? 'Page is visible' : 'Page is hidden'}
            </strong>
            <p>Use page visibility controls to change where visitors can find it.</p>
            <Link to="/admin?section=visibility">Manage page visibility</Link>
          </div>
        </aside>
      </div>
      <FajrAttendanceManager />
    </section>
  );
}
