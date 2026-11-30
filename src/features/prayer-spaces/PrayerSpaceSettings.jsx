import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Copy, ExternalLink, ImagePlus, Save } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useContent } from '@/context/ContentContext';
import { useRegisterAdminSave } from '@/context/AdminSaveContext';
import { supabase } from '@/lib/supabaseClient';
import { createImageUploader } from '@/lib/imageUpload';
import { isPageVisible } from '@/lib/pageVisibility';
import { Field, Notice } from '@/features/operations/shared';
import {
  DEFAULT_PRAYER_SPACE_PAGE,
  PRAYER_SPACE_CONFIG_KEY,
  PRAYER_SPACE_MATERIAL_KEYS,
  PRAYER_SPACE_SHORT_PATH,
  prayerSpaceConfigDraft,
  readPrayerSpaceConfig,
  validatePrayerSpaceDraft,
} from './model';
import PrayerSpaceLayoutEditor from './PrayerSpaceLayoutEditor';
import PrayerSpaceSponsors from './PrayerSpaceSponsors';
import { createPrayerLayout } from './layout';
import './prayer-space-editor.css';

const TABS = [
  ['page', 'Page & images'],
  ['layout', 'Hall layout'],
  ['fundraising', 'Fundraising'],
  ['sponsors', 'Spaces & sponsors'],
  ['publish', 'Publish & share'],
];
const MATERIAL_NAMES = {
  pillars: 'Pillars',
  ceiling: 'Ceiling',
  carpet: 'Carpet',
  qibla: 'Qibla wall',
};

function ImageField({
  label,
  image,
  alt,
  onUpload,
  onRestore,
  restoreLabel = 'Restore original image',
  busy,
  hint,
}) {
  return (
    <div className="ps-editor-image-field">
      <strong>{label}</strong>
      {image && <img src={image} alt={alt || label} loading="lazy" />}
      <div className="ps-editor-image-actions">
        <label className={`ops-secondary${busy ? ' ps-editor-disabled' : ''}`}>
          <ImagePlus size={17} /> Upload image
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) onUpload(file);
            }}
          />
        </label>
        <button type="button" className="ops-secondary" onClick={onRestore} disabled={busy}>
          {restoreLabel}
        </button>
      </div>
      <small>{hint || 'JPEG, PNG or WebP. Use a wide image for the main hall.'}</small>
    </div>
  );
}

