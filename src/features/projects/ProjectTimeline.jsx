import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Box, Building2, CalendarDays, Camera, Check, Heart, Maximize2 } from 'lucide-react';
import { useContent } from '@/context/ContentContext';
import { useAuth } from '@/context/AuthContext';
import { isPageVisible } from '@/lib/pageVisibility';
import ImageViewer from '@/components/ImageViewer';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import { PageAtmosphere } from '@/components/HeroAtmosphere';
import { pageTopic } from '@/lib/pageTopics';
import { projectSupportForm } from '@/lib/donationEnquiries';
import {
  DEFAULT_STAGES,
  PROJECT_KEY,
  STAGE_STATUS,
  parseStages,
  publishedWalkthrough,
  selectProjectArea,
} from './model';
import '@/styles/operations.css';
import '@/styles/projects.css';

const PrayerSpacePage = lazy(() => import('@/features/prayer-spaces/PrayerSpacePage'));
const formatDate = (value) =>
  value
    ? new Date(`${value}T12:00:00Z`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Europe/London',
      })
    : '';

function AreaUpdates({ stage, onImage }) {
  const [photoIndex, setPhotoIndex] = useState(0);
  const photo = stage.photos[photoIndex] || stage.photos[0];
  return (
    <div className={`project-area-updates${photo ? ' has-photo' : ''}`}>
      {photo && (
        <div className="project-photo-viewer">
          <button
            type="button"
            className="project-feature-photo"
            onClick={() => onImage({ url: photo.url, title: photo.caption, alt: photo.caption })}
            aria-label={`Enlarge photo: ${photo.caption}`}
          >
            <img src={photo.url} alt={photo.caption} loading="lazy" />
            <span>
              <Maximize2 size={16} /> View photo
            </span>
          </button>
          <p className="project-photo-caption">{photo.caption}</p>
          {stage.photos.length > 1 && (
            <div className="project-photo-choices" aria-label="Area photos">
              {stage.photos.map((item, index) => (
                <button
                  type="button"
                  key={`${item.url}-${index}`}
                  aria-label={`Photo ${index + 1}: ${item.caption}`}
                  aria-pressed={photoIndex === index}
                  onClick={() => setPhotoIndex(index)}
                >
                  <img src={item.url} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="project-area-copy">
        <p className="ops-preserve">{stage.description}</p>
        {(stage.started_on || (stage.completed_on && stage.status === 'completed')) && (
          <dl className="project-area-dates">
            {stage.started_on && (
              <div>
                <dt>
                  <CalendarDays size={16} /> Work started
                </dt>
                <dd>{formatDate(stage.started_on)}</dd>
              </div>
            )}
            {stage.completed_on && stage.status === 'completed' && (
              <div>
                <dt>
                  <Check size={16} /> Completed
                </dt>
                <dd>{formatDate(stage.completed_on)}</dd>
              </div>
            )}
          </dl>
        )}
        {stage.status === 'update_pending' && (
          <p className="project-area-note">
            Further project updates will appear here when confirmed.
          </p>
        )}
        <Link className="ops-text-link" to={`/forms/${projectSupportForm(stage.id)}`}>
          Ask the project team
        </Link>
      </div>
    </div>
  );
}

function AreaWorkspace({ stage, showPrayerHall, active, onImage }) {
  const scan = publishedWalkthrough(stage);
  const [view, setView] = useState(showPrayerHall ? 'hall' : scan ? 'scan' : 'updates');
  const [scanLoaded, setScanLoaded] = useState(false);
  const [opened, setOpened] = useState(active);
  useEffect(() => {
    if (active) setOpened(true);
  }, [active]);
  const modes = [
    ...(showPrayerHall ? [['hall', 'Explore & fund', Box]] : []),
    ...(scan ? [['scan', '3D walkthrough', Building2]] : []),
    ['updates', stage.photos.length ? 'Updates & photos' : 'About this area', Camera],
  ];
  const activeView = modes.some(([id]) => id === view) ? view : modes[0][0];
  const statusLabel = STAGE_STATUS.find(([id]) => id === stage.status)?.[1];
  return (
    <section
      className="project-area-workspace"
      id={`stage-${stage.id}`}
      aria-labelledby={`project-area-title-${stage.id}`}
      hidden={!active}
    >
      <div className="project-area-heading">
        <JicTopicIcon
          topic={pageTopic(`/projects/${stage.id}`) || 'project'}
          size={50}
          variant="arch"
        />
        <div>
          <p className="ops-eyebrow">
            Our masjid · {showPrayerHall ? 'A shared place to pray' : 'Project area'}
          </p>
          <h2 id={`project-area-title-${stage.id}`}>{stage.title}</h2>
        </div>
        {stage.status !== 'update_pending' && (
          <span className={`project-status ${stage.status}`}>{statusLabel}</span>
        )}
      </div>
      {modes.length > 1 && (
        <div className="project-view-switch" role="group" aria-label={`${stage.title} views`}>
          {modes.map(([id, label, Icon]) => (
            <button
              type="button"
              key={id}
              aria-pressed={activeView === id}
              aria-controls={`project-area-content-${stage.id}`}
              onClick={() => setView(id)}
            >
              <Icon size={17} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      )}
      <div id={`project-area-content-${stage.id}`} className="project-area-content">
        {showPrayerHall && (active || opened) && (
          <div className="project-hall-panel" hidden={activeView !== 'hall'}>
            <p className="project-hall-intro">
              Explore the main prayer hall and choose a space to support. Every contribution helps
              our shared masjid.
            </p>
            <Suspense
              fallback={
                <p className="project-loading" role="status">
                  Opening the prayer hall…
                </p>
              }
            >
              <PrayerSpacePage embedded active={active && activeView === 'hall'} />
            </Suspense>
          </div>
        )}
        {active && activeView === 'scan' && (
          <div className="project-scan-viewer">
            {scanLoaded ? (
              <>
                <iframe
                  src={scan}
                  title={`${stage.title} — 3D walkthrough`}
                  allow="fullscreen; xr-spatial-tracking"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
                <div className="project-scan-actions">
                  <a href={scan.replace('/embed', '')} target="_blank" rel="noopener noreferrer">
                    <Maximize2 size={17} /> Open full screen
                  </a>
                  <button type="button" onClick={() => setScanLoaded(false)}>
                    Close walkthrough
                  </button>
                </div>
              </>
            ) : (
              <div className="project-scan-prompt">
                <Building2 size={38} strokeWidth={1.3} aria-hidden="true" />
                <h3>Step inside {stage.title.toLowerCase()}.</h3>
                <p>
                  Look around, rotate and zoom into the space. Loading the walkthrough connects to
                  Polycam.
                </p>
                <button type="button" className="ops-button" onClick={() => setScanLoaded(true)}>
                  <Box size={18} /> Load 3D walkthrough
                </button>
              </div>
            )}
          </div>
        )}
        {active && activeView === 'updates' && <AreaUpdates stage={stage} onImage={onImage} />}
      </div>
    </section>
  );
}

export default function ProjectTimeline() {
  const { getContent } = useContent();
  const { can } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const stages = parseStages(getContent(PROJECT_KEY, JSON.stringify(DEFAULT_STAGES))).filter(
    (stage) => stage.visible,
  );
  const [image, setImage] = useState(null);
  const selected = selectProjectArea(stages, {
    area: new URLSearchParams(location.search).get('area') || '',
    pathname: location.pathname,
    hash: location.hash,
  });
  const published = stages.filter((stage) => stage.status !== 'update_pending');
  const complete = published.filter((stage) => stage.status === 'completed').length;
  const prayerHallVisible = isPageVisible(getContent, '/fund-a-prayer-space');
  function choose(id) {
    if (!stages.some((stage) => stage.id === id)) return;
    const params = new URLSearchParams(location.search);
    params.set('area', id);
    navigate(`/projects?${params}`, { replace: true, preventScrollReset: true });
  }
  return (
    <div className="ops-page project-journey project-compact">
      <Helmet>
        <title>Our Masjid Project | Jamatia Islamic Centre</title>
      </Helmet>
      <header className="project-compact-heading jic-atmosphere-host">
        <div>
          <p className="ops-eyebrow">Built together. A shared future.</p>
          <h1>Our masjid project.</h1>
          <p>Explore our spaces, follow their progress and help shape what comes next.</p>
        </div>
        <button
          type="button"
          className="project-centre-photo"
          aria-label="View Jamatia Islamic Centre from above"
          onClick={() =>
            setImage({
              url: '/optimized/jic-about-760.webp',
              title: 'Jamatia Islamic Centre',
              alt: 'Jamatia Islamic Centre viewed from above at sunset',
            })
          }
        >
          <img src="/optimized/jic-about-760.webp" alt="Jamatia Islamic Centre from above" />
        </button>
        <PageAtmosphere pagePath="/projects" />
      </header>
      {stages.length > 0 ? (
        <div className="project-building-explorer" id="project-stages">
          <div className="project-explorer-toolbar">
            <div className="project-area-select">
              <label htmlFor="project-area-choice">Floor or area</label>
              <select
                id="project-area-choice"
                value={selected.id}
                onChange={(event) => choose(event.target.value)}
              >
                {stages.map((stage) => (
                  <option key={stage.id} value={stage.id}>
                    {stage.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="project-summary">
              {published.length
                ? `${complete} of ${published.length} areas with published progress marked complete`
                : 'Explore the spaces that bring our community together.'}
            </div>
            {can('content') && (
              <Link className="ops-text-link project-edit-link" to="/admin?section=projects">
                Edit project areas
              </Link>
            )}
          </div>
          <nav className="project-area-tabs" aria-label="Project areas">
            {stages.map((stage) => (
              <button
                type="button"
                key={stage.id}
                aria-pressed={selected.id === stage.id}
                aria-controls={`stage-${stage.id}`}
                onClick={() => choose(stage.id)}
              >
                {stage.status === 'completed' ? (
                  <Check size={17} aria-hidden="true" />
                ) : (
                  <JicTopicIcon topic={pageTopic(`/projects/${stage.id}`) || 'project'} size={28} />
                )}
                <span>{stage.title}</span>
              </button>
            ))}
          </nav>
          {stages.map((stage) => (
            <AreaWorkspace
              key={stage.id}
              stage={stage}
              active={selected.id === stage.id}
              showPrayerHall={stage.id === 'main-prayer-hall' && prayerHallVisible}
              onImage={setImage}
            />
          ))}
        </div>
      ) : (
        <div className="ops-empty">
          <h2>Project updates</h2>
          <p>Contact the centre for the latest information about the works.</p>
        </div>
      )}
      <div className="project-footer-actions">
        <p>One centre. Many ways to make a difference.</p>
        <div>
          {isPageVisible(getContent, '/donate') && (
            <Link className="ops-secondary" to="/donate">
              <Heart size={17} /> Support JIC
            </Link>
          )}
          <Link className="ops-text-link" to={`/forms/${projectSupportForm(selected?.id)}`}>
            Ask about {selected?.title || 'supporting JIC'}
          </Link>
        </div>
      </div>
      {image && <ImageViewer image={image} onClose={() => setImage(null)} />}
    </div>
  );
}
