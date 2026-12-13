import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Download,
  Lock,
  MapPin,
  RotateCcw,
  Settings,
  Share2,
  Sparkles,
  Sunrise,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useContent } from '@/context/ContentContext';
import { usePublicPrayerTimes } from '@/context/PrayerTimesContext';
import { displayTime } from '@/lib/timetable';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import { PageAtmosphere } from '@/components/HeroAtmosphere';
import {
  FAJR_BADGES,
  FAJR_CLUB_CONFIG_KEY,
  FAJR_CLUB_INVITE_PATH,
  FAJR_CLUB_NAME,
  FAJR_CLUB_PATH,
  FAJR_LESSONS,
  earnedFajrBadges,
  fajrDateLabel,
  nextFajrTimes,
  readFajrClubConfig,
  visibleFajrEvent,
} from './model';
import { BadgeArt, DawnArt, downloadFajrBadge, shareFajrBadge } from './FajrArt';
import FajrAttendance from './FajrAttendance';
import FajrInvitation, { FAJR_POSTER_ALT, FAJR_POSTER_PATH } from './FajrInvitation';
import './fajr-club.css';

export function FajrJourney({ controller }) {
  const { progress, today, update, storageError } = controller;
  const accountStorage = controller.storageKind === 'account';
  const [resetOpen, setResetOpen] = useState(false);
  const completed = progress.days.includes(today);
  const count = progress.days.length;
  const reached = count >= progress.goal;
  return (
    <section
      id="fajr-journey"
      className="fajr-journey fajr-section"
      aria-labelledby="fajr-journey-title"
    >
      <div className="fajr-section-heading">
        <div>
          <p className="fajr-eyebrow">{FAJR_CLUB_NAME} · MY PROGRESS</p>
          <h2 id="fajr-journey-title">Personal learning</h2>
        </div>
        <p>
          Save your daily learning progress.
        </p>
      </div>
      <div className="fajr-journey-panel">
        <div className="fajr-journey-summary">
          <div
            className="fajr-progress-orbit"
            role="img"
            aria-label={`${Math.min(count, progress.goal)} of ${progress.goal} daily steps saved`}
          >
            <svg viewBox="0 0 200 200" aria-hidden="true">
              <circle cx="100" cy="100" r="87" className="fajr-orbit-track" />
              <circle
                cx="100"
                cy="100"
                r="87"
                className="fajr-orbit-fill"
                pathLength="100"
                strokeDasharray={`${Math.min(100, (count / progress.goal) * 100)} 100`}
              />
            </svg>
            <span>
              <strong>
                {Math.min(count, progress.goal)}
                <small> / {progress.goal}</small>
              </strong>
              <em>learning days</em>
            </span>
          </div>
          <div className="fajr-goal-picker" role="group" aria-label="Choose your journey goal">
            {[7, 14].map((goal) => (
              <button
                key={goal}
                type="button"
                aria-pressed={progress.goal === goal}
                onClick={() => update({ type: 'goal', goal })}
              >
                {goal} days
              </button>
            ))}
          </div>
          <small>Learning goal</small>
        </div>
        <div className="fajr-journey-body">
          <div className="fajr-journey-title">
            <span className="fajr-soft-icon">
              <Sunrise size={23} />
            </span>
            <div>
              <span>{fajrDateLabel(today)}</span>
              <h3>
                {reached
                  ? 'Goal complete'
                  : completed
                    ? 'Today’s progress saved'
                    : 'Today’s learning'}
              </h3>
            </div>
          </div>
          <p>
            {reached
              ? 'Choose a longer goal or start again.'
              : 'Read a learning card, then save your progress.'}
          </p>
          <ol className="fajr-step-path" aria-label="Journey progress">
            {Array.from({ length: progress.goal }, (_, index) => (
              <li key={index} className={index < count ? 'is-complete' : ''}>
                <span
                  aria-label={`Step ${index + 1}${index < count ? ', complete' : ', still to come'}`}
                >
                  {index < count ? <Check size={19} aria-hidden="true" /> : index + 1}
                </span>
              </li>
            ))}
          </ol>
          <div className="fajr-step-actions">
            <button
              className="fajr-button"
              type="button"
              onClick={() => update({ type: 'step' })}
              disabled={completed}
            >
              {completed ? (
                <>
                  <Check size={19} />
                  Today’s progress saved
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  Save today’s progress
                </>
              )}
            </button>
            {completed && (
              <button
                type="button"
                className="fajr-text-button"
                onClick={() => update({ type: 'undo' })}
              >
                Undo today
              </button>
            )}
            {reached && progress.goal === 7 && (
              <button
                type="button"
                className="fajr-text-button"
                onClick={() => update({ type: 'goal', goal: 14 })}
              >
                Continue to 14 <ArrowRight size={16} />
              </button>
            )}
          </div>
          <p className="fajr-private-note">
            <Lock size={14} aria-hidden="true" />
            {controller.storageLabel ||
              (accountStorage
                ? 'Saved privately to this selected profile.'
                : 'Saved on this browser.')}
          </p>
          {storageError && (
            <p className="fajr-feedback" role="status">
              {storageError}
            </p>
          )}
          <details className="fajr-device-details">
            <summary>About your progress</summary>
            <p>
              One step can be saved per London calendar day. This is encouragement for learning and
              reflection, not a record or judgement of your prayers.{' '}
              {accountStorage
                ? 'Your progress belongs to the selected profile and is not shown publicly.'
                : 'Clearing browser data removes it. On a shared device, everyone uses the same journey.'}
            </p>
            {!resetOpen ? (
              <button type="button" className="fajr-text-button" onClick={() => setResetOpen(true)}>
                <RotateCcw size={15} />
                {accountStorage ? 'Clear this profile’s journey' : 'Clear this browser’s journey'}
              </button>
            ) : (
              <div className="fajr-reset-confirm">
                <p>
                  Clear the saved steps and badges{' '}
                  {accountStorage ? 'for this profile' : 'on this browser'}?
                </p>
                <button
                  type="button"
                  className="fajr-text-button"
                  onClick={() => {
                    update({ type: 'reset' });
                    setResetOpen(false);
                  }}
                >
                  Yes, clear my journey
                </button>
                <button
                  type="button"
                  className="fajr-text-button"
                  onClick={() => setResetOpen(false)}
                >
                  Keep my progress
                </button>
              </div>
            )}
          </details>
        </div>
      </div>
    </section>
  );
}

