import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Download,
  Heart,
  Lock,
  MapPin,
  RotateCcw,
  Settings,
  Share2,
  Sparkles,
  Sunrise,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useContent } from '@/context/ContentContext';
import { usePublicPrayerTimes } from '@/context/PrayerTimesContext';
import { displayTime } from '@/lib/timetable';
import {
  FAJR_BADGES,
  FAJR_CLUB_CONFIG_KEY,
  FAJR_CLUB_PATH,
  FAJR_LESSONS,
  earnedFajrBadges,
  fajrDateLabel,
  nextFajrTimes,
  readFajrClubConfig,
  visibleFajrEvent,
} from './model';
import useFajrProgress from './useFajrProgress';
import { BadgeArt, DawnArt, downloadFajrBadge, shareFajrBadge } from './FajrArt';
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
          <p className="fajr-eyebrow">YOUR FAJR JOURNEY</p>
          <h2 id="fajr-journey-title">
            Start a habit.
            <br />
            Keep coming back.
          </h2>
        </div>
        <p>
          Take a moment to learn, reflect or plan your morning. Save one little step each day you
          return. A missed day never takes away your progress.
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
              <em>little steps</em>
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
          <small>A gentle goal. Go at your own pace.</small>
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
                  ? 'Look how far you’ve come.'
                  : completed
                    ? 'A little light added today.'
                    : 'What will your little step be?'}
              </h3>
            </div>
          </div>
          <p>
            {reached
              ? 'Your steps are yours to keep. Keep learning, choose a longer goal, or begin again whenever it feels right.'
              : 'Read a reminder below, practise with someone at home, or choose one kind thing to do today.'}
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
                  Today’s step saved
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  Save today’s little step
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
                : 'Saved on this browser. No names, attendance record or public leaderboard.')}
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
          <p className="fajr-eyebrow">LITTLE MOMENTS, WORTH KEEPING</p>
          <h2 id="fajr-badges-title">Your collection of light.</h2>
        </div>
        <p>
          A little encouragement for your journey. Unlock a badge, keep it, or share it with someone
          who cheers you on.
        </p>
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
                <span className="fajr-badge-patience">One little step at a time.</span>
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

