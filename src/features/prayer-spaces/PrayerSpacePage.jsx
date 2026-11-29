import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Box,
  Check,
  CheckCircle2,
  Copy,
  Heart,
  Layers3,
  List,
  Maximize2,
  Ruler,
  Share2,
  Users,
  X,
} from 'lucide-react';
import { useContent } from '@/context/ContentContext';
import { isPageVisible } from '@/lib/pageVisibility';
import PageMetadata from '@/components/shell/PageMetadata';
import { PRAYER_SPACE_ASSETS, PRAYER_SPACE_CONFIG_KEY, readPrayerSpaceConfig } from './model';
import usePrayerSpaceCampaign from './usePrayerSpaceCampaign';
import { DEFAULT_LAYOUT_OPTIONS, createPrayerLayout } from './layout';
import { prayerSpaceShareParams, readSharedLayoutOptions } from './share';
import {
  DEMO_TARGET_PENCE,
  parseDonationPence,
  createDemoBalances,
  getDemoStatus,
  formatPrayerMoney as money,
} from './demo';
import HallViewer from './HallViewer';
import SpaceDetail from './SpaceDetail';
import './prayer-spaces.css';

const STATUS = { funded: 'Fully funded', partial: 'Part funded', available: 'Available' };
const DEMO_LEDGER_LIMIT = 100;
const DEMO_LIMIT_MESSAGE =
  'This preview has reached 100 example contributions. Undo or reset the examples to continue.';
const VIEWS = [
  ['3d', '3D hall', Box],
  ['plan', 'Floor plan', Layers3],
  ['list', 'Space list', List],
];
const DIMENSIONS = [
  ['width', 'Hall width', 10, 28, 0.1],
  ['depth', 'Hall depth', 8, 24, 0.1],
  ['height', 'Ceiling height', 2.4, 4.5, 0.05],
  ['spaceWidth', 'Space width', 0.65, 1, 0.05],
  ['spaceDepth', 'Space depth', 1.1, 1.6, 0.05],
  ['rowPitch', 'Row pitch', 1.1, 1.8, 0.05],
];

function Progress({ raised, target, label }) {
  const progress = target > 0 ? Math.min(100, Math.max(0, (raised / target) * 100)) : 0;
  return (
    <div
      className="ps-progress"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress)}
    >
      <span style={{ width: `${progress}%` }} />
    </div>
  );
}

