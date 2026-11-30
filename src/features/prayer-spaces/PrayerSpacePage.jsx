import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Box, CheckCircle2, Copy, Heart, Layers3, List, Ruler, Share2, Users } from 'lucide-react';
import { useContent } from '@/context/ContentContext';
import { isPageVisible } from '@/lib/pageVisibility';
import PageMetadata from '@/components/shell/PageMetadata';
import { PRAYER_SPACE_ASSETS, PRAYER_SPACE_CONFIG_KEY, readPrayerSpaceConfig } from './model';
import usePrayerSpaceCampaign from './usePrayerSpaceCampaign';
import usePrayerSpaceFunding from './usePrayerSpaceFunding';
import {
  PRAYER_FUNDING_LABELS,
  prayerSpaceFundingProgress,
  prayerSpaceFundingStatuses,
} from './fundingPresentation';
import { createPrayerLayout } from './layout';
import { prayerSpaceShareParams } from './share';
import {
  formatPrayerMoney as money,
  parsePrayerContributionPence,
  prayerGivingDestination,
} from './giving';
import PrayerSpaceDialog from './PrayerSpaceDialog';
import HallViewer from './HallViewer';
import SpaceDetail from './SpaceDetail';
import './prayer-spaces.css';

const PrayerContribution = lazy(() => import('./PrayerContribution'));
const VIEWS = [
  ['3d', '3D hall', Box],
  ['plan', 'Floor plan', Layers3],
  ['list', 'Space list', List],
];
const MATERIALS = [
  ['pillars', 'Pillars', Box],
  ['ceiling', 'Ceiling', Layers3],
  ['carpet', 'Carpet', Ruler],
  ['qibla', 'Qibla wall', Heart],
];

function Progress({ raised, target }) {
  const progress = target > 0 ? Math.min(100, Math.max(0, (raised / target) * 100)) : 0;
  return (
    <div
      className="ps-progress"
      role="progressbar"
      aria-label="Campaign progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress)}
    >
      <span style={{ width: `${progress}%` }} />
    </div>
  );
}

function useSelectionDock(explorer, selector) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!window.IntersectionObserver || !explorer.current || !selector.current) return undefined;
    let inExplorer = false;
    let inSelector = false;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === explorer.current) inExplorer = entry.isIntersecting;
        if (entry.target === selector.current) inSelector = entry.isIntersecting;
      }
      setVisible(inExplorer && !inSelector);
    });
    observer.observe(explorer.current);
    observer.observe(selector.current);
    return () => observer.disconnect();
  }, [explorer, selector]);
  return visible;
}

