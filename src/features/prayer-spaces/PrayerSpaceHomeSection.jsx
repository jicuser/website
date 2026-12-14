import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Box, Heart, Users } from 'lucide-react';
import { useContent } from '@/context/ContentContext';
import { isPageVisible } from '@/lib/pageVisibility';
import { PRAYER_SPACE_CONFIG_KEY, readPrayerSpaceConfig } from './model';
import usePrayerSpaceCampaign from './usePrayerSpaceCampaign';
import {
  createPrayerLayout,
  createProjection,
  prayerHallFootprint,
  rectanglePoints,
} from './layout';
import './prayer-space-home.css';

const money = (pence) =>
  new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: pence % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(pence / 100);

// Build the thumbnail from the same geometry as the interactive hall. It does
// not fetch donations or expose sponsor data, and requires no viewer scripts.
export function HallWirePreview({ layout }) {
  const project = createProjection(layout, {
    yaw: -24,
    pitch: 42,
    viewportWidth: 560,
    viewportHeight: 320,
    zoom: 1.15,
  });
  const xy = (point) =>
    project(point)
      .slice(0, 2)
      .map((value) => value.toFixed(1))
      .join(' ');
  const path = (points, closed = false) => `M${points.map(xy).join(' L')}${closed ? ' Z' : ''}`;
  const floor = prayerHallFootprint(layout);
  const roof = prayerHallFootprint(layout, layout.height);
  const pointOnWall = (wall, distance, y) =>
    wall === 'left'
      ? [0, y, distance]
      : wall === 'right'
        ? [layout.width, y, distance]
        : [distance, y, wall === 'front' ? 0 : layout.depth];
  const example = layout.slots[Math.floor(layout.slots.length / 2)];
  const exampleFloor = example ? rectanglePoints(example, 0.04) : [];
  const exampleRoof = example ? rectanglePoints(example, layout.height) : [];
  return (
    <svg
      className="jic-home-hall-wire"
      viewBox="0 0 560 320"
      role="img"
      aria-label="Proposed prayer hall wire map"
      focusable="false"
    >
      <path d={path(floor, true)} className="jic-hall-wire-floor" data-layout-footprint />
      <path
        d={layout.slots.map((space) => path(rectanglePoints(space, 0.02), true)).join(' ')}
        className="jic-hall-wire-spaces"
      />
      <path d={path(roof, true)} className="jic-hall-wire-roof" />
      <path
        d={floor.map((corner, index) => path([corner, roof[index]])).join(' ')}
        className="jic-hall-wire-roof"
      />
      {layout.windows.map((window) => {
        const top = window.sill + window.height;
        const end = window.offset + window.width;
        return (
          <path
            key={window.id}
            className="jic-hall-wire-window"
            d={path(
              [
                pointOnWall(window.wall, window.offset, window.sill),
                pointOnWall(window.wall, window.offset, top),
                pointOnWall(window.wall, end, top),
                pointOnWall(window.wall, end, window.sill),
              ],
              true,
            )}
          />
        );
      })}
      {layout.doors.map((door) => (
        <path
          key={door.id}
          data-layout-door={door.id}
          className="jic-hall-wire-door"
          d={path([
            pointOnWall(door.wall, door.offset, 0),
            pointOnWall(door.wall, door.offset, door.height),
            pointOnWall(door.wall, door.offset + door.width, door.height),
            pointOnWall(door.wall, door.offset + door.width, 0),
          ])}
        />
      ))}
      {layout.pillars.map((pillar) => (
        <path
          key={pillar.id}
          data-layout-pillar={pillar.id}
          className="jic-hall-wire-pillar"
          d={
            path(rectanglePoints(pillar, 0.02), true) +
            ' ' +
            path(rectanglePoints(pillar, layout.height), true) +
            ' ' +
            rectanglePoints(pillar)
              .map(([x, , z]) =>
                path([
                  [x, 0, z],
                  [x, layout.height, z],
                ]),
              )
              .join(' ')
          }
        />
      ))}
      {example && (
        <g aria-hidden="true">
          <path className="jic-hall-wire-example" d={path(exampleFloor, true)} />
          <path className="jic-hall-wire-example-roof" d={path(exampleRoof, true)} />
          <path
            className="jic-hall-wire-example-volume"
            d={exampleFloor.map((corner, index) => path([corner, exampleRoof[index]])).join(' ')}
          />
        </g>
      )}
    </svg>
  );
}