export function FajrLearning({ controller }) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const lesson = FAJR_LESSONS[index];
  const selected = answers[lesson.id];
  const correct = selected === lesson.answer;
  return (
    <section
      id="fajr-learn"
      className="fajr-section fajr-learning"
      aria-labelledby="fajr-learning-title"
    >
      <div className="fajr-section-heading">
        <div>
          <p className="fajr-eyebrow">A MINUTE TO GROW</p>
          <h2 id="fajr-learning-title">
            A little light
            <br />
            for your mind.
          </h2>
        </div>
        <p>Read together. Ask a question. Let one small idea stay with you through the day.</p>
      </div>
      <div className="fajr-learning-card">
        <div className="fajr-lesson-copy">
          <span className="fajr-lesson-number">
            0{index + 1} <span>/ 0{FAJR_LESSONS.length}</span>
          </span>
          <p className="fajr-eyebrow">{lesson.kicker}</p>
          <h3>{lesson.title}</h3>
          <p>{lesson.text}</p>
          <a href={lesson.source} target="_blank" rel="noopener noreferrer">
            {lesson.sourceLabel}
            <ArrowRight size={16} />
          </a>
        </div>
        <div className="fajr-lesson-question">
          <span className="fajr-soft-icon">
            <BookOpen size={22} />
          </span>
          <h4>{lesson.question}</h4>
          <div className="fajr-answer-options" role="group" aria-label={lesson.question}>
            {lesson.choices.map((choice, answer) => (
              <button
                type="button"
                key={choice}
                aria-pressed={selected === answer}
                className={selected === answer ? (correct ? 'is-correct' : 'is-try-again') : ''}
                onClick={() => {
                  setAnswers((current) => ({ ...current, [lesson.id]: answer }));
                  if (answer === lesson.answer) controller.update({ type: 'learn', id: lesson.id });
                }}
              >
                {choice}
                {selected === answer && correct && <Check size={18} />}
              </button>
            ))}
          </div>
          <div className="fajr-answer-feedback" role="status">
            {selected === undefined
              ? 'Choose an answer, then explore the meaning together.'
              : correct
                ? lesson.explanation
                : 'Have another look at the reminder. You can try again.'}
          </div>
          <button
            type="button"
            className="fajr-text-button"
            onClick={() => setIndex((value) => (value + 1) % FAJR_LESSONS.length)}
          >
            {index === FAJR_LESSONS.length - 1 ? 'Back to the first reminder' : 'Next reminder'}
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
    </section>
  );
}