export default function PrayerSpacePage() {
  const { getContent } = useContent();
  const raw = getContent(PRAYER_SPACE_CONFIG_KEY, '{}');
  const config = useMemo(() => readPrayerSpaceConfig(raw), [raw]);
  const page = config.page;
  const { campaign, loading, error: campaignError } = usePrayerSpaceCampaign(config);
  const [searchParams] = useSearchParams();
  const incomingSpace = searchParams.get('space') || '';
  const [selectedId, setSelectedId] = useState(incomingSpace);
  const [view, setView] = useState('3d');
  const [finish, setFinish] = useState('proposed');
  const [row, setRow] = useState('all');
  const [fundingFilter, setFundingFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [showDimensions, setShowDimensions] = useState(false);
  const [amount, setAmount] = useState('100');
  const [amountError, setAmountError] = useState('');
  const [review, setReview] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareError, setShareError] = useState('');
  const [material, setMaterial] = useState('pillars');
  const [unavailableImages, setUnavailableImages] = useState(() => new Set());
  const exploreRef = useRef(null);
  const selectorRef = useRef(null);
  const detailRef = useRef(null);
  const selectionFrame = useRef(null);
  const showDock = useSelectionDock(exploreRef, selectorRef);
  const layout = useMemo(() => createPrayerLayout(config.layout), [config.layout]);
  const selected = layout.slots.find((space) => space.id === selectedId) || layout.slots[0];
  const rowNumbers = [...new Set(layout.slots.map((space) => space.row))];
  const showDonate = isPageVisible(getContent, '/donate');
  const showFundraise = isPageVisible(getContent, '/fundraise');
  const showStartFundraiser = showFundraise && isPageVisible(getContent, '/fundraise/new');
  const giving = prayerGivingDestination(config, campaign, {
    donate: showDonate,
    fundraise: showFundraise,
    campaign: Boolean(campaign && isPageVisible(getContent, `/fundraise/${campaign.slug}`)),
  });
  const publicCampaign = giving.campaign;
  const fundingState = usePrayerSpaceFunding(config.campaignSlug, Boolean(publicCampaign));
  const selectedFunding = publicCampaign ? fundingState.byId[selected?.id] || null : null;
  const fundingProgress = prayerSpaceFundingProgress(selectedFunding);
  const statusById = useMemo(
    () => prayerSpaceFundingStatuses(layout.slots, publicCampaign ? fundingState.byId : {}),
    [layout.slots, publicCampaign, fundingState.byId],
  );
  const fundingCounts = useMemo(
    () =>
      Object.values(statusById).reduce((totals, status) => {
        totals[status] = (totals[status] || 0) + 1;
        return totals;
      }, {}),
    [statusById],
  );
  const hasFunding = Boolean(
    fundingCounts.available || fundingCounts.partial || fundingCounts.funded,
  );
  const filtered = useMemo(
    () =>
      layout.slots.filter(
        (space) =>
          (row === 'all' || space.row === Number(row)) &&
          (!hasFunding || fundingFilter === 'all' || statusById[space.id] === fundingFilter) &&
          space.id.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [layout.slots, row, query, hasFunding, fundingFilter, statusById],
  );
  const viewerLayout = useMemo(() => ({ ...layout, slots: filtered }), [layout, filtered]);
  const wholeSpaceAmount = fundingProgress
    ? fundingProgress.remainingPence || null
    : giving.unitTargetPence;
  const showCurrent = page.showCurrentImage && Boolean(page.currentImage);
  const currentFinish = showCurrent ? finish : 'proposed';
  const heroImage = currentFinish === 'current' ? page.currentImage : page.heroImage;
  const materialContent = page.details[material];
  const shareUrl =
    typeof window === 'undefined'
      ? ''
      : `${window.location.origin}/space${selected ? `?${prayerSpaceShareParams(config.layout, selected.id)}#whole-space` : ''}`;
  const shortUrl = typeof window === 'undefined' ? '' : `${window.location.origin}/space`;

  useEffect(() => {
    setSelectedId(incomingSpace);
    setQuery('');
    setRow('all');
    setFundingFilter('all');
  }, [incomingSpace]);

  useEffect(
    () => () => {
      if (selectionFrame.current !== null) window.cancelAnimationFrame(selectionFrame.current);
    },
    [],
  );

  // A campaign change must never leave stale bank instructions open.
  useEffect(() => {
    setReview(null);
  }, [giving.reference, giving.canGive, config.campaignSlug]);

  function choose(id) {
    setSelectedId(id);
    setAmountError('');
    if (selectionFrame.current !== null) window.cancelAnimationFrame(selectionFrame.current);
    selectionFrame.current = window.requestAnimationFrame(() => {
      detailRef.current?.focus({ preventScroll: true });
      detailRef.current?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      });
      selectionFrame.current = null;
    });
  }
  function reviewContribution(event) {
    event.preventDefault();
    const pence = parsePrayerContributionPence(amount);
    if (pence === null)
      return setAmountError(
        'Enter an amount between £0.01 and £1,000,000, with up to two decimal places.',
      );
    if (!giving.canGive) return;
    setAmountError('');
    setReview(pence);
  }
  function openShare() {
    setCopied(false);
    setShareError('');
    setSharing(true);
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setShareError('');
    } catch {
      setShareError('Select the link above to copy it.');
    }
  }
  async function share() {
    if (!navigator.share) return copyLink();
    try {
      await navigator.share({ title: page.title, text: page.intro, url: shareUrl });
    } catch (error) {
      if (error.name !== 'AbortError') setShareError('You can copy the link below instead.');
    }
  }
  function handleImageError(event) {
    const source = event.currentTarget.getAttribute('src');
    setUnavailableImages((previous) => new Set([...previous, source]));
  }

  return (
    <div className="ps-page">
      <PageMetadata title={page.title} description={page.intro} image={page.heroImage} />
      <header className="ps-intro ps-container">
        <div>
          <p className="ps-eyebrow">Jamatia Islamic Centre · Our masjid project</p>
          <h1>
            {/^Fund a Prayer Space\.?$/.test(page.title) ? (
              <>
                Fund a <em>Prayer Space.</em>
              </>
            ) : (
              page.title
            )}
          </h1>
          <p className="ps-intro-copy">{page.intro}</p>
        </div>
        <div className="ps-intro-actions">
          <a className="ps-button ps-button-gold" href="#explore-spaces">
            <Box size={20} /> Explore the hall
          </a>
        </div>
      </header>

      <nav className="ps-page-nav ps-container" aria-label="Prayer space page">
        <a href="#explore-spaces">Choose a space</a>
        <a href="#whole-space">Selected space</a>
        {publicCampaign && <a href="#appeal-progress">Appeal progress</a>}
        <a href="#space-design">Hall design</a>
        <a href="#appeal-questions">Questions</a>
      </nav>

      <section className="ps-hero ps-container" aria-label="Our prayer hall">
        <div className="ps-photo-stage">
          {unavailableImages.has(heroImage) ? (
            <div className="ps-image-unavailable" role="img" aria-label="Hall image unavailable">
              The hall image is temporarily unavailable.
            </div>
          ) : (
            <img
              src={heroImage}
              alt={currentFinish === 'current' ? page.currentAlt : page.heroAlt}
              width="1774"
              height="887"
              fetchPriority="high"
              onError={handleImageError}
            />
          )}
          <div className="ps-photo-topline">
            <span>
              {currentFinish === 'proposed'
                ? 'The proposed prayer hall'
                : heroImage === PRAYER_SPACE_ASSETS.current
                  ? 'Existing hall · illustration'
                  : 'The current hall'}
            </span>
            {showCurrent && (
              <div className="ps-photo-toggle" aria-label="Hall finish">
                {[
                  ['proposed', 'Proposed'],
                  ['current', 'Current hall'],
                ].map(([id, label]) => (
                  <button
                    type="button"
                    key={id}
                    aria-pressed={currentFinish === id}
                    onClick={() => setFinish(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {page.heroCaption && (
            <div className="ps-photo-caption">
              <span>{page.heroCaption}</span>
            </div>
          )}
        </div>
        <div className="ps-hero-footer">
          <p>
            <Heart size={18} /> Sadaqah jariyah · A space for everyone.
          </p>
          <p>Every contribution supports our shared masjid.</p>
        </div>
      </section>

      {publicCampaign && (
        <section
          className="ps-live-progress ps-container"
          id="appeal-progress"
          aria-label="Campaign progress"
        >
          <div>
            <p className="ps-eyebrow">Together, we’re making it happen</p>
            <h2>{publicCampaign.title}</h2>
            <p>
              {money(publicCampaign.raised_pence)}{' '}
              <span>raised of {money(publicCampaign.target_pence)}</span>
            </p>
            <Progress raised={publicCampaign.raised_pence} target={publicCampaign.target_pence} />
          </div>
          <div>
            {giving.unitTargetPence && (
              <p>
                <strong>{money(giving.unitTargetPence)}</strong> sponsors a prayer space.
              </p>
            )}
            {config.confirmedSpaceCount && layout.measured && (
              <p>
                <strong>{config.confirmedSpaceCount}</strong> prayer spaces in the appeal.
              </p>
            )}
            <p>
              Every gift brings the project closer. Give individually or join together with family
              and friends.
            </p>
            <Link className="ps-button ps-button-gold" to={giving.href}>
              {publicCampaign.status === 'closed' ? 'View campaign' : 'View appeal progress'}
            </Link>
          </div>
        </section>
      )}
      {config.campaignSlug && !publicCampaign && showFundraise && (
        <p className="ps-container ps-fetch-note" role="status">
          {loading
            ? 'Loading appeal progress…'
            : campaignError
              ? 'Appeal progress is temporarily unavailable.'
              : ''}
        </p>
      )}

      <section
        className="ps-explore ps-container"
        id="explore-spaces"
        ref={exploreRef}
        aria-labelledby="ps-explore-title"
      >
        <div className="ps-section-heading">
          <div>
            <p className="ps-eyebrow">A whole space for prayer</p>
            <h2 id="ps-explore-title">Find your connection to the hall.</h2>
          </div>
          <a href="#whole-space" className="ps-text-link">
            See what a space includes
          </a>
        </div>
        <p className="ps-explorer-intro">
          Turn the hall, tap a space and explore it from the carpet to the ceiling.
        </p>
        <div className="ps-explore-layout">
          <div className="ps-viewer-panel">
            <div className="ps-viewer-toolbar">
              <div className="ps-segmented" aria-label="Space view">
                {VIEWS.map(([id, label, Icon]) => (
                  <button
                    type="button"
                    key={id}
                    aria-pressed={view === id}
                    onClick={() => setView(id)}
                  >
                    <Icon size={17} />
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="ps-tool-button"
                aria-label="Show dimensions"
                aria-pressed={showDimensions}
                onClick={() => setShowDimensions((previous) => !previous)}
              >
                <Ruler size={18} />
                <span>Dimensions</span>
              </button>
            </div>
            <div className="ps-filterbar">
              <label>
                <span>Show</span>
                <select value={row} onChange={(event) => setRow(event.target.value)}>
                  <option value="all">All rows</option>
                  {rowNumbers.map((number) => (
                    <option key={number} value={String(number)}>
                      Row {String.fromCharCode(65 + number)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ps-search">
                <span className="ps-sr-only">Find a prayer space</span>
                <input
                  type="search"
                  placeholder="Find a space, e.g. A-001"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
            </div>
            {hasFunding && (
              <div className="ps-funding-filters" aria-label="Filter spaces by funding">
                {[
                  ['all', 'All spaces', layout.slots.length],
                  ['available', 'Available', fundingCounts.available || 0],
                  ['partial', 'Part funded', fundingCounts.partial || 0],
                  ['funded', 'Fully funded', fundingCounts.funded || 0],
                ].map(([value, label, count]) => (
                  <button
                    type="button"
                    key={value}
                    className={`ps-funding-filter ps-filter-${value}`}
                    aria-pressed={fundingFilter === value}
                    onClick={() => setFundingFilter(value)}
                  >
                    <span>{label}</span>
                    <b>{count}</b>
                  </button>
                ))}
              </div>
            )}
            {publicCampaign && fundingState.error && (
              <p className="ps-fetch-note" role="status">
                Space funding is temporarily unavailable.{' '}
                <button type="button" onClick={fundingState.refresh}>
                  Try again
                </button>
              </p>
            )}
            {view === 'list' ? (
              <div className="ps-space-list" aria-label="Prayer spaces">
                {filtered.map((space) => (
                  <button
                    type="button"
                    key={space.id}
                    aria-pressed={selected?.id === space.id}
                    onClick={() => choose(space.id)}
                  >
                    <span className={`ps-status-mark ps-${statusById[space.id]}`} />
                    <strong>{space.id}</strong>
                    <span>{PRAYER_FUNDING_LABELS[statusById[space.id]]}</span>
                    <small>
                      {publicCampaign && prayerSpaceFundingProgress(fundingState.byId[space.id])
                        ? `${money(fundingState.byId[space.id].raisedPence)} / ${money(fundingState.byId[space.id].targetPence)}`
                        : `${space.width.toFixed(2)} × ${space.depth.toFixed(2)} m`}
                    </small>
                  </button>
                ))}
              </div>
            ) : (
              <HallViewer
                layout={viewerLayout}
                selectedId={selected?.id}
                onSelect={choose}
                view={view}
                showDimensions={showDimensions}
                statusById={statusById}
              />
            )}
            {!filtered.length && (
              <p className="ps-no-results">
                No spaces match.{' '}
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setRow('all');
                    setFundingFilter('all');
                  }}
                >
                  Show all spaces
                </button>
              </p>
            )}
            <div className="ps-legend" aria-label="Map key">
              {hasFunding ? (
                ['available', 'partial', 'funded'].map((status) => (
                  <span key={status}>
                    <i className={`ps-status-mark ps-${status}`} />
                    {PRAYER_FUNDING_LABELS[status]}
                  </span>
                ))
              ) : (
                <span>
                  <i className="ps-status-mark ps-unallocated" />
                  Prayer space
                </span>
              )}
              <span>
                <i className="ps-status-mark ps-selected" />
                Selected space
              </span>
            </div>
            <div className="ps-layout-summary">
              <span>
                <strong>{layout.slots.length}</strong>{' '}
                {layout.measured ? 'prayer spaces' : 'spaces shown'}
              </span>
              <span>
                <strong>{layout.pillars.length}</strong> pillars
              </span>
              <span>{layout.measured ? 'Measured layout' : 'Proposed layout'}</span>
            </div>
          </div>

          <aside
            className="ps-selector"
            id="selected-prayer-space"
            ref={selectorRef}
            aria-label="Selected prayer space"
          >
            <div className="ps-selected-heading">
              <div>
                <p className="ps-eyebrow">Explore this space</p>
                <h3>{selected?.id || 'Prayer hall'}</h3>
              </div>
              <Box size={34} strokeWidth={1.2} />
            </div>
            <p className="ps-selected-intro">
              A place for prayer. A contribution to something shared.
            </p>
            {fundingProgress && (
              <div className={`ps-selected-funding ps-funding-${fundingProgress.status}`}>
                <span>{PRAYER_FUNDING_LABELS[fundingProgress.status]}</span>
                <p>
                  <strong>{money(fundingProgress.raisedPence)}</strong> of{' '}
                  {money(fundingProgress.targetPence)}
                </p>
                <div
                  className="ps-progress"
                  role="progressbar"
                  aria-label={`${selected.id} funding`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(fundingProgress.percent)}
                  aria-valuetext={`${money(fundingProgress.raisedPence)} received, ${money(fundingProgress.remainingPence)} remaining`}
                >
                  <span style={{ width: `${fundingProgress.percent}%` }} />
                </div>
                <small>
                  {fundingProgress.remainingPence
                    ? `${money(fundingProgress.remainingPence)} left to fund`
                    : 'Thank you. This space is fully funded.'}
                </small>
              </div>
            )}
            <a className="ps-selected-detail-link" href="#whole-space">
              View the full space, funding and sponsors
            </a>
            <dl className="ps-selected-dimensions">
              <div>
                <dt>Prayer space</dt>
                <dd>
                  {layout.spaceWidth.toFixed(2)} × {layout.spaceDepth.toFixed(2)} m
                </dd>
              </div>
              <div>
                <dt>Floor to ceiling</dt>
                <dd>{layout.height.toFixed(2)} m</dd>
              </div>
              {showDimensions && (
                <div>
                  <dt>Row spacing</dt>
                  <dd>{layout.rowPitch.toFixed(2)} m</dd>
                </div>
              )}
            </dl>
            {giving.canGive ? (
              <form
                id="prayer-contribution"
                tabIndex={-1}
                onSubmit={reviewContribution}
                aria-label={giving.campaign ? 'Contribute to the appeal' : 'Support JIC'}
              >
                <fieldset className={`ps-amounts ${wholeSpaceAmount ? '' : 'ps-amounts-three'}`}>
                  <legend>{giving.campaign ? 'Contribute to the appeal' : 'Support JIC'}</legend>
                  {[25, 50, 100].map((value) => (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={amount === String(value)}
                      onClick={() => {
                        setAmount(String(value));
                        setAmountError('');
                      }}
                    >
                      £{value}
                    </button>
                  ))}
                  {wholeSpaceAmount && (
                    <button
                      type="button"
                      aria-pressed={parsePrayerContributionPence(amount) === wholeSpaceAmount}
                      onClick={() => {
                        setAmount((wholeSpaceAmount / 100).toFixed(2));
                        setAmountError('');
                      }}
                    >
                      {fundingProgress?.raisedPence > 0 ? 'Remaining amount' : 'Full space'}
                      <br />
                      <small>{money(wholeSpaceAmount)}</small>
                    </button>
                  )}
                </fieldset>
                <label className="ps-custom-amount">
                  <span>Or choose your amount</span>
                  <div>
                    <b>£</b>
                    <input
                      inputMode="decimal"
                      type="text"
                      value={amount}
                      maxLength={10}
                      onChange={(event) => setAmount(event.target.value)}
                      aria-describedby="ps-amount-error"
                    />
                  </div>
                </label>
                <p className="ps-form-error" id="ps-amount-error" role="alert">
                  {amountError}
                </p>
                <button className="ps-button ps-button-gold ps-full" type="submit">
                  <Heart size={19} />
                  {giving.label}
                </button>
              </form>
            ) : giving.campaign ? (
              <Link className="ps-button ps-button-gold ps-full" to={giving.href}>
                View campaign
              </Link>
            ) : null}
            <p className="ps-giving-note">
              {giving.campaign
                ? 'Your gift counts towards the campaign as a whole. Every prayer place remains open to everyone.'
                : 'Donations support JIC’s charitable work. Every prayer place remains open to everyone.'}
            </p>
            <button
              className="ps-button ps-button-outline ps-full"
              type="button"
              onClick={openShare}
            >
              <Share2 size={18} />
              Share this space
            </button>
          </aside>
        </div>
      </section>

      <section
        className="ps-whole-space ps-container"
        id="whole-space"
        ref={detailRef}
        tabIndex={-1}
        aria-labelledby="ps-whole-title"
      >
        <div className="ps-whole-copy">
          <p className="ps-eyebrow">Your selected space · {selected?.id}</p>
          <h2 id="ps-whole-title">
            A whole space.
            <br />
            <em>A shared future.</em>
          </h2>
          <p>
            Your contribution helps create the whole setting for prayer: the floor beneath us, the
            carpet, the ceiling, lighting and shared services above.
          </p>
          <p className="ps-muted">
            {fundingProgress
              ? 'The glass fills from the floor towards the ceiling as confirmed contributions are allocated to this space.'
              : 'Explore the whole volume from the floor to the ceiling. Rotate it or separate the layers to see what your support helps create.'}
          </p>
          <div className="ps-whole-actions">
            {giving.canGive && (
              <a href="#prayer-contribution" className="ps-button ps-button-gold">
                <Heart size={18} aria-hidden="true" /> Choose a contribution
              </a>
            )}
            <a href="#explore-spaces" className="ps-text-link">
              Return to the hall
            </a>
          </div>
        </div>
        <SpaceDetail
          space={selected}
          layout={layout}
          funding={
            selectedFunding
              ? { ...selectedFunding, loading: fundingState.loading, error: fundingState.error }
              : { loading: fundingState.loading, error: fundingState.error }
          }
        />
      </section>

      <section
        className="ps-materials ps-container"
        id="space-design"
        aria-labelledby="ps-material-title"
      >
        <div className="ps-section-heading">
          <div>
            <p className="ps-eyebrow">The prayer hall</p>
            <h2 id="ps-material-title">{page.materialsTitle}</h2>
          </div>
        </div>
        {page.materialsIntro && <p className="ps-materials-intro">{page.materialsIntro}</p>}
        <div className="ps-material-layout">
          <figure
            className={`ps-finish-visual ps-finish-${material}${materialContent.image ? '' : ' ps-finish-detail'}`}
          >
            {unavailableImages.has(materialContent.image || page.heroImage) ? (
              <div
                className="ps-image-unavailable"
                role="img"
                aria-label="Finish image unavailable"
              >
                This image is temporarily unavailable.
              </div>
            ) : (
              <img
                key={`${material}-${materialContent.image || page.heroImage}`}
                src={materialContent.image || page.heroImage}
                alt={`${MATERIALS.find(([key]) => key === material)?.[1]} in the proposed prayer hall`}
                loading="lazy"
                width="900"
                height="720"
                onError={handleImageError}
              />
            )}
            <figcaption>{MATERIALS.find(([key]) => key === material)?.[1]}</figcaption>
          </figure>
          <div className="ps-material-content">
            <div className="ps-material-tabs" aria-label="Hall finishes">
              {MATERIALS.map(([key, label, Icon]) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={material === key}
                  onClick={() => setMaterial(key)}
                >
                  <Icon size={19} />
                  {label}
                </button>
              ))}
            </div>
            <h3>{materialContent.title}</h3>
            <p>{materialContent.body}</p>
            <div className="ps-swatches" aria-label="Hall materials">
              <div>
                <i className="ps-swatch-stone" />
                Warm grey stone
              </div>
              <div>
                <i className="ps-swatch-oak" />
                Smooth timber
              </div>
              <div>
                <i className="ps-swatch-carpet" />
                Ink-blue carpet
              </div>
              <div>
                <i className="ps-swatch-light" />
                Warm light
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="ps-together ps-container">
        <div>
          <p className="ps-eyebrow">Family. Friends. Community.</p>
          <h2>Build something together.</h2>
          <p>
            Invite your family and friends to be part of the masjid’s future. Share the appeal or
            bring everyone together with a fundraiser.
          </p>
        </div>
        <div>
          {showStartFundraiser && (
            <Link className="ps-button ps-button-gold" to="/fundraise/new">
              <Users size={20} />
              Start a fundraiser
            </Link>
          )}
          <button className="ps-button ps-button-outline" type="button" onClick={openShare}>
            <Share2 size={19} />
            Share the appeal
          </button>
          <Link className="ps-short-link" to="/space">
            jicmasjid.org/space
          </Link>
        </div>
      </section>
      <section className="ps-faq ps-container" id="appeal-questions" aria-labelledby="ps-faq-title">
        <div>
          <p className="ps-eyebrow">A few helpful answers</p>
          <h2 id="ps-faq-title">About the appeal.</h2>
        </div>
        <div>
          <details>
            <summary>Does sponsoring a space reserve it for me?</summary>
            <p>
              No. Every prayer place remains part of the shared masjid and open to everyone.
              Sponsorship is a contribution to JIC and its work.
            </p>
          </details>
          <details>
            <summary>What does a prayer space include?</summary>
            <p>
              The appeal brings together the carpet, floor, ceiling, lighting and shared services
              that make the hall a comfortable place to pray.
            </p>
          </details>
          <details>
            <summary>Is this the final layout?</summary>
            <p>
              {layout.measured
                ? 'The layout uses the measurements confirmed by JIC. The interior images show the proposed finishes.'
                : 'This shows the proposed arrangement. Final dimensions and capacity will be confirmed with the completed layout.'}{' '}
              Selecting a space helps you explore the hall; it does not reserve a physical place.
            </p>
          </details>
          <details>
            <summary>Can family and friends contribute together?</summary>
            <p>
              Yes. Share the appeal or start a fundraiser and invite others to contribute. You can
              share a link to the space you are exploring.
            </p>
          </details>
          <details>
            <summary>What do the fill level and sponsor names mean?</summary>
            <p>
              The fill shows received donations that JIC has matched to this space. A fundraiser
              assignment shows who is helping raise support; it is separate from money received.
              Sponsors can choose a public display name or remain anonymous. Every place is shared.
            </p>
          </details>
          <details>
            <summary>How do donations and progress work?</summary>
            <p>
              {giving.campaign?.status === 'closed'
                ? 'This campaign is closed. Its total shows donations received and confirmed by JIC. Thank you to everyone who contributed.'
                : giving.canGive && giving.campaign
                  ? 'Choose an amount and use the campaign’s bank reference when making your transfer. The campaign total updates after donations are received and confirmed.'
                  : giving.canGive
                    ? 'Choose an amount to see JIC’s bank transfer details. Donations support JIC’s general charitable work.'
                    : 'Contact JIC to find out how you can support the masjid.'}{' '}
              JIC matches confirmed contributions to spaces. Selecting a space does not take a
              payment.
            </p>
          </details>
        </div>
      </section>

      {showDock && selected && !review && !sharing && (
        <div className="ps-mobile-selection" aria-label="Selected prayer space shortcut">
          <div>
            <span>Prayer space</span>
            <strong>{selected.id}</strong>
          </div>
          <a href="#whole-space">View space</a>
        </div>
      )}
      {review !== null && giving.canGive && (
        <Suspense
          fallback={
            <p className="ps-payment-loading" role="status">
              Opening donation details…
            </p>
          }
        >
          <PrayerContribution
            amountPence={review}
            giving={giving}
            spaceId={selectedFunding ? selected?.id : null}
            onClose={() => setReview(null)}
          />
        </Suspense>
      )}
      {sharing && (
        <PrayerSpaceDialog
          title={selected ? `Share space ${selected.id}` : 'Share the appeal'}
          onClose={() => setSharing(false)}
        >
          <p>Invite family and friends to be part of JIC’s future.</p>
          <label className="ps-share-input">
            <span>{selected ? 'Link to this space' : 'Appeal link'}</span>
            <input
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(event) => event.target.select()}
            />
          </label>
          <button className="ps-button ps-button-gold ps-full" type="button" onClick={share}>
            <Share2 size={19} />
            Share with family and friends
          </button>
          <button className="ps-button ps-button-outline ps-full" type="button" onClick={copyLink}>
            {copied ? <CheckCircle2 size={19} /> : <Copy size={19} />}
            {copied ? 'Link copied' : 'Copy link'}
          </button>
          <p className="ps-form-error" role="status">
            {shareError}
          </p>
          <p className="ps-short-share">
            Short appeal link: <a href={shortUrl}>jicmasjid.org/space</a>
          </p>
        </PrayerSpaceDialog>
      )}
    </div>
  );
}