function PrayerSpaceFeature({ config, showDonate, showFundraise }) {
  const { getContent } = useContent();
  const { campaign, loading, error } = usePrayerSpaceCampaign(config);
  const layout = useMemo(() => createPrayerLayout(config.layout), [config.layout]);
  const raised = campaign?.raised_pence;
  const target = campaign?.target_pence;
  const hasProgress =
    campaign &&
    config.campaignSlug === campaign.slug &&
    ['published', 'closed'].includes(campaign.status) &&
    showFundraise &&
    isPageVisible(getContent, `/fundraise/${campaign.slug}`) &&
    Number.isSafeInteger(raised) &&
    raised >= 0 &&
    Number.isSafeInteger(target) &&
    target > 0;

  return (
    <section className="jic-prayer-space-home" aria-labelledby="prayer-space-home-title">
      <div className="jic-prayer-space-home-body">
        <div className="jic-prayer-space-home-copy">
          <p className="jic-prayer-space-home-eyebrow">The prayer hall appeal</p>
          <h2 id="prayer-space-home-title">{config.page.title}</h2>
          {config.page.intro && <p>{config.page.intro}</p>}
          <p className="jic-prayer-space-home-note">
            A space for everyone. Contributions support the shared masjid and do not reserve a
            prayer place.
          </p>
        </div>
        <div className="jic-prayer-space-home-actions">
          {hasProgress && (
            <div className="jic-prayer-space-home-progress">
              <p>Confirmed campaign progress</p>
              <strong>
                {money(raised)} <span>of {money(target)}</span>
              </strong>
              <progress
                value={Math.min(raised, target)}
                max={target}
                aria-label={`Campaign raised ${money(raised)} of ${money(target)}`}
              />
              <Link to={`/fundraise/${campaign.slug}`}>{campaign.title}</Link>
            </div>
          )}
          {showFundraise && config.campaignSlug && loading && (
            <p className="jic-prayer-space-home-note" role="status">
              Loading campaign progress…
            </p>
          )}
          {showFundraise && config.campaignSlug && !loading && (error || !campaign) && (
            <p className="jic-prayer-space-home-note">
              Campaign progress is temporarily unavailable.
            </p>
          )}
          <Link className="jic-prayer-space-home-primary" to="/fund-a-prayer-space">
            <Box size={20} aria-hidden="true" /> Explore prayer spaces
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <div className="jic-prayer-space-home-secondary">
            {showDonate && (
              <Link to="/donate">
                <Heart size={17} aria-hidden="true" /> Donate to JIC
              </Link>
            )}
            {showFundraise && isPageVisible(getContent, '/fundraise/new') && (
              <Link to="/fundraise/new">
                <Users size={17} aria-hidden="true" /> Start a fundraiser
              </Link>
            )}
          </div>
        </div>
      </div>
      <div className="jic-prayer-space-home-visual">
        <figure className="jic-home-hall-figure">
          <Link to="/fund-a-prayer-space" aria-label="Explore the proposed JIC prayer hall">
            <HallWirePreview layout={layout} />
          </Link>
          <figcaption>
            {layout.measured
              ? 'Saved hall measurements'
              : 'Concept layout · measurements to be confirmed'}
          </figcaption>
        </figure>
        {config.page.heroImage && (
          <details className="jic-home-hall-concept">
            <summary>See the design image</summary>
            <figure>
              <img
                src={config.page.heroImage}
                alt={config.page.heroAlt}
                width="1774"
                height="887"
                loading="lazy"
                decoding="async"
              />
              {config.page.heroCaption && <figcaption>{config.page.heroCaption}</figcaption>}
            </figure>
          </details>
        )}
      </div>
    </section>
  );
}

export default function PrayerSpaceHomeSection() {
  const { getContent } = useContent();
  const raw = getContent(PRAYER_SPACE_CONFIG_KEY, '{}');
  const config = useMemo(() => readPrayerSpaceConfig(raw), [raw]);
  if (!config.homeEnabled || !isPageVisible(getContent, '/fund-a-prayer-space')) return null;
  return (
    <PrayerSpaceFeature
      config={config}
      showDonate={isPageVisible(getContent, '/donate')}
      showFundraise={isPageVisible(getContent, '/fundraise')}
    />
  );
}
