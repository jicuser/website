import React, { lazy, Suspense } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useContent } from '@/context/ContentContext';
import useInstalledApp from '@/hooks/useInstalledApp';
import HomePage from '@/pages/HomePage';
import { isPrayerSpaceLanding, MAIN_WEBSITE_PATH } from '@/lib/prayerSpaceRoutes';
import { PRAYER_SPACE_CONFIG_KEY, readPrayerSpaceConfig } from './model';
import './prayer-space-landing.css';

const PrayerSpacePage = lazy(() => import('./PrayerSpacePage'));

export function PrayerSpaceRoute() {
  const { getContent } = useContent();
  const config = readPrayerSpaceConfig(getContent(PRAYER_SPACE_CONFIG_KEY, '{}'));
  return (
    <>
      {config.landingEnabled && (
        <nav className="prayer-space-site-link" aria-label="Main website">
          <Link to={MAIN_WEBSITE_PATH}>Main website</Link>
          <span>Prayer times, services and community life at JIC</span>
        </nav>
      )}
      <Suspense
        fallback={
          <p className="jic-page-loading" role="status">
            Opening the prayer-space appeal…
          </p>
        }
      >
        <PrayerSpacePage />
      </Suspense>
    </>
  );
}

export default function WebsiteLandingPage() {
  const { pathname } = useLocation();
  const { getContent } = useContent();
  const installed = useInstalledApp();
  return isPrayerSpaceLanding(pathname, getContent, installed) ? (
    <PrayerSpaceRoute />
  ) : (
    <HomePage />
  );
}
