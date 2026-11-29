import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useContent } from '@/context/ContentContext';
import { useRegisterAdminSave } from '@/context/AdminSaveContext';
import { supabase } from '@/lib/supabaseClient';
import { Field, Notice } from '@/features/operations/shared';
import {
  PRAYER_SPACE_CONFIG_KEY,
  prayerSpaceConfigDraft,
  readPrayerSpaceConfig,
  validatePrayerSpaceDraft,
} from './model';

export default function PrayerSpaceSettings() {
  const { can } = useAuth();
  const allowed = can('content');
  const { saveContent } = useContent();
  const [draft, setDraft] = useState(() => prayerSpaceConfigDraft(null));
  const [saved, setSaved] = useState(() => prayerSpaceConfigDraft(null));
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const inFlight = useRef(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  useEffect(() => {
    if (!allowed) return undefined;
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20000);
    setLoading(true);
    setLoadError('');
    Promise.all([
      supabase
        .from('page_content')
        .select('content_value')
        .eq('content_key', PRAYER_SPACE_CONFIG_KEY)
        .maybeSingle()
        .abortSignal(controller.signal),
      supabase.rpc('public_community_campaigns').abortSignal(controller.signal),
    ])
      .then(async ([contentResult, campaignResult]) => {
        if (contentResult.error || campaignResult.error)
          throw contentResult.error || campaignResult.error;
        const config = readPrayerSpaceConfig(contentResult.data?.content_value);
        let options = Array.isArray(campaignResult.data) ? campaignResult.data : [];
        // The public list is capped; retain a previously linked older campaign.
        if (config.campaignSlug && !options.some((item) => item.slug === config.campaignSlug)) {
          const linked = await supabase
            .rpc('public_community_campaigns', { p_slug: config.campaignSlug })
            .abortSignal(controller.signal);
          if (linked.error) throw linked.error;
          if (Array.isArray(linked.data)) options = [...options, ...linked.data];
        }
        if (!active) return;
        const next = prayerSpaceConfigDraft(config);
        setCampaigns(
          options.filter(
            (item) => item.status === 'published' || item.slug === config.campaignSlug,
          ),
        );
        setDraft(next);
        setSaved(next);
      })
      .catch(() => {
        if (active)
          setLoadError('Could not load the prayer-space settings. Reload before making changes.');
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
  }, [allowed, attempt]);

  const save = useCallback(async () => {
    if (!allowed) throw new Error('Website content access is required.');
    if (loading || loadError) throw new Error('Load the prayer-space settings before saving.');
    if (!dirty) return;
    if (inFlight.current) throw new Error('Prayer-space settings are already saving.');
    const submitted = draft;
    const clean = validatePrayerSpaceDraft(submitted);
    if (
      clean.campaignSlug &&
      clean.campaignSlug !== saved.campaignSlug &&
      !campaigns.some((item) => item.slug === clean.campaignSlug && item.status === 'published')
    )
      throw new Error('Choose a published campaign from the list.');
    inFlight.current = true;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await saveContent(PRAYER_SPACE_CONFIG_KEY, JSON.stringify(clean), 'json');
      const next = prayerSpaceConfigDraft(clean);
      setDraft((current) => (current === submitted ? next : current));
      setSaved(next);
      setMessage('Prayer-space page settings saved.');
      window.dispatchEvent(new Event('jic-content-updated'));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }, [allowed, loading, loadError, dirty, draft, saved.campaignSlug, campaigns, saveContent]);
  useRegisterAdminSave(
    save,
    allowed && dirty && !loading && !loadError,
    'Save prayer-space settings',
    saving,
  );

  if (!allowed) return null;
  function update(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
    setMessage('');
    setError('');
  }
  const linkedMissing =
    draft.campaignSlug && !campaigns.some((item) => item.slug === draft.campaignSlug);
  return (
    <details className="ops-panel" style={{ marginBottom: '1.5rem' }}>
      <summary>
        <strong>Fund a Prayer Space · website settings</strong>
      </summary>
      <p className="ops-help">
        Choose whether the appeal appears on the homepage and which public campaign supplies
        confirmed progress.
      </p>
      {loading && <p role="status">Loading prayer-space settings…</p>}
      {loadError && (
        <p className="ops-notice ops-error" role="alert">
          {loadError}{' '}
          <button type="button" onClick={() => setAttempt((value) => value + 1)}>
            Reload settings
          </button>
        </p>
      )}
      <Notice error={error} message={message} />
      <div className="ops-form">
        <fieldset disabled={loading || saving || Boolean(loadError)}>
          <label className="ops-check">
            <input
              type="checkbox"
              checked={draft.homeEnabled}
              onChange={(event) => update('homeEnabled', event.target.checked)}
            />
            <span>Show the prayer-space feature on the homepage</span>
          </label>
          <Field
            label="Confirmed campaign"
            hint="Only an existing public campaign supplies the progress total. Leave blank to show the design concept without a live total."
          >
            <select
              value={draft.campaignSlug}
              onChange={(event) => update('campaignSlug', event.target.value)}
            >
              <option value="">Design concept · no linked campaign</option>
              {linkedMissing && (
                <option value={draft.campaignSlug}>
                  Previously linked campaign · currently unavailable
                </option>
              )}
              {campaigns.map((campaign) => (
                <option key={campaign.id} value={campaign.slug}>
                  {campaign.title}
                  {campaign.status === 'closed' ? ' · closed' : ''}
                </option>
              ))}
            </select>
          </Field>
          <div className="ops-form-grid">
            <Field
              label="Approved amount per space (£)"
              hint="Optional. Enter only an agreed fundraising amount; this does not change the campaign target."
            >
              <input
                inputMode="decimal"
                value={draft.unitAmount}
                maxLength={10}
                placeholder="Not yet confirmed"
                onChange={(event) => update('unitAmount', event.target.value)}
              />
            </Field>
            <Field
              label="Confirmed number of spaces"
              hint="Optional. Use an approved measured layout. The photo-based selector remains illustrative."
            >
              <input
                inputMode="numeric"
                value={draft.spaceCount}
                maxLength={5}
                placeholder="Awaiting measured plan"
                onChange={(event) => update('spaceCount', event.target.value)}
              />
            </Field>
          </div>
          <p className="ops-help">
            Individual space colours are a demonstration until confirmed space allocations are
            connected. Linking a campaign does not allocate its donations to the selected space or
            change its published fundraising purpose.
          </p>
          <div className="ops-actions">
            <button
              className="ops-button"
              type="button"
              disabled={!dirty}
              onClick={() => save().catch((failure) => setError(failure.message))}
            >
              {saving ? 'Saving…' : 'Save prayer-space settings'}
            </button>
            <Link className="ops-secondary" to="/fund-a-prayer-space">
              Open prayer-space page
            </Link>
          </div>
        </fieldset>
      </div>
    </details>
  );
}
