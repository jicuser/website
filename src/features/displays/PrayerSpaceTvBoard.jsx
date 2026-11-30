import React, { useEffect, useMemo } from 'react';
import { useContent } from '@/context/ContentContext';
import { isPageVisible } from '@/lib/pageVisibility';
import FundingGlass from '@/features/prayer-spaces/FundingGlass';
import usePrayerSpaceFunding from '@/features/prayer-spaces/usePrayerSpaceFunding';
import { createPrayerLayout } from '@/features/prayer-spaces/layout';
import { PRAYER_SPACE_CONFIG_KEY, readPrayerSpaceConfig } from '@/features/prayer-spaces/model';
import { formatPrayerMoney } from '@/features/prayer-spaces/giving';
import { prayerSpaceTvSelection } from './prayerSpaceTvModel';
import '@/styles/prayer-space-tv.css';

export default function PrayerSpaceTvBoard({ now, portrait = false }) {
  const { getContent, refreshContent } = useContent();
  const raw = getContent(PRAYER_SPACE_CONFIG_KEY, '{}');
  const config = useMemo(() => readPrayerSpaceConfig(raw), [raw]);
  const layout = useMemo(() => createPrayerLayout(config.layout), [config.layout]);
  const visible = isPageVisible(getContent, '/fund-a-prayer-space');
  const funding = usePrayerSpaceFunding(
    config.campaignSlug,
    visible && isPageVisible(getContent, '/fundraise'),
  );
  const selected = prayerSpaceTvSelection(
    layout.slots,
    funding.byId,
    !funding.loading && !funding.error && funding.catalogReady,
    now,
  );
  const progress = selected.progress;
  useEffect(() => {
    // A wall display may stay open for days. Refresh the published page and hall
    // as well as the separate funding hook's confirmed totals.
    const timer = window.setInterval(() => refreshContent().catch(() => {}), 60000);
    return () => window.clearInterval(timer);
  }, [refreshContent]);
  if (!visible) return <section className="ps-tv-unavailable">Jamatia Islamic Centre</section>;
  return (
    <section
      className={`ps-tv-board ${portrait ? 'is-portrait' : ''}`}
      aria-label="Prayer-space appeal"
    >
      <header>
        <p>A space for everyone</p>
        <h2>{config.page.title}</h2>
      </header>
      <div className="ps-tv-body">
        <div className="ps-tv-glass">
          <FundingGlass
            spaceId={selected.slot?.id || ''}
            width={layout.spaceWidth}
            depth={layout.spaceDepth}
            height={layout.height}
            progress={progress ? progress.percent / 100 : null}
            showScale={false}
            services={false}
          />
        </div>
        <div className="ps-tv-copy">
          <p className="ps-tv-space">
            {selected.slot ? `Space ${selected.slot.id}` : 'A place to pray'}
          </p>
          {progress ? (
            <>
              <p className="ps-tv-amount">
                {formatPrayerMoney(progress.raisedPence)}
                <span> of {formatPrayerMoney(progress.targetPence)}</span>
              </p>
              <p className="ps-tv-percent">{Math.round(progress.percent)}% funded</p>
              <div
                className="ps-tv-progress"
                role="progressbar"
                aria-label={`Funding for ${selected.slot.id}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress.percent)}
              >
                <span style={{ width: `${progress.percent}%` }} />
              </div>
              <p className="ps-tv-remaining">
                {progress.remainingPence > 0
                  ? `${formatPrayerMoney(progress.remainingPence)} still to raise`
                  : 'Fully funded. Thank you.'}
              </p>
              {selected.assignment && (
                <p className="ps-tv-sponsors">
                  <span>Assigned to</span>
                  <strong>{selected.assignment}</strong>
                </p>
              )}
              {!selected.assignment && selected.sponsors.length > 0 && (
                <p className="ps-tv-sponsors">
                  <span>Supported by</span>
                  <strong>
                    {selected.sponsors.slice(0, 2).join(' · ')}
                    {selected.sponsors.length > 2 ? ` + ${selected.sponsors.length - 2} more` : ''}
                  </strong>
                </p>
              )}
              {!selected.assignment && selected.sponsors.length === 0 && (
                <p className="ps-tv-sponsors">
                  <span>Everyone can contribute</span>
                </p>
              )}
            </>
          ) : (
            <>
              <h3>Help create a welcoming place to pray.</h3>
              <p className="ps-tv-neutral">
                Explore the hall and see the latest sponsorship details on our website.
              </p>
            </>
          )}
        </div>
      </div>
      <footer>
        <strong>jicmasjid.org/space</strong>
        <span>Sponsorship supports our shared masjid. It does not reserve a personal place.</span>
      </footer>
    </section>
  );
}
