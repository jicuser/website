import { activeNavigation } from '@/lib/publicNavigation';
import { noticePlacement } from '@/lib/noticePlacement';
import SiteNotice from '@/components/shell/SiteNotice';
import ReadLearnNotice from '@/components/shell/ReadLearnNotice';
import { getVisibleReadLearnResources } from '@/content/readLearn';
import useHomeLiveContent from '@/hooks/useHomeLiveContent';
import { safeWebUrl } from '@/lib/video';
import { useContent } from '@/context/ContentContext';
import { isPageVisible } from '@/lib/pageVisibility';
import { canonicalPagePath } from '@/content/pageAliases';
import { isPrayerSpaceLanding, PRAYER_SPACE_PATH } from '@/lib/prayerSpaceRoutes';
import React, { lazy, Suspense, useLayoutEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import ManagedPageContent from '@/components/ManagedPageContent';
import ManagedPageSections from '@/components/ManagedPageSections';
import { supplementalContentPaths } from '@/content/editablePages';
import { ABOUT_PATHS } from '@/content/aboutSections';
import UnifiedHeader from '@/components/shell/UnifiedHeader';
import ProgrammePosters from '@/components/ProgrammePosters';
import PublishedPageLinks from '@/features/content/PublishedPageLinks';
import { PublishedPagesProvider } from '@/context/PublishedPagesContext';
import { ProgrammeJourneyProvider } from '@/context/ProgrammeJourneyContext';
import DailyReminder from '@/components/shell/DailyReminder';
import SpiritualOverlays from '@/components/shell/SpiritualOverlays';
import Footer from '@/components/shell/Footer';
import { ScrollToTop } from '@/components/shell/ScrollToTop';
import { useAuth } from '@/context/AuthContext';
import { PublicPrayerTimesProvider } from '@/context/PrayerTimesContext';
import { isPublicTaskRoute, isPublicReadingRoute } from '@/lib/publicTaskRoute';
import PublicBackdrop from '@/components/shell/PublicBackdrop';
import { IMAGES } from '@/content/images';
import { OPTIMIZED_IMAGES } from '@/content/optimizedImages';
import AppBrandHeader from '@/components/shell/AppBrandHeader';
import useInstalledApp from '@/hooks/useInstalledApp';
import { isSalahRoute } from '@/lib/salahRoute';
import EidAnnouncement from '@/components/shell/EidAnnouncement';
import { pagePresentation } from '@/lib/pagePresentation';

const homePhoto = OPTIMIZED_IMAGES[IMAGES.homeHero] || IMAGES.homeHero;
const AdminBar = lazy(() => import('@/components/shell/AdminBar'));

export default function MainLayout() {
  return (
    <PublicPrayerTimesProvider>
      <PublishedPagesProvider>
        <ProgrammeJourneyProvider>
          <PublicLayout />
        </ProgrammeJourneyProvider>
      </PublishedPagesProvider>
    </PublicPrayerTimesProvider>
  );
}

function PublicLayout() {
  const { pathname: routePath, search } = useLocation();
  const { isAdmin } = useAuth();
  const { announcement, livestream } = useHomeLiveContent({ eventLimit: 1 });
  const { getContent, editMode } = useContent();
  const installed = useInstalledApp();
  const appealLanding = isPrayerSpaceLanding(routePath, getContent, installed);
  const pathname = appealLanding
    ? PRAYER_SPACE_PATH
    : canonicalPagePath(routePath.replace(/\/+$/, '') || '/');
  const visible =
    isPageVisible(getContent, pathname === '/fajr-club/invite' ? '/fajr-club' : pathname) ||
    isAdmin;
  const preview = new URLSearchParams(search).get('preview') === '1';
  const isHome = pathname === '/';
  const isSalah = isSalahRoute(pathname);
  useLayoutEffect(() => {
    if (!isSalah) return undefined;
    document.documentElement.dataset.salahWorkspace = 'true';
    return () => delete document.documentElement.dataset.salahWorkspace;
  }, [isSalah]);
  const isAbout = ABOUT_PATHS.includes(pathname);
  const showReminder = isHome;
  const isDiscovery = ['/search', '/social-media', '/education/programmes', '/events'].includes(
    pathname,
  );
  const isTask = isPublicTaskRoute(pathname) || isPublicReadingRoute(pathname);
  const hasOwnProgrammeList = pathname === '/education/courses';
  const readLearnResources = getVisibleReadLearnResources(getContent);
  const readingPath = readLearnResources.find((resource) => resource.category === 'read')?.to;
  const learningPath = readLearnResources.find((resource) => resource.category === 'learn')?.to;

  return (
    <div
      data-section={activeNavigation(pathname)?.primaryPath?.slice(1) || 'home'}
      data-page-family={pagePresentation(pathname).family}
      className={`jic-public-route flex flex-col min-h-screen ${isHome ? 'jic-home-route' : 'jic-inner-route'} ${pathname === '/services' ? 'jic-hub-route' : ''} ${preview ? 'is-admin-preview' : ''}`}
    >
      {isHome && <PublicBackdrop src={homePhoto} />}
      <a className="jic-skip-link" href="#main-content">
        Skip to content
      </a>
      <UnifiedHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className={`flex-grow jic-public-main ${!isHome ? 'jic-inner-page' : ''}`}
      >
        {installed && !isHome && <AppBrandHeader />}
        {visible && <EidAnnouncement />}
        {showReminder && !installed && <DailyReminder />}
        {visible ? (
          <div>
            <Suspense
              fallback={
                <p className="jic-page-loading" role="status">
                  Loading page…
                </p>
              }
            >
              <Outlet />
            </Suspense>
            {!isAbout &&
              supplementalContentPaths.has(pathname) &&
              !['/services/hall-booking', '/services/nikah', '/funerals'].includes(pathname) && (
                <ManagedPageContent
                  pagePath={pathname}
                  optional
                  headingLevel={2}
                  className="jic-page-addition"
                />
              )}
            {!isAbout && !['/services/hall-booking', '/services/nikah'].includes(pathname) && (
              <ManagedPageSections key={pathname} pagePath={pathname} />
            )}
            {!isHome && !isSalah && !isDiscovery && !isTask && !hasOwnProgrammeList && (
              <ProgrammePosters />
            )}
            {!isHome && !isSalah && !isDiscovery && !isTask && !hasOwnProgrammeList && (
              <PublishedPageLinks />
            )}
          </div>
        ) : (
          <section className="jic-page-loading">
            <h1>Page unavailable</h1>
            <p>Contact the centre if you need information from this page.</p>
            <a href="/">Return home</a>
          </section>
        )}
      </main>
      {!preview && isHome && <SpiritualOverlays />}
      {visible && !preview && !editMode && isHome && (readingPath || learningPath) && (
        <ReadLearnNotice readTo={readingPath} learnTo={learningPath} />
      )}
      {!preview &&
        !isTask &&
        (announcement && noticePlacement(announcement.display_settings).notification ? (
          <SiteNotice item={announcement} />
        ) : livestream?.enabled && safeWebUrl(livestream.stream_url) ? (
          <SiteNotice item={livestream} prefix="live" to="/#live" />
        ) : null)}
      <Footer />
      <ScrollToTop />
      {isAdmin && !preview && (
        <Suspense fallback={null}>
          <AdminBar />
        </Suspense>
      )}
    </div>
  );
}