export function FajrBadges({ controller }) {
  const earned = earnedFajrBadges(controller.progress).map((badge) => badge.id);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const share = async (id) => {
    if (busy) return;
    setBusy(id);
    setMessage('');
    try {
      setMessage(await shareFajrBadge(id));
    } catch {
      setMessage('Sharing is unavailable. Use Download to keep your badge.');
    } finally {
      setBusy('');
    }
  };
  return (
    <section
      id="fajr-badges"
      className="fajr-section fajr-badges"
      aria-labelledby="fajr-badges-title"
    >
      <div className="fajr-section-heading">
        <div>
          <p className="fajr-eyebrow">PERSONAL LEARNING</p>
          <h2 id="fajr-badges-title">Learning badges</h2>
        </div>
        <p>Badges for your saved learning steps.</p>
      </div>
      <div className="fajr-badge-grid">
        {FAJR_BADGES.map((badge) => {
          const unlocked = earned.includes(badge.id);
          return (
            <article key={badge.id} className={`fajr-badge-card${unlocked ? ' is-earned' : ''}`}>
              <div className="fajr-badge-picture">
                <BadgeArt id={badge.id} />
                <span className="fajr-badge-state">
                  {unlocked ? (
                    <>
                      <Check size={13} />
                      Unlocked
                    </>
                  ) : (
                    <>
                      <Lock size={12} />
                      Still to discover
                    </>
                  )}
                </span>
              </div>
              <h3>{badge.title}</h3>
              <p>{badge.detail}</p>
              {unlocked ? (
                <div className="fajr-badge-actions">
                  <button
                    type="button"
                    aria-label={`Download ${badge.title} badge`}
                    onClick={() => downloadFajrBadge(badge.id)}
                  >
                    <Download size={16} />
                    Keep
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    aria-label={`Share ${badge.title} badge`}
                    onClick={() => share(badge.id)}
                  >
                    <Share2 size={16} />
                    {busy === badge.id ? 'Preparing…' : 'Share'}
                  </button>
                </div>
              ) : (
                <span className="fajr-badge-patience">Not yet earned</span>
              )}
            </article>
          );
        })}
      </div>
      <p className="fajr-share-feedback" role="status">
        {message}
      </p>
    </section>
  );
}

function PublicFajrInvitation({ config, event, prayers, registrationUrl }) {
  const [showShare, setShowShare] = useState(false);
  const firstDate = event?.startDate;
  const lastDate = event?.endDate;
  const isDateRange = Boolean(lastDate && lastDate !== firstDate);
  // Use the published row for the event date, never today's Jama’ah or the prayer start.
  const eventPrayer = firstDate && !isDateRange
    ? prayers.monthlyPrayerTimes?.find((row) => row.d_date === firstDate)
    : null;
  const jamaah = displayTime(eventPrayer?.fajr_jamah);
  const joinLabel = event?.registrationUrl
    ? event.registrationLabel
    : event
      ? 'Joining enquiry'
      : 'Register interest';
  return (
    <div className="fajr-club-page">
      <section className="fajr-public-invite" aria-labelledby="fajr-invite-heading">
        <div className="fajr-invite-essentials">
          <p className="fajr-eyebrow">School-holiday Fajr mornings</p>
          <h1 id="fajr-invite-heading">{config.title}</h1>
          <p className="fajr-invite-venue">
            <MapPin size={18} aria-hidden="true" />
            {event?.venue || 'Jamatia Islamic Centre · Sparkhill'}
          </p>
          <dl className="fajr-invite-facts">
            <div>
              <dt>{isDateRange ? 'Club date window' : 'Club morning'}</dt>
              <dd>
                {firstDate ? (
                  <>
                    <time dateTime={firstDate}>
                      {fajrDateLabel(firstDate, { weekday: isDateRange ? undefined : 'long' })}
                    </time>
                    {isDateRange && (
                      <>
                        {' to '}
                        <time dateTime={lastDate}>{fajrDateLabel(lastDate)}</time>
                      </>
                    )}
                  </>
                ) : (
                  'Dates to be confirmed'
                )}
              </dd>
            </div>
            {event && (
              <div>
                <dt>Fajr Jama’ah</dt>
                <dd>
                  {jamaah !== '—' ? (
                    jamaah
                  ) : (
                    <Link to="/prayer-times/monthly">Check Fajr times for your date</Link>
                  )}
                </dd>
              </div>
            )}
          </dl>
          <ul className="fajr-invite-family">
            <li>{config.familyNote}</li>
            <li>{event ? config.breakfastText : 'Children’s breakfast on club mornings.'}</li>
          </ul>
          <div className="fajr-invite-page-actions">
            <a
              className="fajr-button fajr-button-gold"
              href={registrationUrl}
              {...(registrationUrl.startsWith('https:')
                ? { target: '_blank', rel: 'noopener noreferrer' }
                : {})}
            >
              {joinLabel}
              <ArrowRight size={17} aria-hidden="true" />
            </a>
            <button
              className="fajr-button fajr-button-ghost"
              type="button"
              onClick={() => setShowShare(true)}
            >
              <Share2 size={17} aria-hidden="true" />
              Share invitation
            </button>
          </div>
          {event && (
            <div className="fajr-invite-published">
              <h2>{event.title}</h2>
              <p>{event.details}</p>
            </div>
          )}
          <Link className="fajr-invite-club-link" to={FAJR_CLUB_PATH}>
            Full Fajr Club page <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
        <img
          className="fajr-invite-page-poster"
          src={FAJR_POSTER_PATH}
          alt={FAJR_POSTER_ALT}
          width="1200"
          height="630"
        />
      </section>
      {showShare && <FajrInvitation onClose={() => setShowShare(false)} />}
    </div>
  );
}

