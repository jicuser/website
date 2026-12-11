import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useContent } from '@/context/ContentContext';
import { useRegisterAdminSave } from '@/context/AdminSaveContext';
import { supabase } from '@/lib/supabaseClient';
import {
  PAGE_EFFECTS,
  defaultPageEffect,
  normalisePageEffect,
  pageEffectKey,
} from '@/lib/pageAtmosphere';
import '@/styles/hero-atmosphere.css';

/** Saves through the same permission-checked CMS path as other website content. */
export default function PageEffectPicker({ pagePath, onPreview, disabled = false }) {
  const { can } = useAuth();
  const { saveContent } = useContent();
  const id = useId();
  const key = pageEffectKey(pagePath);
  const fallback = defaultPageEffect(pagePath);
  const allowed = can('content');
  const [draft, setDraft] = useState(fallback);
  const [saved, setSaved] = useState(fallback);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const savingLock = useRef(false);
  const dirty = draft !== saved;

  useEffect(() => {
    if (!allowed || !key) {
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    setMessage('');
    supabase
      .from('page_content')
      .select('content_value')
      .eq('content_key', key)
      .maybeSingle()
      .abortSignal(controller.signal)
      .then(({ data, error: failure }) => {
        if (controller.signal.aborted) return;
        if (failure) throw failure;
        const value = normalisePageEffect(data?.content_value, fallback);
        setDraft(value);
        setSaved(value);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setLoadError('The saved decoration could not be loaded. Retry before changing it.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [allowed, key, fallback, revision]);

  useEffect(() => {
    if (!loading && !loadError && key && allowed) onPreview?.(key, draft);
  }, [loading, loadError, key, allowed, draft, onPreview]);

  const save = useCallback(async () => {
    if (!allowed || !key) throw new Error('Website content access is required.');
    // The shared save bar runs registered editors sequentially. Another editor's
    // busy state may still be rendering when its save resolves, so the public
    // controls honour disabled while this handler checks its own readiness.
    if (loading || loadError) throw new Error('Load the saved page before saving its decoration.');
    if (!dirty) return;
    if (savingLock.current) throw new Error('The decoration is already saving.');
    savingLock.current = true;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await saveContent(key, normalisePageEffect(draft), 'text');
      setSaved(draft);
      setMessage('Page decoration saved.');
      window.dispatchEvent(new Event('jic-content-updated'));
    } catch (failure) {
      setError(failure.message || 'The decoration could not be saved.');
      throw failure;
    } finally {
      savingLock.current = false;
      setSaving(false);
    }
  }, [allowed, key, loading, loadError, dirty, draft, saveContent]);

  useRegisterAdminSave(
    save,
    allowed && Boolean(key) && dirty && !loading && !loadError,
    'Save page decoration',
    saving,
  );
  if (!allowed || !key) return null;
  return (
    <section className="admin-panel jic-effect-picker" aria-labelledby={`${id}-title`}>
      <h4 id={`${id}-title`}>Page decoration</h4>
      <p className="jic-effect-note">
        A quiet detail in the page heading. Visitors can pause it or turn it off.
      </p>
      {loadError ? (
        <p role="alert">
          {loadError}{' '}
          <button
            type="button"
            className="admin-button"
            onClick={() => setRevision((current) => current + 1)}
          >
            Retry decoration
          </button>
        </p>
      ) : (
        <>
          <label htmlFor={`${id}-effect`}>Background detail</label>
          <select
            id={`${id}-effect`}
            value={draft}
            disabled={disabled || loading || saving}
            onChange={(event) => {
              setDraft(normalisePageEffect(event.target.value));
              setError('');
              setMessage('');
            }}
          >
            {PAGE_EFFECTS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <div className="admin-actions">
            <button
              type="button"
              className="admin-button"
              disabled={disabled || loading || saving || !dirty}
              onClick={() => save().catch(() => {})}
            >
              {saving ? 'Saving…' : 'Save decoration'}
            </button>
            <small>
              {loading ? 'Loading decoration…' : dirty ? 'Unsaved decoration' : 'Up to date'}
            </small>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