function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const element = ref.current;
    element.showModal();
    return () => {
      if (element.open) element.close();
    };
  }, []);
  return (
    <dialog
      className="ps-dialog"
      ref={ref}
      onClose={(event) => {
        // StrictMode can reopen the dialog before a cleanup close event runs.
        if (!event.currentTarget.open) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      aria-labelledby="ps-dialog-title"
    >
      <div className="ps-dialog-heading">
        <h2 id="ps-dialog-title">{title}</h2>
        <button
          type="button"
          className="ps-icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={22} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export default function PrayerSpacePage() {
  const { getContent } = useContent();
  const raw = getContent(PRAYER_SPACE_CONFIG_KEY, '{}');
  const config = useMemo(() => readPrayerSpaceConfig(raw), [raw]);
  const { campaign, loading, error: campaignError } = usePrayerSpaceCampaign(config);
  const [searchParams] = useSearchParams();
  const incomingSearch = searchParams.toString();
  const loadedSearch = useRef(incomingSearch);
  const [options, setOptions] = useState(() => readSharedLayoutOptions(searchParams));
  const [draftOptions, setDraftOptions] = useState(options);
  const layout = useMemo(() => createPrayerLayout(options), [options]);
  const [selectedId, setSelectedId] = useState(() => searchParams.get('space') || '');
  const [view, setView] = useState('3d');
  const [finish, setFinish] = useState('proposed');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [showDimensions, setShowDimensions] = useState(false);
  const [contributions, setContributions] = useState([]);
  const [amount, setAmount] = useState('100');
  const [amountError, setAmountError] = useState('');
  const [notice, setNotice] = useState('');
  const [review, setReview] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [layoutError, setLayoutError] = useState('');
  const [material, setMaterial] = useState('pillars');
  const serial = useRef(0);
  const committedReview = useRef(null);
  const balances = useMemo(
    () => createDemoBalances(layout.slots, contributions),
    [layout.slots, contributions],
  );
  const statuses = useMemo(
    () =>
      Object.fromEntries(
        layout.slots.map((space) => [space.id, getDemoStatus(balances[space.id])]),
      ),
    [layout.slots, balances],
  );
  const selected =
    layout.slots.find((space) => space.id === selectedId) || layout.slots[24] || layout.slots[0];
  const selectedBalance = selected ? balances[selected.id] : 0;
  const remaining = Math.max(0, DEMO_TARGET_PENCE - selectedBalance);
  const filtered = layout.slots.filter(
    (space) =>
      (filter === 'all' || statuses[space.id] === filter) &&
      space.id.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const viewerLayout = useMemo(() => ({ ...layout, slots: filtered }), [layout, filtered]);
  const raised = Object.values(balances).reduce((total, value) => total + value, 0);
  const funded = Object.values(statuses).filter((status) => status === 'funded').length;
  const partial = Object.values(statuses).filter((status) => status === 'partial').length;
  const showDonate = isPageVisible(getContent, '/donate');
  const showFundraise = isPageVisible(getContent, '/fundraise');
  const showCampaign = Boolean(
    campaign && showFundraise && isPageVisible(getContent, `/fundraise/${campaign.slug}`),
  );
  const donationHref = showCampaign ? `/fundraise/${campaign.slug}` : '/donate';
  const shareUrl =
    typeof window === 'undefined' || !selected
      ? ''
      : `${window.location.origin}/fund-a-prayer-space?${prayerSpaceShareParams(options, selected.id)}#explore-spaces`;

  useEffect(() => {
    // Only a newly opened shared URL changes the local study. Selecting a space
    // or applying estimates never navigates or triggers the site's scroll reset.
    if (incomingSearch === loadedSearch.current) return;
    loadedSearch.current = incomingSearch;
    const params = new URLSearchParams(incomingSearch);
    const nextOptions = readSharedLayoutOptions(params);
    const nextLayout = createPrayerLayout(nextOptions);
    const id = params.get('space');
    setOptions(nextOptions);
    setDraftOptions(nextOptions);
    setSelectedId(nextLayout.slots.some((space) => space.id === id) ? id : '');
    setContributions([]);
    setQuery('');
    setFilter('all');
    setAmountError('');
    setLayoutError('');
    setReview(null);
    setSharing(false);
    setNotice('');
  }, [incomingSearch]);

  function choose(id) {
    setSelectedId(id);
    setAmountError('');
    setNotice('');
  }
  function openContributionReview(pence) {
    if (!selected) return;
    if (contributions.length >= DEMO_LEDGER_LIMIT) return setAmountError(DEMO_LIMIT_MESSAGE);
    if (!Number.isSafeInteger(pence) || pence < 1 || pence > remaining)
      return setAmountError(
        `This example space needs ${money(remaining)}. Choose that amount or less.`,
      );
    setAmountError('');
    setReview({ spaceId: selected.id, pence });
  }
  function reviewContribution(event) {
    event.preventDefault();
    const pence = parseDonationPence(amount);
    if (!pence) return setAmountError('Enter an amount from £1, with up to two decimal places.');
    openContributionReview(pence);
  }
  function addExample() {
    if (
      !review ||
      committedReview.current === review ||
      !layout.slots.some((space) => space.id === review.spaceId)
    )
      return;
    if (contributions.length >= DEMO_LEDGER_LIMIT) {
      setAmountError(DEMO_LIMIT_MESSAGE);
      setReview(null);
      return;
    }
    if (review.pence > DEMO_TARGET_PENCE - balances[review.spaceId]) return setReview(null);
    committedReview.current = review;
    serial.current += 1;
    setContributions((previous) => [
      ...previous,
      { id: `preview-${serial.current}`, spaceId: review.spaceId, pence: review.pence },
    ]);
    setNotice(
      `${money(review.pence)} added to ${review.spaceId} in this preview. No payment was taken.`,
    );
    setReview(null);
  }
  function applyLayout(event) {
    event.preventDefault();
    const next = { ...options };
    for (const [key, label, min, max] of DIMENSIONS) {
      const value = Number(draftOptions[key]);
      if (!Number.isFinite(value) || value < min || value > max)
        return setLayoutError(`${label} must be between ${min} and ${max} metres.`);
      next[key] = value;
    }
    if (next.rowPitch < next.spaceDepth)
      return setLayoutError('Row pitch must be at least the space depth so rows do not overlap.');
    setOptions(next);
    setContributions([]);
    setSelectedId('');
    setQuery('');
    setFilter('all');
    setLayoutError('');
    setNotice('The layout study has updated. Example contributions have been reset.');
  }
  function resetLayout() {
    setDraftOptions(DEFAULT_LAYOUT_OPTIONS);
    setOptions(DEFAULT_LAYOUT_OPTIONS);
    setContributions([]);
    setSelectedId('');
    setQuery('');
    setFilter('all');
    setLayoutError('');
    setAmountError('');
    setReview(null);
    setNotice('The default layout and example funding have been restored.');
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const materials = {
    pillars: {
      title: 'Pillars with purpose.',
      copy: 'The existing steel positions remain the starting point. Smooth warm-grey stone, fine bronze reveals and matching geometric wall lights give each pillar a calm, consistent finish.',
      icon: Box,
    },
    ceiling: {
      title: 'A calmer ceiling.',
      copy: 'A low, clean ceiling with slim eight-point light outlines, paired linear borders and coordinated service routes. The visual keeps the hall’s low proportions; the final build-up needs a measured services design.',
      icon: Layers3,
    },
    carpet: {
      title: 'Room to stand. Room to pray.',
      copy: 'An ink-blue carpet with a quiet geometric pattern and fine sand-coloured row borders. The selector uses separate width, depth and row-pitch estimates, with circulation and column clearances kept out of the prayer modules.',
      icon: Ruler,
    },
    front: {
      title: 'A considered qibla wall.',
      copy: 'A shallow illuminated stone arch with a smooth timber reveal gives the front a clear focus. Its warm light matches the geometric ceiling and pillar fittings. Existing windows, glazed entrances and front displays remain the visual reference.',
      icon: Heart,
    },
  };

  return (
    <div className="ps-page">
      <PageMetadata />
      <header className="ps-intro ps-container">
        <div>
          <p className="ps-eyebrow">Jamatia Islamic Centre · Our masjid project</p>
          <h1>
            Fund a <em>Prayer Space.</em>
          </h1>
          <p className="ps-intro-copy">
            A place to stand together. A contribution that reaches beyond today.
          </p>
        </div>
        <a className="ps-button ps-button-gold" href="#explore-spaces">
          <Box size={20} /> Explore the hall
        </a>
      </header>

      <section className="ps-hero ps-container" aria-label="Prayer hall design visual">
        <div className="ps-photo-stage">
          <img
            src={PRAYER_SPACE_ASSETS[finish]}
            alt={
              finish === 'proposed'
                ? 'Proposed JIC prayer hall: smooth stone pillars, geometric ceiling lights, blue geometric carpet, left windows and right glazed entrances'
                : 'Wider reconstruction of the existing unfinished hall, showing red steel pillars, left windows and right glazed entrances'
            }
            width="1774"
            height="887"
            fetchPriority="high"
          />
          <div className="ps-photo-topline">
            <span>
              {finish === 'proposed'
                ? 'The proposed interior'
                : 'The current hall · wider reconstruction'}
            </span>
            <div className="ps-photo-toggle" aria-label="Hall finish">
              {[
                ['proposed', 'Proposed'],
                ['current', 'Current hall'],
              ].map(([id, label]) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={finish === id}
                  onClick={() => setFinish(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="ps-photo-caption">
            <span>Smooth stone. Geometric light. A calm, contemporary Islamic interior.</span>
            <small>Design visualisation based on the hall photographs</small>
          </div>
        </div>
        <div className="ps-hero-footer">
          <p>
            <Heart size={18} /> Sadaqah jariyah · A space for everyone.
          </p>
          <p>Sponsorship supports the shared masjid. It does not reserve a prayer place.</p>
        </div>
      </section>

      {campaign ? (
        <section className="ps-live-progress ps-container" aria-label="Confirmed campaign progress">
          <div>
            <p className="ps-eyebrow">Confirmed campaign progress</p>
            <h2>{campaign.title}</h2>
            <p>
              {money(campaign.raised_pence)} <span>of {money(campaign.target_pence)}</span>
            </p>
            <Progress
              raised={campaign.raised_pence}
              target={campaign.target_pence}
              label="Confirmed campaign progress"
            />
          </div>
          <div>
            <p>Confirmed donations are recorded through JIC’s existing fundraising system.</p>
            {config.unitTargetPence && (
              <p>
                Approved sponsorship amount: <strong>{money(config.unitTargetPence)}</strong>
              </p>
            )}
            {config.confirmedSpaceCount && (
              <p>
                Confirmed campaign space count: <strong>{config.confirmedSpaceCount}</strong>
              </p>
            )}
            {showCampaign && (
              <Link className="ps-button ps-button-gold" to={donationHref}>
                {campaign.status === 'closed' ? 'View campaign' : 'Support this campaign'}
              </Link>
            )}
          </div>
        </section>
      ) : (
        config.campaignSlug && (
          <p className="ps-container ps-fetch-note" role="status">
            {loading
              ? 'Loading confirmed campaign progress…'
              : campaignError || 'Campaign progress is currently unavailable.'}
          </p>
        )
      )}

      <section
        className="ps-explore ps-container"
        id="explore-spaces"
        aria-labelledby="ps-explore-title"
      >
        <div className="ps-section-heading">
          <div>
            <p className="ps-eyebrow">Explore a space from floor to ceiling</p>
            <h2 id="ps-explore-title">See your contribution take shape.</h2>
          </div>
          <a href="#space-design" className="ps-text-link">
            Explore the finishes
          </a>
        </div>
        <div className="ps-study-note">
          <Ruler size={20} />
          <p>
            <strong>Interactive layout study.</strong> Positions and dimensions are estimates based
            on the photos. The model excludes columns and access routes; a measured plan is needed
            to confirm the final arrangement and capacity.
          </p>
        </div>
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
                aria-pressed={showDimensions}
                onClick={() => setShowDimensions((previous) => !previous)}
              >
                <Ruler size={18} /> Dimensions
              </button>
            </div>
            <div className="ps-filterbar">
              <label>
                <span>Show</span>
                <select value={filter} onChange={(event) => setFilter(event.target.value)}>
                  <option value="all">All example spaces</option>
                  <option value="available">Available</option>
                  <option value="partial">Part funded</option>
                  <option value="funded">Fully funded</option>
                </select>
              </label>
              <label className="ps-search">
                <span className="ps-sr-only">Find a space by its ID</span>
                <input
                  type="search"
                  placeholder="Find a space, e.g. A-001"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
            </div>
            {view === 'list' ? (
              <div className="ps-space-list" aria-label="Example prayer spaces">
                {filtered.map((space) => (
                  <button
                    type="button"
                    key={space.id}
                    aria-pressed={selected?.id === space.id}
                    onClick={() => choose(space.id)}
                  >
                    <span className={`ps-status-mark ps-${statuses[space.id]}`}>
                      {statuses[space.id] === 'funded' ? <Check size={14} /> : null}
                    </span>
                    <strong>{space.id}</strong>
                    <span>{STATUS[statuses[space.id]]}</span>
                    <small>
                      {money(balances[space.id])} / {money(DEMO_TARGET_PENCE)}
                    </small>
                  </button>
                ))}
              </div>
            ) : (
              <HallViewer
                layout={viewerLayout}
                selectedId={selected?.id}
                onSelect={choose}
                statusById={statuses}
                view={view}
                showDimensions={showDimensions}
              />
            )}
            {!filtered.length && (
              <p className="ps-no-results">
                No spaces match this search.{' '}
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setFilter('all');
                  }}
                >
                  Show all spaces
                </button>
              </p>
            )}
            <div className="ps-legend" aria-label="Example funding status">
              {Object.entries(STATUS).map(([key, label]) => (
                <span key={key}>
                  <i className={`ps-status-mark ps-${key}`}>
                    {key === 'funded' ? <Check size={12} /> : null}
                  </i>
                  {label}
                </span>
              ))}
              <span className="ps-legend-note">Example funding colours</span>
            </div>
            <div className="ps-layout-summary">
              <span>
                <strong>{layout.slots.length}</strong> modelled positions
              </span>
              <span>
                <strong>{layout.pillars.length}</strong> modelled pillars
              </span>
              <span>
                <strong>
                  {layout.spaceWidth.toFixed(2)} × {layout.spaceDepth.toFixed(2)} m
                </strong>{' '}
                per module
              </span>
            </div>
            <details className="ps-layout-settings">
              <summary>
                <Ruler size={17} /> Adjust the layout estimates
              </summary>
              <form onSubmit={applyLayout}>
                <p>
                  These are editable study values, not surveyed dimensions or accessibility
                  approval. Changing them updates every model and resets example contributions.
                  Window, door and pillar positions remain approximate.
                </p>
                <div className="ps-dimension-inputs">
                  {DIMENSIONS.map(([key, label, min, max, step]) => (
                    <label key={key}>
                      <span>
                        {label} <small>(m)</small>
                      </span>
                      <input
                        type="number"
                        min={min}
                        max={max}
                        step={step}
                        required
                        value={draftOptions[key]}
                        onChange={(event) =>
                          setDraftOptions((previous) => ({
                            ...previous,
                            [key]: event.target.value,
                          }))
                        }
                      />
                    </label>
                  ))}
                </div>
                <p className="ps-form-error" role="alert">
                  {layoutError}
                </p>
                <button type="submit" className="ps-button ps-button-navy">
                  Apply estimates
                </button>
                <button className="ps-plain-button" type="button" onClick={resetLayout}>
                  Reset layout
                </button>
              </form>
            </details>
          </div>

          <aside
            className="ps-selector"
            id="selected-prayer-space"
            aria-label="Selected prayer space"
          >
            <div className="ps-preview-label">Try the sponsorship experience</div>
            <div className="ps-selected-heading">
              <div>
                <p className="ps-eyebrow">Selected example space</p>
                <h3>{selected?.id || 'Choose a space'}</h3>
              </div>
              <Box size={34} strokeWidth={1.2} />
            </div>
            <p className={`ps-selected-status ps-status-${statuses[selected?.id]}`}>
              {selected && STATUS[statuses[selected.id]]}
            </p>
            <p className="ps-selected-progress">
              <strong>{money(selectedBalance)}</strong> of {money(DEMO_TARGET_PENCE)}
            </p>
            <Progress
              raised={selectedBalance}
              target={DEMO_TARGET_PENCE}
              label="Selected space example funding progress"
            />
            <p className="ps-remaining">
              {remaining
                ? `${money(remaining)} left to complete this example`
                : 'This example space is fully funded.'}
            </p>
            <dl className="ps-selected-dimensions">
              <div>
                <dt>Prayer footprint</dt>
                <dd>
                  {layout.spaceWidth.toFixed(2)} × {layout.spaceDepth.toFixed(2)} m
                </dd>
              </div>
              <div>
                <dt>Floor to ceiling</dt>
                <dd>{layout.height.toFixed(2)} m</dd>
              </div>
              <div>
                <dt>Row pitch</dt>
                <dd>{layout.rowPitch.toFixed(2)} m</dd>
              </div>
            </dl>
            {remaining > 0 ? (
              <form onSubmit={reviewContribution}>
                <fieldset className="ps-amounts">
                  <legend>Choose an example contribution</legend>
                  {[25, 50, 100].map((value) => (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={amount === String(value)}
                      disabled={value * 100 > remaining}
                      onClick={() => {
                        setAmount(String(value));
                        setAmountError('');
                      }}
                    >
                      £{value}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setAmount((remaining / 100).toFixed(2));
                      openContributionReview(remaining);
                    }}
                  >
                    {remaining === DEMO_TARGET_PENCE ? 'Full space' : 'Complete it'}
                  </button>
                </fieldset>
                <label className="ps-custom-amount">
                  <span>Amount in pounds</span>
                  <div>
                    <b>£</b>
                    <input
                      inputMode="decimal"
                      type="text"
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      aria-describedby="ps-amount-error"
                    />
                  </div>
                </label>
                <p className="ps-form-error" id="ps-amount-error" role="alert">
                  {amountError}
                </p>
                <button className="ps-button ps-button-gold ps-full" type="submit">
                  <Heart size={19} /> Preview contribution
                </button>
              </form>
            ) : (
              <button
                className="ps-button ps-button-gold ps-full"
                type="button"
                onClick={() => {
                  const next = layout.slots.find((space) => statuses[space.id] !== 'funded');
                  if (next) {
                    choose(next.id);
                    setFilter('all');
                    setQuery('');
                  }
                }}
              >
                Choose another space
              </button>
            )}
            <p className="ps-demo-copy">
              Illustrative £1,000 target and example balances. This preview takes no payments and
              does not allocate a real prayer space.
            </p>
            <button
              className="ps-button ps-button-outline ps-full"
              type="button"
              onClick={() => {
                setSharing(true);
                setCopied(false);
              }}
            >
              <Share2 size={18} /> Share this space
            </button>
            {(showCampaign || showDonate) && (
              <Link className="ps-real-donate" to={donationHref}>
                <Heart size={17} />
                {showCampaign
                  ? campaign.status === 'closed'
                    ? 'View the campaign'
                    : 'Donate to the campaign'
                  : 'Donate to JIC'}
              </Link>
            )}
            <p className="ps-giving-note">
              {showCampaign
                ? 'The campaign page shows its purpose and payment details. Individual space allocations are not yet connected.'
                : 'Donations through JIC’s giving page support its general charitable work.'}
            </p>
          </aside>
        </div>
        <div className="ps-example-summary">
          <div>
            <p className="ps-eyebrow">Illustrative campaign · explore how it works</p>
            <strong>
              {money(raised)} <span>of {money(layout.slots.length * DEMO_TARGET_PENCE)}</span>
            </strong>
          </div>
          <div className="ps-example-counts">
            <span>
              <b>{funded}</b> funded
            </span>
            <span>
              <b>{partial}</b> part funded
            </span>
            <span>
              <b>{layout.slots.length - funded - partial}</b> available
            </span>
          </div>
          <div className="ps-example-actions">
            <button
              type="button"
              disabled={!contributions.length}
              onClick={() => {
                setContributions((previous) => previous.slice(0, -1));
                setNotice('Last example contribution undone.');
              }}
            >
              Undo example
            </button>
            <button
              type="button"
              disabled={!contributions.length}
              onClick={() => {
                setContributions([]);
                setNotice('Example funding reset.');
              }}
            >
              Reset examples
            </button>
          </div>
        </div>
        <p className="ps-feedback" role="status" aria-live="polite">
          {notice}
        </p>
      </section>

      <section
        className="ps-whole-space ps-container"
        id="whole-space"
        aria-labelledby="ps-whole-title"
      >
        <div className="ps-whole-copy">
          <p className="ps-eyebrow">More than a piece of carpet</p>
          <h2 id="ps-whole-title">
            One space.
            <br />
            <em>Every layer considered.</em>
          </h2>
          <p>
            Turn the model and separate its layers to see how a prayer space fits into the shared
            hall: flooring, carpet, ceiling, light and the services above.
          </p>
          <p className="ps-muted">
            The model is an explanation of the proposed fit-out. A contribution supports the project
            as a whole; it does not purchase or reserve a physical box.
          </p>
          <a href="#explore-spaces" className="ps-text-link">
            Return to your space
          </a>
        </div>
        <SpaceDetail space={selected} layout={layout} />
      </section>

      <section
        className="ps-materials ps-container"
        id="space-design"
        aria-labelledby="ps-material-title"
      >
        <div className="ps-section-heading">
          <div>
            <p className="ps-eyebrow">One design language, throughout JIC</p>
            <h2 id="ps-material-title">Familiar materials. A new feeling.</h2>
          </div>
        </div>
        <div className="ps-material-layout">
          <figure>
            <img
              src={PRAYER_SPACE_ASSETS.wudu}
              alt="JIC wudu area with grey stone tiles, ribbed timber panels and paired ceiling light strips"
              loading="lazy"
              width="900"
              height="1133"
            />
            <figcaption>Our wudu area · the material reference</figcaption>
          </figure>
          <div className="ps-material-content">
            <div className="ps-material-tabs" aria-label="Design details">
              {Object.entries(materials).map(([key, value]) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={material === key}
                  onClick={() => setMaterial(key)}
                >
                  <value.icon size={19} />
                  {key === 'front' ? 'Qibla wall' : key[0].toUpperCase() + key.slice(1)}
                </button>
              ))}
            </div>
            <h3>{materials[material].title}</h3>
            <p>{materials[material].copy}</p>
            <div className="ps-swatches" aria-label="Proposed material palette">
              <div>
                <i className="ps-swatch-stone" />
                Warm grey stone
              </div>
              <div>
                <i className="ps-swatch-oak" />
                Smooth oak details
              </div>
              <div>
                <i className="ps-swatch-carpet" />
                Ink-blue carpet
              </div>
              <div>
                <i className="ps-swatch-light" />
                Soft warm light
              </div>
            </div>
            <p className="ps-muted">
              The wudu area guides the grey-stone palette and warm light. The hall uses smooth
              finishes with a consistent geometric lighting motif. The image and layout remain
              design studies pending a measured plan.
            </p>
          </div>
        </div>
      </section>

      <section className="ps-together ps-container">
        <div>
          <p className="ps-eyebrow">Family. Friends. Community.</p>
          <h2>Build something together.</h2>
          <p>
            Bring your family or friends into the appeal with a fundraiser, or share the space you
            have been exploring.
          </p>
        </div>
        <div>
          {showFundraise && (
            <Link className="ps-button ps-button-gold" to="/fundraise/new">
              <Users size={20} /> Start a fundraiser
            </Link>
          )}
          <button
            className="ps-button ps-button-outline"
            type="button"
            onClick={() => {
              setSharing(true);
              setCopied(false);
            }}
          >
            <Share2 size={19} /> Share your space
          </button>
          <p>Fundraisers use JIC’s existing account and review process.</p>
        </div>
      </section>

      <section className="ps-faq ps-container" aria-labelledby="ps-faq-title">
        <div>
          <p className="ps-eyebrow">A few helpful answers</p>
          <h2 id="ps-faq-title">About the prayer spaces.</h2>
        </div>
        <div>
          <details>
            <summary>Does sponsoring a space reserve it for me?</summary>
            <p>
              No. Every prayer place remains part of the shared masjid. Sponsorship is a way of
              supporting the project, and everyone is welcome to use the hall.
            </p>
          </details>
          <details>
            <summary>Are these exact measurements and actual funded spaces?</summary>
            <p>
              The model uses editable estimates. It keeps prayer modules out of its modelled columns
              and access routes, but the hall, windows, entrances and structural positions still
              need a measured survey. Its coloured spaces and £1,000 targets are illustrative. Any
              confirmed campaign total is shown separately above.
            </p>
          </details>
          <details>
            <summary>What does a full prayer space include?</summary>
            <p>
              The visual explains a contribution towards the overall fit-out, including the prayer
              carpet, floor build-up, shared ceiling, lighting and services. The approved scope and
              budget will determine the final sponsorship amount.
            </p>
          </details>
          <details>
            <summary>Can family and friends contribute together?</summary>
            <p>
              Yes. You can start a fundraiser through JIC’s existing fundraising service. Campaigns
              go through its review process. Sharing a space link lets people explore the same
              example; it does not create a payment reservation or an approved fundraiser.
            </p>
          </details>
          <details>
            <summary>How do I make a real donation?</summary>
            <p>
              {campaign
                ? 'Use the campaign link to read its purpose and payment instructions.'
                : 'Use Donate to JIC to follow the existing donation instructions. Those donations support JIC’s general charitable work.'}{' '}
              The interactive preview never takes payment. Confirmed donations are recorded through
              the existing finance process.
            </p>
          </details>
        </div>
      </section>

      <div className="ps-mobile-selection" aria-label="Your selected example space">
        <div>
          <span>Selected example</span>
          <strong>
            {selected?.id}{' '}
            <small>
              {money(selectedBalance)} / {money(DEMO_TARGET_PENCE)}
            </small>
          </strong>
        </div>
        <a href="#selected-prayer-space">View space</a>
      </div>

      {review && (
        <Dialog title="Preview your contribution" onClose={() => setReview(null)}>
          <span className="ps-dialog-tag">Example only · no payment</span>
          <p className="ps-dialog-amount">{money(review.pence)}</p>
          <p>
            towards example prayer space <strong>{review.spaceId}</strong>
          </p>
          <p>
            This changes the colour and progress in this page’s preview. It does not charge you or
            record a donation with JIC.
          </p>
          <button type="button" className="ps-button ps-button-gold ps-full" onClick={addExample}>
            Add example contribution
          </button>
          <button type="button" className="ps-plain-button ps-full" onClick={() => setReview(null)}>
            Back to the space
          </button>
        </Dialog>
      )}
      {sharing && (
        <Dialog title={`Share space ${selected?.id}`} onClose={() => setSharing(false)}>
          <p>Invite family and friends to explore the same space in the proposed hall.</p>
          <label className="ps-share-input">
            <span>Link to this example space</span>
            <input
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(event) => event.target.select()}
            />
          </label>
          <button className="ps-button ps-button-gold ps-full" type="button" onClick={copyLink}>
            {copied ? <CheckCircle2 size={19} /> : <Copy size={19} />}
            {copied ? 'Link copied' : 'Copy space link'}
          </button>
          <p className="ps-muted">
            A shared design link carries the example space ID and these layout estimates. It does
            not share a payment, donor details or the temporary example contributions.
          </p>
          {showFundraise && (
            <Link
              className="ps-button ps-button-outline ps-full"
              to="/fundraise/new"
              onClick={() => setSharing(false)}
            >
              <Users size={18} /> Create a JIC fundraiser
            </Link>
          )}
        </Dialog>
      )}
    </div>
  );
}
