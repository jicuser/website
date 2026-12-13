import { noticePlacement } from '@/lib/noticePlacement';
import React, { lazy, Suspense, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  Play,
  Radio,
  Users,
  Building2,
  ArrowRight,
  Megaphone,
  Heart,
} from 'lucide-react';
import WhatsAppIcon from '@/components/icons/WhatsAppIcon';
import MosqueIcon from '@/components/icons/MosqueIcon';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import { pageTopic } from '@/lib/pageTopics';
import useCommunityLink from '@/hooks/useCommunityLink';
import CommunityProgrammeList from '@/features/home/CommunityProgrammeList';
import PrayerSpaceHomeSection from '@/features/prayer-spaces/PrayerSpaceHomeSection';
import HomePrayerCard from '@/components/home/HomePrayerCard';
import { SITE } from '@/content/site';
import { useContent } from '@/context/ContentContext';
import useHomeLiveContent from '@/hooks/useHomeLiveContent';
import { safeWebUrl, youtubeEmbedUrl } from '@/lib/video';
import { isPageVisible } from '@/lib/pageVisibility';
import { cn } from '@/lib/utils';

import useInstalledApp from '@/hooks/useInstalledApp';
import DailyReminder from '@/components/shell/DailyReminder';
import SpiritualOverlays from '@/components/shell/SpiritualOverlays';
import '@/styles/bookmark-home.css';

const HomeRamadan = lazy(() => import('@/features/ramadan/HomeRamadan'));

const DEFAULT_CARDS = [
  {
    key: 'services',
    title: 'Community Hub',
    text: 'Services, learning and support.',
    to: '/services',
    cta: 'Explore Services',
    icon: MosqueIcon,
    img: '',
  },
  {
    key: 'projects',
    title: 'Masjid projects',
    text: 'Building works and appeals.',
    to: '/projects',
    cta: 'View projects',
    icon: Building2,
    img: '',
  },
  {
    key: 'youth',
    title: 'Youth',
    text: 'Activities, classes and trips.',
    to: '/youth',
    cta: 'Explore Youth',
    icon: Users,
    img: '',
  },
  {
    key: 'madrassah',
    title: 'Madrassah',
    text: 'Classes and enrolment.',
    to: '/madrassah',
    cta: 'View Classes',
    icon: BookOpen,
    img: '',
  },
];
function HomeDestination({ title, text, to, icon: Icon, img, onClick, shortcut }) {
  const Tag = to ? Link : 'button';
  return (
    <Tag
      {...(to ? { to } : { type: 'button', onClick })}
      className={cn('jic-home-destination', img && 'has-image')}
      data-home-shortcut={shortcut}
      style={img ? { '--card-image': `url("${img}")` } : undefined}
    >
      <span className="jic-home-destination-icon">
        {pageTopic(to) ? (
          <JicTopicIcon topic={pageTopic(to)} size={40} aria-hidden="true" />
        ) : (
          <Icon size={21} aria-hidden="true" />
        )}
      </span>
      <span className="jic-home-destination-copy">
        <strong>{title}</strong>
        {text && <small>{text}</small>}
      </span>
      <ArrowRight size={16} className="jic-home-destination-arrow" aria-hidden="true" />
    </Tag>
  );
}

function useHomeTiles() {
  const { getContent } = useContent();
  const raw = getContent('home_tiles', null);
  return useMemo(() => {
    try {
      const saved = JSON.parse(raw);
      if (!Array.isArray(saved)) return DEFAULT_CARDS;
      return DEFAULT_CARDS.map((base) => {
        const edit = saved.find((item) => item.key === base.key);
        if (!edit) return base;
        const savedTitle = typeof edit.title === 'string' ? edit.title.trim() : '';
        const savedText = typeof edit.text === 'string' ? edit.text.trim() : '';
        return {
          ...base,
          title: savedTitle || base.title,
          text: savedText || base.text,
          img: typeof edit.image === 'string' ? edit.image.trim() : base.img,
          savedTitle,
          savedText,
        };
      });
    } catch {
      return DEFAULT_CARDS;
    }
  }, [raw]);
}