export default function FajrClubPage() {
  const { getContent } = useContent();
  const { can } = useAuth();
  const config = readFajrClubConfig(getContent(FAJR_CLUB_CONFIG_KEY, ''));
  const prayers = usePublicPrayerTimes();
  const times = nextFajrTimes(prayers.todaysTimes, prayers.tomorrowsTimes, prayers.currentDate);
  const event = visibleFajrEvent(config);
  const supportUrl = config.supportUrl || '/forms/fajr-breakfast-support';
  const registrationUrl = event?.registrationUrl || '/forms/fajr-club-registration';
  const location = useLocation();
  const [showInvite, setShowInvite] = useState(
    new URLSearchParams(location.search).get('invite') === '1',
  );
  if (location.pathname.replace(/\/+$/, '') === FAJR_CLUB_INVITE_PATH) {
    return (
      <PublicFajrInvitation
        config={config}
        event={event}
        prayers={prayers}
        registrationUrl={registrationUrl}
      />
    );
  }
  return (
    <div className="fajr-club-page">
      <section className="fajr-hero jic-atmosphere-host" aria-labelledby="fajr-title">
        <div className="fajr-hero-top">
          <span className="fajr-eyebrow">
            <JicTopicIcon topic="fajr" size={28} />
            JIC · {FAJR_CLUB_NAME}
          </span>
          {can('content') && (
            <Link to="/admin?section=fajr_club" className="fajr-manage">
              <Settings size={15} />
              Manage page
            </Link>
          )}
        </div>
        <div className="fajr-hero-grid">
          <div className="fajr-hero-copy">
            <span className="fajr-hero-arabic" lang="ar" dir="rtl">
              رِجَالُ الْفَجْرِ
            </span>
            <h1 id="fajr-title">{config.title}</h1>
            <span className="fajr-hero-translation">Men of Fajr</span>
            <p>{config.introduction}</p>
            <div className="fajr-hero-actions">
              <a className="fajr-button fajr-button-gold" href={registrationUrl}>
                Join us
                <ArrowRight size={17} aria-hidden="true" />
              </a>
              <button
                className="fajr-button fajr-button-ghost"
                type="button"
                onClick={() => setShowInvite(true)}
              >
                <Share2 size={17} />
                Invite someone
              </button>
            </div>
            <div className="fajr-hero-links">
              <a href="#fajr-times">
                Fajr times <ArrowRight size={15} aria-hidden="true" />
              </a>
            </div>
          </div>
          <div className="fajr-hero-art">
            <DawnArt />
          </div>
        </div>
        <div
          id="fajr-times"
          tabIndex={-1}
          className="fajr-times-bar"
          aria-label="Fajr prayer times"
        >
          <div className="fajr-times-intro">
            <Sunrise size={26} />
            <span>
              <strong>{times.label}</strong>
            </span>
          </div>
          {[
            ['Begins', times.row?.fajr_begins || times.row?.fajr],
            ['Jama’ah', times.row?.fajr_jamah || times.row?.jamaah_fajr],
            ['Sunrise', times.row?.sunrise],
          ].map(([label, value]) => (
            <div className="fajr-time" key={label}>
              <span>{label}</span>
              <strong>{prayers.isLoadingPrayerTimes ? '…' : displayTime(value)}</strong>
            </div>
          ))}
          <Link to="/prayer-times" className="fajr-times-link">
            Full timetable
            <ArrowRight size={17} />
          </Link>
          {!prayers.isLoadingPrayerTimes && (!times.row || prayers.error) && (
            <p className="fajr-times-unavailable">
              Fajr times are not available here right now. Please check with the masjid.
            </p>
          )}
        </div>
        <PageAtmosphere pagePath={FAJR_CLUB_PATH} />
      </section>
      <div className="fajr-page-body">
        <section
          className="fajr-section fajr-together fajr-holiday-mornings"
          aria-labelledby="fajr-holiday-title"
        >
          <div className="fajr-together-copy">
            <span className="fajr-soft-icon">
              <JicTopicIcon topic="community" size={33} />
            </span>

            <h2 id="fajr-holiday-title">{config.communityTitle}</h2>
            <p>{config.communityText}</p>
            <ol className="fajr-holiday-steps" aria-label="A club morning">
              <li>
                <span aria-hidden="true">
                  <JicTopicIcon topic="community" size={34} />
                </span>
                <div>
                  <h3>Come as a family</h3>
                  <p>A parent or guardian stays with each child.</p>
                </div>
              </li>
              <li>
                <span aria-hidden="true">
                  <JicTopicIcon topic="worship" size={34} />
                </span>
                <div>
                  <h3>Pray Fajr</h3>
                  <p>Pray with the jama’ah.</p>
                </div>
              </li>
              <li>
                <span aria-hidden="true">
                  <JicTopicIcon topic="fajr" size={34} />
                </span>
                <div>
                  <h3>Stay for breakfast</h3>
                  <p>Breakfast for the children.</p>
                </div>
              </li>
            </ol>
          </div>
          <div
            id="fajr-mornings"
            tabIndex={-1}
            className="fajr-community-card fajr-holiday-dates"
            role="region"
            aria-labelledby="fajr-dates-title"
          >
            {event ? (
              <>
                <span className="fajr-eyebrow">CONFIRMED HOLIDAY DATES</span>
                <h3 id="fajr-dates-title">{event.title}</h3>
                <p className="fajr-event-date">
                  <time dateTime={event.startDate}>{fajrDateLabel(event.startDate)}</time>
                  {event.endDate && event.endDate !== event.startDate && (
                    <>
                      {' – '}
                      <time dateTime={event.endDate}>{fajrDateLabel(event.endDate)}</time>
                    </>
                  )}
                </p>
                <p className="fajr-event-venue">
                  <MapPin size={17} aria-hidden="true" />
                  {event.venue}
                </p>
                <p className="fajr-event-details">{event.details}</p>
                <a
                  className="fajr-button"
                  href={registrationUrl}
                  {...(registrationUrl.startsWith('https:')
                    ? { target: '_blank', rel: 'noopener noreferrer' }
                    : {})}
                >
                  {event.registrationUrl ? event.registrationLabel : 'Joining enquiry'}
                  <ArrowRight size={17} aria-hidden="true" />
                </a>
              </>
            ) : (
              <>
                <span className="fajr-eyebrow">NEXT SCHOOL HOLIDAYS</span>
                <h3 id="fajr-dates-title">Dates to be confirmed</h3>
                <p>
                  The next {FAJR_CLUB_NAME} mornings will appear here once the dates are confirmed.
                </p>

                <Link className="fajr-button" to="/forms/fajr-club-registration">
                  Register interest <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </>
            )}
          </div>
        </section>
        <section
          id="fajr-breakfast"
          className="fajr-holiday-breakfast"
          aria-labelledby="fajr-breakfast-title"
        >
          <div className="fajr-holiday-breakfast-copy">
            <JicTopicIcon className="fajr-breakfast-symbol" topic="fajr" variant="arch" size={68} />

            <h2 id="fajr-breakfast-title">Children’s breakfast</h2>
            <p>{config.breakfastText}</p>
          </div>
          <div id="fajr-support" className="fajr-holiday-support">
            <JicTopicIcon topic="giving" size={38} />
            <h3>Support breakfast</h3>
            <p>{config.supportText}</p>
            <a
              className="fajr-text-button"
              href={supportUrl}
              {...(supportUrl.startsWith('https:')
                ? { target: '_blank', rel: 'noopener noreferrer' }
                : {})}
            >
              Support breakfast
              <ArrowRight size={17} aria-hidden="true" />
            </a>
          </div>
        </section>
        <FajrAttendance />
      </div>
      {showInvite && <FajrInvitation onClose={() => setShowInvite(false)} />}
    </div>
  );
}
