import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Box, Heart, Users } from 'lucide-react';
import { useContent } from '@/context/ContentContext';
import { isPageVisible } from '@/lib/pageVisibility';
import { PRAYER_SPACE_ASSETS, PRAYER_SPACE_CONFIG_KEY, readPrayerSpaceConfig } from './model';
import usePrayerSpaceCampaign from './usePrayerSpaceCampaign';
import './prayer-space-home.css';

const money = (pence) =>
  new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: pence % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(pence / 100);

function PrayerSpaceFeature({ config, showDonate, showFundraise }) {
  const { campaign, loading, error } = usePrayerSpaceCampaign(config);
  const raised = Number(campaign?.raised_pence);
  const target = Number(campaign?.target_pence);
  const hasProgress =
    campaign && Number.isFinite(raised) && raised >= 0 && Number.isFinite(target) && target > 0;

  return (
    <section className="jic-prayer-space-home" aria-labelledby="prayer-space-home-title">
      <figure className="jic-prayer-space-home-visual">
        <Link to="/fund-a-prayer-space" aria-label="Explore the proposed JIC prayer hall">
          <img
            src={PRAYER_SPACE_ASSETS.proposed}
            alt="Proposed JIC prayer hall with smooth grey stone, contemporary geometric lighting and a blue prayer carpet"
            width="1774"
            height="887"
            loading="lazy"
            decoding="async"
          />
        </Link>
        <figcaption>Proposed interior · design visualisation</figcaption>
      </figure>
      <div className="jic-prayer-space-home-body">
        <div className="jic-prayer-space-home-copy">
          <p className="jic-prayer-space-home-eyebrow">Our masjid · a shared future</p>
          <h2 id="prayer-space-home-title">
            A prayer space.
            <br />A lasting contribution.
          </h2>
          <p>
            Explore the vision for our prayer hall. See how the carpet, pillars, lighting and
            ceiling come together, then choose a space in the interactive design.
          </p>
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
          {config.campaignSlug && loading && (
            <p className="jic-prayer-space-home-note" role="status">
              Loading campaign progress…
            </p>
          )}
          {config.campaignSlug && !loading && (error || !campaign) && (
            <p className="jic-prayer-space-home-note">
              Campaign progress is temporarily unavailable.
            </p>
          )}
          <Link className="jic-prayer-space-home-primary" to="/fund-a-prayer-space">
            <Box size={20} aria-hidden="true" /> Explore prayer spaces
          </Link>
          <div className="jic-prayer-space-home-secondary">
            {showDonate && (
              <Link to="/donate">
                <Heart size={17} aria-hidden="true" /> Donate to JIC
              </Link>
            )}
            {showFundraise && (
              <Link to="/fundraise/new">
                <Users size={17} aria-hidden="true" /> Start a fundraiser
              </Link>
            )}
          </div>
          <p className="jic-prayer-space-home-note">
            Design concept based on the hall photos. Final dimensions and capacity are to be
            confirmed.
          </p>
        </div>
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