export default function PrayerSpaceSettings() {
  const { can } = useAuth();
  const allowed = can('content');
  const viewAllowed = allowed || can('fundraising') || can('finance');
  const [params, setParams] = useSearchParams();
  const { getContent, saveContent } = useContent();
  const [draft, setDraft] = useState(() => prayerSpaceConfigDraft(null));
  const [saved, setSaved] = useState(() => prayerSpaceConfigDraft(null));
  const [savedConfig, setSavedConfig] = useState(() => readPrayerSpaceConfig(null));
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [campaignLoading, setCampaignLoading] = useState(true);
  const [campaignWarning, setCampaignWarning] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const requestedTab = params.get('tab');
  const tab =
    allowed && TABS.some(([key]) => key === requestedTab)
      ? requestedTab
      : allowed && !requestedTab
        ? 'page'
        : 'sponsors';
  const setTab = (value) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('tab', value);
      return next;
    });
  const savedLayout = useMemo(() => createPrayerLayout(savedConfig.layout), [savedConfig]);
  const [material, setMaterial] = useState('pillars');
  const inFlight = useRef(false);
  const uploadInFlight = useRef(false);
  const mounted = useRef(true);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const busy = loading || saving || uploading || Boolean(loadError);
  const shortUrl =
    typeof window === 'undefined'
      ? PRAYER_SPACE_SHORT_PATH
      : `${window.location.origin}${PRAYER_SPACE_SHORT_PATH}`;
  const pageVisible = isPageVisible(getContent, '/fund-a-prayer-space');

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!viewAllowed) return undefined;
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20000);
    setLoading(true);
    setLoadError('');
    setCampaignLoading(true);
    setCampaignWarning('');
    // Campaign availability must not prevent editing the page and measured layout.
    const contentRequest = Promise.resolve(
      supabase
        .from('page_content')
        .select('content_value')
        .eq('content_key', PRAYER_SPACE_CONFIG_KEY)
        .maybeSingle()
        .abortSignal(controller.signal),
    );
    const campaignsRequest = Promise.resolve(
      supabase.rpc('public_community_campaigns').abortSignal(controller.signal),
    );
    Promise.resolve(contentRequest)
      .then(({ data, error: failure }) => {
        if (failure) throw failure;
        const config = readPrayerSpaceConfig(data?.content_value);
        const next = prayerSpaceConfigDraft(config);
        if (active) {
          setDraft(next);
          setSaved(next);
          setSavedConfig(config);
        }
      })
      .catch(() => {
        if (active)
          setLoadError('Could not load the saved page. Reload settings before making changes.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    Promise.allSettled([contentRequest, campaignsRequest])
      .then(async ([contentResult, campaignResult]) => {
        if (!active) return;
        if (campaignResult.status === 'rejected' || campaignResult.value.error) {
          setCampaignWarning(
            'Campaign choices could not be loaded. Your existing link is kept; you can still save page and layout changes.',
          );
          return;
        }
        let options = Array.isArray(campaignResult.value.data) ? campaignResult.value.data : [];
        const slug =
          contentResult.status === 'fulfilled'
            ? readPrayerSpaceConfig(contentResult.value.data?.content_value).campaignSlug
            : '';
        if (slug && !options.some((item) => item.slug === slug)) {
          const linked = await supabase
            .rpc('public_community_campaigns', { p_slug: slug })
            .abortSignal(controller.signal);
          if (linked.error) {
            if (active)
              setCampaignWarning(
                'The linked campaign could not be checked. The saved link will be kept.',
              );
          } else if (Array.isArray(linked.data)) options = [...options, ...linked.data];
        }
        if (active)
          setCampaigns(options.filter((item) => item.status === 'published' || item.slug === slug));
      })
      .catch(() => {
        if (active)
          setCampaignWarning('Campaign choices are unavailable. Your saved campaign link is kept.');
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (active) setCampaignLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [viewAllowed, attempt]);

  const save = useCallback(async () => {
    if (!allowed) throw new Error('Website content access is required.');
    if (loading || loadError) throw new Error('Load the saved page before saving changes.');
    if (uploadInFlight.current) throw new Error('Wait for the image upload to finish.');
    if (!dirty) return;
    if (inFlight.current) throw new Error('The prayer-space page is already saving.');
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
      if (mounted.current) {
        setDraft((current) => (current === submitted ? next : current));
        setSaved(next);
        setSavedConfig(clean);
        setMessage('Saved. Your page, images and hall layout are now updated on the website.');
      }
      window.dispatchEvent(new Event('jic-content-updated'));
    } finally {
      inFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  }, [allowed, loading, loadError, dirty, draft, saved.campaignSlug, campaigns, saveContent]);
  useRegisterAdminSave(
    save,
    allowed && dirty && !loading && !loadError,
    'Save prayer-space page',
    saving || uploading,
  );

  function update(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
    setMessage('');
    setError('');
  }
  function updatePage(key, value) {
    setDraft((current) => ({ ...current, page: { ...current.page, [key]: value } }));
    setMessage('');
    setError('');
  }
  function updateDetail(key, value) {
    const detailKey = material;
    setDraft((current) => ({
      ...current,
      page: {
        ...current.page,
        details: {
          ...current.page.details,
          [detailKey]: { ...current.page.details[detailKey], [key]: value },
        },
      },
    }));
    setMessage('');
    setError('');
  }
  async function upload(file, apply) {
    if (!allowed || uploadInFlight.current || inFlight.current) return;
    uploadInFlight.current = true;
    setUploading(true);
    setError('');
    setMessage('');
    try {
      const image = await createImageUploader(supabase)(file, 'prayer-spaces');
      if (mounted.current) {
        apply(image);
        setMessage('Image uploaded. Save the page to publish it.');
      }
    } catch (failure) {
      if (mounted.current) setError(failure.message || 'The image could not be uploaded.');
    } finally {
      uploadInFlight.current = false;
      if (mounted.current) setUploading(false);
    }
  }
  async function copyShortLink() {
    try {
      await navigator.clipboard.writeText(shortUrl);
      setMessage('Short link copied.');
      setError('');
    } catch {
      setError('Copy the short link from the field below.');
    }
  }
  const linkedMissing =
    draft.campaignSlug && !campaigns.some((item) => item.slug === draft.campaignSlug);
  if (!viewAllowed) return null;
  return (
    <section className="ops-panel ps-editor" aria-labelledby="ps-editor-title">
      <header className="ps-editor-header">
        <div>
          <p className="ops-eyebrow">Website appeal</p>
          <h2 id="ps-editor-title">Prayer-space appeal</h2>
          <p>Edit the page, match the hall layout and connect your fundraising.</p>
        </div>
        <Link
          className="ops-secondary"
          to={PRAYER_SPACE_SHORT_PATH}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink size={16} /> Open page
        </Link>
      </header>
      <nav className="ps-editor-tabs" aria-label="Prayer-space settings">
        {TABS.filter(([key]) => allowed || key === 'sponsors').map(([key, label]) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </nav>
      {loading && <p role="status">Loading saved settings…</p>}
      {loadError && (
        <div className="ops-notice ops-error" role="alert">
          {loadError}{' '}
          <button type="button" onClick={() => setAttempt((value) => value + 1)}>
            Reload settings
          </button>
        </div>
      )}
      <Notice error={error} message={message} />
      {uploading && <p role="status">Uploading image…</p>}
      {tab === 'sponsors' && !loading && !loadError && (
        <>
          {dirty && (
            <p className="ops-notice">
              The space catalogue uses your saved hall layout and target. Save your page changes
              before synchronising the catalogue.
            </p>
          )}
          <PrayerSpaceSponsors config={savedConfig} layout={savedLayout} />
        </>
      )}
      {allowed && tab !== 'sponsors' && (
        <fieldset disabled={busy} className="ps-editor-fields">
          {tab === 'page' && (
            <div className="ps-editor-page-tab">
              <div className="ps-editor-grid">
                <Field label="Page title">
                  <input
                    value={draft.page.title}
                    maxLength={100}
                    onChange={(event) => updatePage('title', event.target.value)}
                  />
                </Field>
                <Field label="Opening message">
                  <textarea
                    rows={3}
                    value={draft.page.intro}
                    maxLength={400}
                    onChange={(event) => updatePage('intro', event.target.value)}
                  />
                </Field>
              </div>
              <ImageField
                label="Main prayer-hall image"
                image={draft.page.heroImage}
                alt={draft.page.heroAlt}
                busy={busy}
                onUpload={(file) => upload(file, (url) => updatePage('heroImage', url))}
                onRestore={() => updatePage('heroImage', DEFAULT_PRAYER_SPACE_PAGE.heroImage)}
              />
              <div className="ps-editor-grid">
                <Field
                  label="Image description"
                  hint="A short description for people using a screen reader."
                >
                  <input
                    value={draft.page.heroAlt}
                    maxLength={240}
                    onChange={(event) => updatePage('heroAlt', event.target.value)}
                  />
                </Field>
                <Field label="Caption below the main image" hint="Leave blank for no caption.">
                  <input
                    value={draft.page.heroCaption}
                    maxLength={240}
                    onChange={(event) => updatePage('heroCaption', event.target.value)}
                  />
                </Field>
              </div>
              <label className="ops-check">
                <input
                  type="checkbox"
                  checked={draft.page.showCurrentImage}
                  onChange={(event) => updatePage('showCurrentImage', event.target.checked)}
                />
                <span>Add a current-hall image for comparison</span>
              </label>
              {draft.page.showCurrentImage && (
                <div className="ps-editor-inset">
                  <ImageField
                    label="Current prayer-hall image"
                    image={draft.page.currentImage}
                    alt={draft.page.currentAlt}
                    busy={busy}
                    onUpload={(file) => upload(file, (url) => updatePage('currentImage', url))}
                    onRestore={() => {
                      updatePage('currentImage', DEFAULT_PRAYER_SPACE_PAGE.currentImage);
                      updatePage('currentAlt', DEFAULT_PRAYER_SPACE_PAGE.currentAlt);
                    }}
                    hint="The original comparison image is a visual reconstruction. Upload a current photograph for a direct before-and-after comparison."
                  />
                  <Field label="Current image description">
                    <input
                      value={draft.page.currentAlt}
                      maxLength={240}
                      onChange={(event) => updatePage('currentAlt', event.target.value)}
                    />
                  </Field>
                </div>
              )}
              <div className="ps-editor-section-heading">
                <h3>Hall finishes</h3>
                <p>
                  These are the words and images visitors see when they explore each part of the
                  hall.
                </p>
              </div>
              <div className="ps-editor-grid">
                <Field label="Section heading">
                  <input
                    value={draft.page.materialsTitle}
                    maxLength={120}
                    onChange={(event) => updatePage('materialsTitle', event.target.value)}
                  />
                </Field>
                <Field label="Section introduction">
                  <textarea
                    rows={3}
                    value={draft.page.materialsIntro}
                    maxLength={500}
                    onChange={(event) => updatePage('materialsIntro', event.target.value)}
                  />
                </Field>
              </div>
              <div className="ps-editor-view-switch" aria-label="Choose a hall finish to edit">
                {PRAYER_SPACE_MATERIAL_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={material === key}
                    onClick={() => setMaterial(key)}
                  >
                    {MATERIAL_NAMES[key]}
                  </button>
                ))}
              </div>
              <div className="ps-editor-grid">
                <div>
                  <Field label={`${MATERIAL_NAMES[material]} heading`}>
                    <input
                      value={draft.page.details[material].title}
                      maxLength={100}
                      onChange={(event) => updateDetail('title', event.target.value)}
                    />
                  </Field>
                  <Field label={`${MATERIAL_NAMES[material]} description`}>
                    <textarea
                      rows={5}
                      value={draft.page.details[material].body}
                      maxLength={1000}
                      onChange={(event) => updateDetail('body', event.target.value)}
                    />
                  </Field>
                </div>
                <ImageField
                  label={`${MATERIAL_NAMES[material]} image`}
                  image={draft.page.details[material].image || draft.page.heroImage}
                  alt={draft.page.details[material].title}
                  busy={busy}
                  onUpload={(file) => upload(file, (url) => updateDetail('image', url))}
                  onRestore={() => updateDetail('image', '')}
                  restoreLabel="Use main hall image"
                  hint="Upload a close-up, or use the main hall image."
                />
              </div>
            </div>
          )}
          {tab === 'layout' && (
            <PrayerSpaceLayoutEditor
              value={draft.layout}
              onChange={(value) => update('layout', value)}
            />
          )}
          {tab === 'fundraising' && (
            <div>
              <div className="ps-editor-section-heading">
                <h3>Connect the appeal</h3>
                <p>
                  Choose the campaign that receives donations. The page uses its confirmed
                  fundraising total.
                </p>
              </div>
              {campaignLoading && <p role="status">Loading published campaigns…</p>}
              {campaignWarning && (
                <p className="ops-notice" role="status">
                  {campaignWarning}
                </p>
              )}
              <Field
                label="Fundraising campaign"
                hint="Leave blank to use the standard JIC donation page without showing a campaign total."
              >
                <select
                  value={draft.campaignSlug}
                  disabled={campaignLoading}
                  onChange={(event) => update('campaignSlug', event.target.value)}
                >
                  <option value="">JIC general donations</option>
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
              <div className="ps-editor-grid">
                <Field
                  label="Agreed contribution for a whole space (£)"
                  hint="Optional. Use the agreed fundraising amount, or leave blank for contributions of any amount."
                >
                  <input
                    inputMode="decimal"
                    value={draft.unitAmount}
                    maxLength={10}
                    placeholder="Any amount"
                    onChange={(event) => update('unitAmount', event.target.value)}
                  />
                </Field>
                <Field
                  label="Confirmed number of prayer spaces"
                  hint="Optional. Enter the approved count once the hall layout has been measured."
                >
                  <input
                    inputMode="numeric"
                    value={draft.spaceCount}
                    maxLength={5}
                    placeholder="Not yet confirmed"
                    onChange={(event) => update('spaceCount', event.target.value)}
                  />
                </Field>
              </div>
              <p className="ops-help">
                Donations support the shared masjid. Finance staff can allocate received campaign
                payments in Spaces & sponsors. Selecting a space does not reserve a personal prayer
                place or record a payment.
              </p>
              {can('fundraising') && (
                <Link className="ops-secondary" to="/admin?section=fundraising">
                  Manage campaigns and donations
                </Link>
              )}
            </div>
          )}
          {tab === 'publish' && (
            <div>
              <div className="ps-editor-section-heading">
                <h3>Where visitors find the appeal</h3>
                <p>
                  The prayer-space page is always available at its own link while the page is
                  enabled in Website pages.
                </p>
              </div>
              <label className="ops-check ps-editor-confirm">
                <input
                  type="checkbox"
                  checked={draft.homeEnabled}
                  onChange={(event) => update('homeEnabled', event.target.checked)}
                />
                <span>
                  <strong>Show a feature on the regular homepage</strong>
                  <small>
                    Add the hall image and a link to the appeal alongside the other homepage
                    sections.
                  </small>
                </span>
              </label>
              <label className="ops-check ps-editor-confirm">
                <input
                  type="checkbox"
                  checked={draft.landingEnabled}
                  onChange={(event) => update('landingEnabled', event.target.checked)}
                />
                <span>
                  <strong>Use this appeal as the website landing page</strong>
                  <small>
                    Visitors opening jicmasjid.org see the appeal first. The regular homepage
                    remains available at /home; the installed app keeps its usual home screen.
                  </small>
                </span>
              </label>
              <Link className="ops-secondary" to="/admin?section=visibility">
                Show or hide website pages
              </Link>
              {!pageVisible && (
                <p className="ops-notice">
                  This page is currently hidden in Website pages. Enable it there before using it as
                  the landing page.
                </p>
              )}
              <Field label="Short link" hint="Use this on posters, in messages and in QR codes.">
                <input value={shortUrl} readOnly onFocus={(event) => event.target.select()} />
              </Field>
              <div className="ops-actions">
                <button type="button" className="ops-secondary" onClick={copyShortLink}>
                  <Copy size={16} /> Copy short link
                </button>
                <Link
                  className="ops-secondary"
                  to="/home"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open regular homepage
                </Link>
              </div>
            </div>
          )}
        </fieldset>
      )}
      {allowed && tab !== 'sponsors' && (
        <footer className="ps-editor-save">
          <span>{dirty ? 'You have unsaved changes.' : 'All changes saved.'}</span>
          <div className="ops-actions">
            <button
              type="button"
              className="ops-secondary"
              disabled={busy || !dirty}
              onClick={() => {
                setDraft(saved);
                setError('');
                setMessage('Unsaved edits discarded.');
              }}
            >
              Discard edits
            </button>
            <button
              type="button"
              className="ops-button"
              disabled={busy || !dirty}
              onClick={() => save().catch((failure) => setError(failure.message))}
            >
              <Save size={17} /> {saving ? 'Saving…' : 'Save page'}
            </button>
          </div>
        </footer>
      )}
    </section>
  );
}
