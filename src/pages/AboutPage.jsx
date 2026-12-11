import React, { lazy } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import AboutMasthead from '@/components/about/AboutMasthead';
import AboutDetails from '@/components/about/AboutDetails';
import HistorySection from '@/components/about/HistorySection';
import FinancialSection from '@/components/about/FinancialSection';
import SocialLinks from '@/components/about/SocialLinks';
import ContactSection from '@/components/about/ContactSection';
import ManagedPageContent from '@/components/ManagedPageContent';
import ManagedPageSections from '@/components/ManagedPageSections';
import { ABOUT_SECTIONS, aboutSectionLink } from '@/content/aboutSections';
import { PUBLIC_MENU_GROUPS } from '@/content/nav';
import { useContent } from '@/context/ContentContext';
import { useAuth } from '@/context/AuthContext';
import { usePublishedPages } from '@/context/PublishedPagesContext';
import { isPageVisible, visibleNavigation } from '@/lib/pageVisibility';
import { navigationName } from '@/lib/navigationConfiguration';
import '@/styles/journey-design.css';
import '@/styles/journey-learning.css';

const TeamDirectory = lazy(() => import('@/components/about/TeamDirectory'));
const SocialChannels = lazy(() => import('@/components/about/SocialChannels'));

function Section({ path, id, name, children }) {
  return (
    <section id={id} aria-label={name} tabIndex={-1} className={`about-section about-${id}`}>
      {children}
      {path !== '/about/history' && (
        <ManagedPageContent pagePath={path} optional headingLevel={2} className="is-unframed" />
      )}
      <ManagedPageSections pagePath={path} />
    </section>
  );
}

export default function AboutPage() {
  const { pathname, search, hash, state } = useLocation();
  const { getContent } = useContent();
  const { isAdmin } = useAuth();
  const addedPages = usePublishedPages();
  const preview = new URLSearchParams(search).get('preview') === '1';
  const destination = aboutSectionLink(pathname, hash);
  if (pathname !== '/about' && (!preview || !hash)) {
    const [path, anchor] = destination.split('#');
    return (
      <Navigate
        to={{ pathname: preview ? pathname : path, search, hash: `#${anchor}` }}
        state={state}
        replace
      />
    );
  }
  const visible = (path) => isAdmin || isPageVisible(getContent, path);
  const navigation = visibleNavigation(PUBLIC_MENU_GROUPS, getContent, addedPages).find(
    ({ path }) => path === '/about',
  );
  // The configured menu leads; moved built-in sections retain their shared anchors.
  const aboutChildren = navigation?.children || [];
  const sectionLinks = [
    ...aboutChildren,
    ...ABOUT_SECTIONS.filter(
      ({ path }) => visible(path) && !aboutChildren.some((child) => child.path === path),
    ),
  ];
  const orderedSections = sectionLinks
    .map(({ path }) => ABOUT_SECTIONS.find((section) => section.path === path))
    .filter((section) => section && visible(section.path));
  const sectionContent = {
    history: <HistorySection />,
    team: (
      <>
        <div className="about-section-intro">
          <h2>Our people</h2>
          <p>Founder members, trustees, committee and staff.</p>
        </div>
        <AboutDetails label="Meet the team" anchors={['team']}>
          <TeamDirectory />
        </AboutDetails>
      </>
    ),
    finances: <FinancialSection />,
    social: (
      <>
        <div className="about-section-intro">
          <h2>Social media</h2>
        </div>
        <SocialLinks />
        <AboutDetails label="Channel previews & notices" anchors={['social']}>
          <SocialChannels />
        </AboutDetails>
      </>
    ),
    contact: <ContactSection />,
  };
  return (
    <article
      id="overview"
      tabIndex={-1}
      className="about-page about-overview about-combined jic-journey"
    >
      <AboutMasthead title="About JIC" photo />
      <nav className="about-jump-links jic-journey-panel" aria-label="On this page">
        {sectionLinks
          .filter(({ path }) => path !== '/about')
          .map(({ path, name }) => (
            <Link key={path} to={aboutSectionLink(path)}>
              <JicTopicIcon
                topic={
                  path === '/financial-history'
                    ? 'giving'
                    : path === '/contact'
                      ? 'location'
                      : path === '/social-media'
                        ? 'radio'
                        : 'community'
                }
                size={36}
                aria-hidden="true"
              />
              <span>
                {navigationName(
                  getContent,
                  path,
                  ABOUT_SECTIONS.find((section) => section.path === path)?.name || name,
                )}
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          ))}
      </nav>
      <ManagedPageContent pagePath="/about" optional headingLevel={2} className="is-unframed" />
      <ManagedPageSections pagePath="/about" />
      <nav className="about-purpose-links jic-journey-panel" aria-label="Life at the centre">
        {[
          ['worship', 'Prayer & worship', 'Daily salah & Jummah', '/prayer-times'],
          ['education', 'Learning', 'Classes & Madrassah', '/education'],
          ['community', 'Community services', 'Support & care', '/services'],
        ]
          .filter(([, , , path]) => visible(path))
          .map(([topic, name, description, to]) => (
            <Link key={to} to={to}>
              <span className="about-purpose-symbol" aria-hidden="true">
                <JicTopicIcon topic={topic} size={54} variant="arch" />
              </span>
              <span className="about-purpose-copy">
                <strong>{name}</strong>
                <small>{description}</small>
              </span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          ))}
      </nav>
      {orderedSections.map((section) => (
        <Section
          key={section.path}
          {...section}
          name={navigationName(getContent, section.path, section.name)}
        >
          {sectionContent[section.id]}
        </Section>
      ))}
    </article>
  );
}