export default function HomePage() {
  const installed = useInstalledApp();
  const { events, announcement, livestream } = useHomeLiveContent();
  const whatsapp = useCommunityLink();
  const cards = useHomeTiles();
  const [playingUrl, setPlayingUrl] = useState(null);
  const { getContent } = useContent();
  const liveUrl = safeWebUrl(livestream?.stream_url) || SITE.socials.youtube;
  const embedUrl = useMemo(() => youtubeEmbedUrl(livestream?.stream_url), [livestream]);
  const hasLiveStream = Boolean(livestream?.enabled && safeWebUrl(livestream.stream_url));
  const primaryActions = [
    { title: 'Prayer times', to: '/prayer-times', icon: CalendarDays },
    { title: 'Book a service', to: '/services', icon: ClipboardList },
    { title: 'Classes', to: '/education', icon: BookOpen },
    { title: 'Donate', to: '/donate', icon: Heart },
  ].filter(({ to }) => isPageVisible(getContent, to));
  const shortcuts = [
    { key: 'community', title: 'Community Hub', to: '/services', icon: MosqueIcon },
    { key: 'account', title: 'My JIC', to: '/portal', icon: Users },
    {
      key: 'fajr',
      title: 'Rijāl ul-Fajr',
      text: 'Men of Fajr',
      to: '/fajr-club',
      icon: MosqueIcon,
    },
    { key: 'radio', title: 'Live radio', to: '/radio', icon: Radio },
  ].filter((card) => isPageVisible(getContent, card.to));
  const communityCards = cards.filter(
    (card) => !['madrassah', 'services'].includes(card.key) && isPageVisible(getContent, card.to),
  );

  const renderNotices = (position) => (
    <>
      {announcement && noticePlacement(announcement.display_settings).placement === position && (
        <section className="jic-announcement jic-popup-surface">
          <Megaphone size={18} />
          <strong>{announcement.title}</strong>
          <span>{announcement.body}</span>
        </section>
      )}

      {hasLiveStream && noticePlacement(livestream.display_settings).placement === position && (
        <a href="#live" className="jic-home-live-banner">
          <span className="jic-home-live-badge">
            <Radio size={16} aria-hidden="true" /> Live now
          </span>
          <strong>{livestream.title || 'JIC Live'}</strong>
          <span>
            Watch <ArrowRight size={17} aria-hidden="true" />
          </span>
        </a>
      )}
    </>
  );

  return (
    <div className={`jic-premium-home ${installed ? 'jic-app-home' : ''}`}>
      {installed && <h1 className="sr-only">Jamatia Islamic Centre — Home</h1>}
      <section className="jic-hero">
        <div className="jic-hero-inner">
          {!installed && (
            <header className="jic-home-intro">
              <p className="jic-home-location">Woodlands Road Masjid · Sparkhill</p>
              <h1 className="jic-home-welcome">Jamatia Islamic Centre</h1>
            </header>
          )}
          <HomePrayerCard compact={installed}>
            {primaryActions.length > 0 && (
              <nav className="jic-home-primary" aria-label="Main actions">
                {primaryActions.map(({ title, to, icon: Icon }) => (
                  <Link key={to} to={to}>
                    <Icon size={16} aria-hidden="true" />
                    <span>{title}</span>
                  </Link>
                ))}
              </nav>
            )}
          </HomePrayerCard>
          {!installed && (
            <nav className="jic-home-shortcuts" aria-label="Services and learning">
              {shortcuts.map(({ key, ...card }) => (
                <HomeDestination key={key} shortcut={key} {...card} />
              ))}
            </nav>
          )}
          {installed && (
            <>
              <DailyReminder />
              <section className="jic-app-community" aria-label="Community services">
                <nav className="jic-home-shortcuts" aria-label="Services and learning">
                  {shortcuts.map(({ key, ...card }) => (
                    <HomeDestination key={key} shortcut={key} {...card} />
                  ))}
                </nav>
              </section>
            </>
          )}
        </div>
      </section>

      <SpiritualOverlays />
      {!installed && <DailyReminder />}

      <div className="jic-home-content">
        {renderNotices('before-events')}

        {getContent('ramadan:home-enabled', 'false') === 'true' && (
          <Suspense fallback={null}>
            <HomeRamadan />
          </Suspense>
        )}

        <PrayerSpaceHomeSection />
        <CommunityProgrammeList events={events} compact={installed} />
        {renderNotices('after-events')}

        <nav className="jic-home-community-links" aria-label="More from JIC">
          <Link to="/contact#map">
            Plan your visit <ArrowRight size={16} aria-hidden="true" />
          </Link>
          {communityCards.map(({ key, ...card }) =>
            card.img ? (
              <HomeDestination key={key} {...card} />
            ) : (
              <Link key={key} to={card.to}>
                <span className="jic-home-community-link-copy">
                  <span>
                    {card.savedTitle || (key === 'projects' ? 'Masjid projects' : 'Youth')}
                  </span>
                  {card.savedText && <small>{card.savedText}</small>}
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ),
          )}
        </nav>

        {renderNotices('after-community')}
        {hasLiveStream && (
          <section id="live" className="jic-live-section">
            <div className="jic-live-heading">
              <span>
                <Radio size={15} /> Live
              </span>
              <h2>{livestream.title || 'JIC Live'}</h2>
            </div>
            {embedUrl ? (
              <div className="jic-live-frame">
                {playingUrl === embedUrl ? (
                  <iframe
                    src={`${embedUrl}?autoplay=1`}
                    title={livestream.title || 'JIC Live'}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                ) : (
                  <button
                    type="button"
                    className="jic-live-play"
                    onClick={() => setPlayingUrl(embedUrl)}
                  >
                    <Play size={30} aria-hidden="true" />
                    <span>Play {livestream.title || 'JIC Live'}</span>
                  </button>
                )}
              </div>
            ) : (
              <a
                className="jic-primary-cta jic-watch-live"
                href={liveUrl}
                target="_blank"
                rel="noreferrer"
              >
                Watch Live on YouTube
              </a>
            )}
          </section>
        )}

        <a
          className="jic-home-footer-strip"
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
        >
          <WhatsAppIcon size={22} aria-hidden="true" />
          <span>
            <strong>Join WhatsApp</strong>
            <small>Community updates from JIC</small>
          </span>
          <ArrowRight size={18} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