export default function FajrClubPage() {
  const { getContent } = useContent();
  const { can, user, loading: accountLoading } = useAuth();
  const config = readFajrClubConfig(getContent(FAJR_CLUB_CONFIG_KEY, ''));
  const controller = useFajrProgress(config.defaultGoal);
  const prayers = usePublicPrayerTimes();
  const times = nextFajrTimes(prayers.todaysTimes, prayers.tomorrowsTimes, prayers.currentDate);
  const event = visibleFajrEvent(config, controller.today);
  const [shareMessage, setShareMessage] = useState('');
  const [showLink, setShowLink] = useState(false);
  const pageUrl = `${window.location.origin}${FAJR_CLUB_PATH}`;
  const sharePage = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Fajr Club · Jamatia Islamic Centre',
          text: 'A little learning and a brighter start together.',
          url: pageUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(pageUrl);
      setShareMessage('Fajr Club link copied.');
    } catch (error) {
      if (error?.name !== 'AbortError') {
        setShowLink(true);
        setShareMessage('Copy the link below to invite someone.');
      }
    }
  };
  return (
    <div className="fajr-club-page">
      <section className="fajr-hero" aria-labelledby="fajr-title">
        <div className="fajr-hero-top">
          <span className="fajr-eyebrow">
            <Sunrise size={19} />
            JIC · FAJR CLUB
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
            <span className="fajr-hero-tag">ONE DAWN. ONE COMMUNITY.</span>
            <h1 id="fajr-title">{config.title}</h1>
            <p>{config.introduction}</p>
            <div className="fajr-hero-actions">
              {config.showJourney && (
                <a className="fajr-button fajr-button-gold" href="#fajr-journey">
                  {controller.progress.days.length ? 'Continue my journey' : 'Start my journey'}
                </a>
              )}
              <button className="fajr-button fajr-button-ghost" type="button" onClick={sharePage}>
                <Share2 size={17} />
                Invite someone
              </button>
            </div>
            <div className="fajr-hero-links">
              <a href="#fajr-times">
                Fajr times <ArrowRight size={15} aria-hidden="true" />
              </a>
              {!accountLoading && config.showJourney && (
                <Link to="/portal?view=fajr">
                  {user ? 'My JIC & family journeys' : 'Request an account or sign in'}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              )}
            </div>
            <p className="fajr-hero-footnote">Friends, families and a place in the congregation.</p>
            <p className="fajr-share-feedback" role="status">
              {shareMessage}
            </p>
            {showLink && (
              <label className="fajr-copy-link">
                Fajr Club link
                <input readOnly value={pageUrl} onFocus={(event) => event.target.select()} />
              </label>
            )}
          </div>
          <div className="fajr-hero-art">
            <DawnArt />
            <span className="fajr-art-caption">FAJR AT JAMATIA ISLAMIC CENTRE</span>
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
              <small>From the masjid timetable</small>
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
      </section>
      <div className="fajr-page-body">
        <nav className="fajr-page-nav" aria-label="On this page">
          <a href="#fajr-times">Fajr times</a>
          {config.showJourney && <a href="#fajr-journey">My journey</a>}
          {config.showLearning && <a href="#fajr-learn">Learn a little</a>}
          {config.showBadges && <a href="#fajr-badges">My badges</a>}
          <a href="#fajr-together">Come together</a>
        </nav>
        <fieldset className="fajr-journey-fieldset" disabled={controller.disabled}>
          {config.showJourney && <FajrJourney controller={controller} />}
          {config.showLearning && <FajrLearning controller={controller} />}
        </fieldset>
        {controller.storageError && controller.refresh && (
          <button type="button" className="fajr-text-button" onClick={controller.refresh}>
            Refresh my saved progress
          </button>
        )}
        {!accountLoading && config.showJourney && (
          <div className="fajr-account-next">
            <Lock size={18} aria-hidden="true" />
            <p>
              {user
                ? 'Your journey is linked to your JIC account. Manage your own progress and linked family profiles in My JIC.'
                : 'Trying the journey here? Steps stay on this browser. Request a JIC account for a separate, private journey you can return to on another device after approval.'}
            </p>
            <Link to="/portal?view=fajr" className="fajr-text-button">
              {user ? 'Open My JIC' : 'Request account / sign in'}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        )}
        <section className="fajr-call-to-prayer" aria-labelledby="fajr-prayer-call">
          <div>
            <p className="fajr-eyebrow">BEGIN WITH PRAYER</p>
            <h2 id="fajr-prayer-call">There’s a place for you in the row.</h2>
            <p>
              Check the jama’ah time above, arrange to come with someone and arrive ready for
              prayer. Children are welcome with a parent or guardian.
            </p>
          </div>
          <div>
            <p>The dawn recitation is described as witnessed in Qur’an 17:78.</p>
            <a href="/worship/quran?surah=17&ayah=78">Read the verse</a>
            <p>Sahih Muslim 656a describes the great reward of Isha and Fajr in congregation.</p>
            <a href="https://sunnah.com/muslim:656a" target="_blank" rel="noopener noreferrer">
              Read the hadith
            </a>
          </div>
        </section>
        {config.showBadges && <FajrBadges controller={controller} />}
        <section
          id="fajr-together"
          className="fajr-section fajr-together"
          aria-labelledby="fajr-together-title"
        >
          <div className="fajr-together-copy">
            <span className="fajr-soft-icon">
              <Users size={25} />
            </span>
            <p className="fajr-eyebrow">FAMILY. FRIENDSHIP. COMMUNITY.</p>
            <h2 id="fajr-together-title">{config.communityTitle}</h2>
            <p>{config.communityText}</p>
            <p className="fajr-family-note">
              <Heart size={17} />
              {config.familyNote}
            </p>
            <Link to="/contact" className="fajr-text-button">
              Speak to the JIC team
              <ArrowRight size={17} />
            </Link>
          </div>
          <div className="fajr-community-card">
            {event ? (
              <>
                <span className="fajr-eyebrow">AT THE MASJID</span>
                <h3>{event.title}</h3>
                <p className="fajr-event-date">
                  {fajrDateLabel(event.startDate)}
                  {event.endDate &&
                    event.endDate !== event.startDate &&
                    ` – ${fajrDateLabel(event.endDate)}`}
                </p>
                <p className="fajr-event-venue">
                  <MapPin size={17} />
                  {event.venue}
                </p>
                <p className="fajr-event-details">{event.details}</p>
                {event.registrationUrl && (
                  <a
                    className="fajr-button"
                    href={event.registrationUrl}
                    {...(event.registrationUrl.startsWith('https:')
                      ? { target: '_blank', rel: 'noopener noreferrer' }
                      : {})}
                  >
                    {event.registrationLabel}
                    <ArrowRight size={17} />
                  </a>
                )}
              </>
            ) : (
              <>
                <span className="fajr-eyebrow">MAKE A SIMPLE PLAN</span>
                <h3>
                  Tomorrow starts
                  <br />
                  this evening.
                </h3>
                <ol>
                  <li>
                    <span>01</span>Check the Fajr time together.
                  </li>
                  <li>
                    <span>02</span>Choose a calm bedtime and prepare what you need.
                  </li>
                  <li>
                    <span>03</span>Begin gently. Help each other along.
                  </li>
                </ol>
                <p>Organised Fajr Club session details will appear here when confirmed.</p>
                <Link to="/prayer-times" className="fajr-text-button">
                  Plan with the prayer timetable
                  <ArrowRight size={17} />
                </Link>
              </>
            )}
          </div>
        </section>
        <p className="fajr-closing">
          <Sunrise size={18} />
          See you at Fajr.
        </p>
      </div>
    </div>
  );
}
