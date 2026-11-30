import React, { useState } from 'react';
import { Check, Layers, RotateCcw, RotateCw, ShieldCheck, Users } from 'lucide-react';
import FundingGlass from './FundingGlass';
import { fundingContributionPreview, fundingVisualState } from './funding-visual';
import { formatPrayerMoney } from './giving';
import './hall-viewer.css';
import './space-detail.css';

export default function SpaceDetail({
  space,
  layout,
  funding = null,
  contributionPence,
  compact = false,
  children,
}) {
  const [angle, setAngle] = useState(-30);
  const [exploded, setExploded] = useState(false);
  const [services, setServices] = useState(true);
  const [showNames, setShowNames] = useState(false);
  const width = space?.width || layout.spaceWidth;
  const depth = space?.depth || layout.spaceDepth;
  const height = layout.height;
  const state = fundingVisualState(funding);
  const preview = fundingContributionPreview(funding, contributionPence);
  const showPreview = contributionPence !== undefined;
  const hasPreviewFill = preview.canProject && preview.appliedPence > 0;
  const displayedProgress = hasPreviewFill ? preview.progress : state.progress;
  const fundingDescription = state.known
    ? `${formatPrayerMoney(state.raisedPence)} received toward ${formatPrayerMoney(state.targetPence)}. ${formatPrayerMoney(state.remainingPence)} remaining.${hasPreviewFill ? ` With your ${formatPrayerMoney(preview.amountPence)}, this would reach ${formatPrayerMoney(preview.projectedPence)} and leave ${formatPrayerMoney(preview.remainingPence)} remaining. This contribution has not been received.` : ''}`
    : '';
  const visibleNames = showNames ? state.sponsors : state.sponsors.slice(0, 3);
  return (
    <div
      className={`jic-space-detail jic-space-detail--${state.status}${compact ? ' jic-space-detail--compact' : ''}`}
    >
      <div className="jic-space-detail-heading">
        <div>
          <span className="jic-space-eyebrow">YOUR SELECTED PRAYER SPACE</span>
          <h3>{compact ? 'Your prayer space' : 'A whole space for prayer'}</h3>
        </div>
        <span className="jic-space-detail-id">{space?.id || 'Prayer space'}</span>
      </div>
      <div className="jic-space-detail-main">
        <div className="jic-space-detail-model">
          <FundingGlass
            spaceId={space?.id}
            width={width}
            depth={depth}
            height={height}
            progress={state.progress}
            previewProgress={hasPreviewFill ? preview.progress : null}
            angle={angle}
            exploded={exploded}
            services={services}
          />
          <span className="jic-space-volume-caption">
            {width.toFixed(2)} × {depth.toFixed(2)} m · {height.toFixed(2)} m high
          </span>
        </div>
        <div className="jic-space-funding" aria-live="polite" aria-atomic="true">
          <span className={`jic-space-funding-status jic-space-funding-status--${state.status}`}>
            {state.status === 'funded' && <Check size={16} aria-hidden="true" />}
            {state.label}
          </span>
          {state.known ? (
            <>
              <p className="jic-space-funding-amount">{formatPrayerMoney(state.raisedPence)}</p>
              <p className="jic-space-funding-target">
                of {formatPrayerMoney(state.targetPence)} received
              </p>
              <div
                className="jic-space-funding-meter"
                role="progressbar"
                aria-label={`Funding for ${space?.id || 'this prayer space'}`}
                aria-valuenow={Math.round(displayedProgress * 10000) / 100}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuetext={fundingDescription}
                data-confirmed-progress={state.progress}
                data-preview-progress={hasPreviewFill ? preview.progress : undefined}
              >
                <span
                  className="jic-space-meter-received"
                  style={{ width: `${state.progress * 100}%` }}
                />
                {hasPreviewFill && (
                  <span
                    className="jic-space-meter-preview"
                    style={{
                      left: `${state.progress * 100}%`,
                      width: `${(preview.progress - state.progress) * 100}%`,
                    }}
                  />
                )}
              </div>
              <div className="jic-space-funding-balance">
                <strong>{state.percent}% funded</strong>
                <span>
                  {state.remainingPence > 0
                    ? `${formatPrayerMoney(state.remainingPence)} to go`
                    : 'Target reached'}
                </span>
              </div>
              {!showPreview && (
                <p className="jic-space-funding-explanation">
                  {compact
                    ? 'The glass shows confirmed support for this whole space.'
                    : state.status === 'funded'
                      ? 'This whole space has reached its sponsorship target. JazakAllahu khayran to everyone who contributed.'
                      : state.status === 'partial'
                        ? 'Every contribution fills more of this space, from the carpet towards the ceiling.'
                        : 'Your contribution can begin filling this space and help bring the prayer hall to life.'}
                </p>
              )}
            </>
          ) : !showPreview ? (
            <p className="jic-space-funding-explanation">
              {funding?.loading
                ? 'The latest sponsorship details will appear here shortly.'
                : funding?.error
                  ? 'Please try again shortly to see the latest sponsorship details.'
                  : compact
                    ? 'Sponsorship progress will appear when the appeal is ready.'
                    : 'Explore the full space. Sponsorship progress will appear here once the appeal is ready.'}
            </p>
          ) : null}
          {showPreview && (
            <div
              className="jic-space-contribution-preview"
              aria-label="Your contribution preview"
              data-preview-known={preview.canProject}
              data-preview-pence={preview.amountPence ?? undefined}
            >
              <div className="jic-space-preview-heading">
                <span>Your contribution</span>
                <span className="jic-space-preview-badge">Preview</span>
              </div>
              <strong className="jic-space-preview-amount">
                {preview.amountPence !== null
                  ? formatPrayerMoney(preview.amountPence)
                  : 'Choose an amount'}
              </strong>
              {hasPreviewFill ? (
                <p className="jic-space-preview-outcome">
                  <strong>{preview.percent}% with your gift</strong>
                  <span>
                    {preview.remainingPence > 0
                      ? `${formatPrayerMoney(preview.remainingPence)} would remain`
                      : 'This would reach the space’s target'}
                  </span>
                </p>
              ) : (
                <p className="jic-space-preview-outcome">
                  {preview.amountPence === null
                    ? 'Enter a valid amount to see its impact.'
                    : state.status === 'funded'
                      ? 'This space is fully funded. Your gift can support the wider appeal.'
                      : 'Progress will show when this space’s target and balance are available.'}
                </p>
              )}
              {hasPreviewFill && (
                <div className="jic-space-funding-key" aria-label="Funding colours">
                  <span>
                    <i className="jic-space-key-received" />
                    Received
                  </span>
                  <span>
                    <i className="jic-space-key-preview" />
                    Your gift
                  </span>
                </div>
              )}
              {hasPreviewFill && preview.excessPence > 0 && (
                <p className="jic-space-preview-excess">
                  {formatPrayerMoney(preview.excessPence)} above this space’s target. Your full gift
                  supports the appeal.
                </p>
              )}
              <span className="jic-space-preview-note">No payment has been made.</span>
            </div>
          )}
          {(state.sponsors.length > 0 || state.assignment) && (
            <div className="jic-space-supporters">
              {state.assignment && (
                <div className="jic-space-assignment">
                  <Users size={17} aria-hidden="true" />
                  <div>
                    <span>Fundraising led by</span>
                    <strong>{state.assignment}</strong>
                  </div>
                </div>
              )}
              {state.sponsors.length > 0 && (
                <>
                  <h4>Supported by</h4>
                  <ul aria-label="Public sponsor names">
                    {visibleNames.map((name) => (
                      <li key={name}>{name}</li>
                    ))}
                  </ul>
                  {state.sponsors.length > 3 && (
                    <button
                      type="button"
                      className="jic-space-supporters-more"
                      aria-expanded={showNames}
                      onClick={() => setShowNames((value) => !value)}
                    >
                      {showNames ? 'Show fewer names' : 'Show all names'}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
          {state.known && (
            <p className="jic-space-confirmed-note">
              <ShieldCheck size={15} aria-hidden="true" /> Received amounts are confirmed
            </p>
          )}
        </div>
      </div>
      <div className="jic-space-detail-controls">
        <button
          type="button"
          onClick={() => setAngle((value) => value - 30)}
          aria-label="Rotate individual prayer space left"
        >
          <RotateCcw size={16} />
        </button>
        <button
          type="button"
          onClick={() => setAngle((value) => value + 30)}
          aria-label="Rotate individual prayer space right"
        >
          <RotateCw size={16} />
          <span>Rotate space</span>
        </button>
        <button
          type="button"
          aria-pressed={exploded}
          onClick={() => setExploded((value) => !value)}
        >
          <Layers size={16} />
          {exploded ? 'Bring layers together' : 'Separate layers'}
        </button>
        <label>
          <input
            type="checkbox"
            checked={services}
            onChange={(event) => setServices(event.target.checked)}
          />
          Show services
        </label>
      </div>
      {children}
      <details className="jic-space-contents" open={compact ? undefined : true}>
        <summary>What this space includes</summary>
        <div className="jic-space-includes" aria-label="What this full prayer space includes">
          <div>
            <strong>Floor & structure</strong>
            <span>The shared foundation beneath us</span>
          </div>
          <div>
            <strong>Prayer carpet</strong>
            <span>A comfortable, clearly arranged place to pray</span>
          </div>
          <div>
            <strong>Ceiling & light</strong>
            <span>Warm geometric lighting above</span>
          </div>
          <div>
            <strong>Shared services</strong>
            <span>Ventilation, power and data</span>
          </div>
        </div>
      </details>
      {!children && (
        <p className="jic-space-detail-note">
          Sponsorship supports our shared masjid. Every prayer space remains open to everyone.
        </p>
      )}
    </div>
  );
}
