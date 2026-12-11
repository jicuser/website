import React, { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  Clock3,
  Heart,
  MapPin,
  Moon,
  Printer,
  Share2,
  Sun,
} from 'lucide-react';
import { useContent } from '@/context/ContentContext';
import { isPageVisible } from '@/lib/pageVisibility';
import PageMetadata from '@/components/shell/PageMetadata';
import { PageAtmosphere } from '@/components/HeroAtmosphere';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import useDisplayClock from '@/hooks/useDisplayClock';
import { fullDate, seasonDays } from '@/lib/bookingCalendar';
import { displayTime } from '@/lib/timetable';
import { printTable } from '@/lib/printTable';
import { PRAYER_SPACE_CONFIG_KEY, readPrayerSpaceConfig } from '@/features/prayer-spaces/model';
import { RAMADAN_KINDS, RAMADAN_PATHS, ramadanOpen } from './model';
import {
  readRamadanProgramme,
  ramadanClockInstant,
  ramadanCountdown,
  ramadanCountdownParts,
  ramadanLondonDate,
} from './programme';
import useRamadanTimetable from './useRamadanTimetable';
import '@/styles/ramadan-hub.css';
import '@/styles/journey-design.css';

const QuranReadingPlan = lazy(() => import('@/components/worship/ConnectedQuranPlan'));
const sponsorshipIcons = { iftar: Moon, suhoor: Sun, daily: Heart };
const shortDate = (date) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

export default function RamadanHub({ state }) {
  const { getContent } = useContent();
  const now = useDisplayClock();
  const today = ramadanLondonDate(now);
  const season = state.data?.season;
  const programme = readRamadanProgramme(season?.programme);
  const days = useMemo(() => seasonDays(season), [season]);
  const timetable = useRamadanTimetable(days[0]?.date, days.at(-1)?.date);
  const [chosenDate, setChosenDate] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const [printError, setPrintError] = useState('');
  const table = useRef(null);
  const selectedDay =
    days.find((day) => day.date === chosenDate) ||
    days.find((day) => day.date === today) ||
    days[0];
  const selected = timetable.rows.find((row) => row.d_date === selectedDay?.date);
  const currentDay = days.find((day) => day.date === today);
  const ended = days.length > 0 && days.at(-1).date < today;
  const countdown = ramadanCountdown(season, programme, days, timetable.rows, now);
  const arrivalInstant =
    programme.iftar_arrival_minutes !== null &&
    selected &&
    ramadanClockInstant(selected.d_date, selected.maghrib_begins);
  const arrival = arrivalInstant
    ? new Date(arrivalInstant - programme.iftar_arrival_minutes * 60000).toLocaleTimeString(
        'en-GB',
        { timeZone: 'Europe/London', hour: 'numeric', minute: '2-digit', hour12: true },
      )
    : '';
  const choices = Object.entries(RAMADAN_KINDS).filter(
    ([kind]) =>
      Boolean(season) &&
      ramadanOpen(state.data, kind) &&
      isPageVisible(getContent, RAMADAN_PATHS[kind]),
  );
  const appeal = readPrayerSpaceConfig(getContent(PRAYER_SPACE_CONFIG_KEY, '{}'));
  const showAppeal =
    programme.prayer_space_enabled && isPageVisible(getContent, '/fund-a-prayer-space');
  const showPlan = programme.reading_plan_enabled && isPageVisible(getContent, '/worship/quran');
  async function share() {
    const url = `${window.location.origin}/ramadan`;
    try {
      if (navigator.share)
        await navigator.share({ title: 'Ramadan at Jamatia Islamic Centre', url });
      else {
        await navigator.clipboard.writeText(url);
        setShareMessage('Ramadan link copied.');
      }
    } catch (failure) {
      if (failure?.name !== 'AbortError') setShareMessage(`Share this page: ${url}`);
    }
  }
  return (
    <div className="ramadan-hub jic-journey">
      <PageMetadata
        title="Ramadan at JIC"
        description="Ramadan prayer times, Iftar arrangements, a daily Qur’an reading plan and ways to give at Jamatia Islamic Centre."
      />
      <section className="ramadan-hub-hero jic-journey-hero jic-atmosphere-host is-inverse">
        <div className="ramadan-hub-hero-copy">
          <p className="ramadan-hub-eyebrow jic-journey-kicker">
            <Moon size={16} aria-hidden="true" />
            Ramadan at Jamatia Islamic Centre
          </p>
          <h1>
            A month to
            <br />
            <em>reconnect.</em>
          </h1>
          <p>Make time for prayer. Share a meal. Return to the Qur’an, a little every day.</p>
          <div className="ramadan-hub-actions">
            <a href="#ramadan-times" className="ramadan-hub-button">
              Prayer times <ArrowRight size={17} />
            </a>
            {showPlan && (
              <a href="#ramadan-quran" className="ramadan-hub-text-link">
                Your reading plan <BookOpen size={17} />
              </a>
            )}
          </div>
        </div>
        <div className="ramadan-hub-countdown">
          <span className="ramadan-hub-star" aria-hidden="true">
            <JicTopicIcon topic="ramadan" size={48} className="is-inverse" />
          </span>
          <p>{season ? season.title : 'Preparing for Ramadan'}</p>
          {countdown ? (
            <>
              <h2>{countdown.label}</h2>
              <div
                className="ramadan-countdown-units"
                aria-label={`${countdown.label}: ${countdown.seconds} seconds`}
              >
                {ramadanCountdownParts(countdown.seconds).map((value, index) => (
                  <span key={index}>
                    <strong>{value}</strong>
                    <small>{['Days', 'Hours', 'Minutes', 'Seconds'][index]}</small>
                  </span>
                ))}
              </div>
              <span className="ramadan-countdown-note">
                {fullDate(countdown.date)} · Europe/London
              </span>
            </>
          ) : (
            <>
              <h2>
                {ended
                  ? 'Carry the good forward.'
                  : programme.dates_confirmed && currentDay
                    ? `${currentDay.number} Ramadan`
                    : 'One day at a time.'}
              </h2>
              <p className="ramadan-countdown-message">
                {state.loading && !season
                  ? 'Checking the centre’s Ramadan updates…'
                  : ended
                    ? 'Keep your reading, prayer and giving going throughout the year.'
                    : season && programme.dates_confirmed
                      ? `The first fasting day is ${fullDate(season.start_date)}. Daily countdowns appear when the timetable is available.`
                      : 'Confirmed dates and prayer times will appear here when announced by the centre.'}
              </p>
            </>
          )}
        </div>
        <PageAtmosphere pagePath="/ramadan" />
      </section>
      <nav className="ramadan-hub-nav jic-journey-switch" aria-label="Ramadan page">
        <a href="#ramadan-times">
          <Clock3 size={17} />
          Timetable
        </a>
        <a href="#ramadan-iftar">
          <MapPin size={17} />
          Iftar & prayer
        </a>
        {showPlan && (
          <a href="#ramadan-quran">
            <BookOpen size={17} />
            Qur’an plan
          </a>
        )}
        <a href="#ramadan-give">
          <Heart size={17} />
          Give together
        </a>
        <button type="button" onClick={share}>
          <Share2 size={17} />
          Share
        </button>
      </nav>
      {shareMessage && (
        <p className="ramadan-hub-feedback" role="status">
          {shareMessage}
        </p>
      )}
      {state.error && (
        <p className="ramadan-hub-feedback" role="alert">
          Ramadan updates could not be loaded.{' '}
          <button type="button" onClick={state.refresh}>
            Try again
          </button>
        </p>
      )}
      {programme.announcement && (
        <aside className="ramadan-hub-announcement jic-journey-panel">
          <CalendarDays size={21} aria-hidden="true" />
          <p>{programme.announcement}</p>
        </aside>
      )}
      <section
        className="ramadan-hub-section"
        id="ramadan-times"
        aria-labelledby="ramadan-times-title"
      >
        <div className="ramadan-hub-section-heading">
          <div>
            <p className="ramadan-hub-eyebrow">Your day, around prayer</p>
            <h2 id="ramadan-times-title">The Ramadan timetable.</h2>
          </div>
          {days.length > 0 && (
            <label className="ramadan-day-picker">
              View a day
              <select
                value={selectedDay?.date || ''}
                onChange={(event) => setChosenDate(event.target.value)}
              >
                {days.map((day) => (
                  <option value={day.date} key={day.date}>
                    {day.number} Ramadan · {shortDate(day.date)}
                    {day.date === today ? ' · Today' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {days.length > 0 && (
          <p className="ramadan-hub-subtitle">
            {ended ? 'Previous Ramadan · ' : ''}
            {fullDate(days[0].date)} – {fullDate(days.at(-1).date)}
            {!programme.dates_confirmed ? ' · Dates await confirmation' : ''}
          </p>
        )}
        {selectedDay && (
          <div className="ramadan-selected-day">
            <p aria-live="polite" aria-atomic="true">
              <strong>
                {selectedDay.date === today ? 'Today · ' : ''}
                {selectedDay.number} Ramadan
              </strong>
              <span>{fullDate(selectedDay.date)}</span>
            </p>
            {currentDay && selectedDay.date !== today && (
              <button type="button" onClick={() => setChosenDate('')}>
                Back to today <ArrowRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
        <div className="ramadan-day-times">
          {[
            ['Suhoor ends', 'Fajr begins', selected?.fajr_begins, Sun],
            ['Fajr jamaah', 'Congregation', selected?.fajr_jamah, Clock3],
            ['Iftar', 'Maghrib begins', selected?.maghrib_begins, Moon],
            ['Isha jamaah', 'Congregation', selected?.isha_jamah, Moon],
          ].map(([title, subtitle, time, Icon]) => (
            <article key={title} className={title === 'Iftar' ? undefined : 'jic-journey-panel'}>
              <Icon size={20} aria-hidden="true" />
              <span>{title}</span>
              <strong>{displayTime(time)}</strong>
              <small>{subtitle}</small>
            </article>
          ))}
        </div>
        {!selected && timetable.rows.length > 0 && !timetable.loading && (
          <p className="ramadan-hub-feedback" role="status">
            Times for this day have not been published. Choose another day or{' '}
            <Link to="/prayer-times">check the regular prayer timetable</Link>.
          </p>
        )}
        {timetable.error && (
          <p className="ramadan-hub-feedback" role="alert">
            {timetable.error}{' '}
            <button type="button" onClick={timetable.refresh}>
              Try again
            </button>
          </p>
        )}
        {!timetable.rows.length ? (
          <div className="ramadan-hub-empty jic-journey-panel">
            <CalendarDays size={26} aria-hidden="true" />
            <div>
              <h3>
                {timetable.loading ? 'Loading the timetable…' : 'Ramadan times are on their way.'}
              </h3>
              <p>
                The centre’s saved Ramadan times will appear here. You can view the regular prayer
                timetable now.
              </p>
            </div>
            <Link to="/prayer-times">
              Prayer times <ArrowRight size={16} />
            </Link>
          </div>
        ) : (
          <details className="ramadan-full-timetable jic-journey-panel">
            <summary>
              View the full Ramadan timetable <CalendarDays size={18} />
            </summary>
            <div className="ramadan-timetable-actions">
              <button
                type="button"
                onClick={() => {
                  try {
                    printTable(table.current, `${season.title} · Jamatia Islamic Centre`);
                    setPrintError('');
                  } catch (failure) {
                    setPrintError(failure.message);
                  }
                }}
              >
                <Printer size={16} />
                Print / save PDF
              </button>
              <Link to="/prayer-times/monthly#phone-wallpaper">
                All timetable downloads <ArrowRight size={16} />
              </Link>
            </div>
            {printError && <p role="alert">{printError}</p>}
            <div className="ramadan-timetable-scroll">
              <table ref={table}>
                <caption>
                  {season.title} · Europe/London
                  {!programme.dates_confirmed ? ' · Dates await confirmation' : ''}
                </caption>
                <thead>
                  <tr>
                    <th>Ramadan</th>
                    <th>Date</th>
                    <th>Suhoor ends / Fajr</th>
                    <th>Fajr jamaah</th>
                    <th>Dhuhr jamaah</th>
                    <th>Asr jamaah</th>
                    <th>Iftar / Maghrib</th>
                    <th>Isha jamaah</th>
                  </tr>
                </thead>
                <tbody>
                  {days.map((day) => {
                    const row = timetable.rows.find((entry) => entry.d_date === day.date);
                    return (
                      <tr key={day.date} data-today={day.date === today ? 'true' : undefined}>
                        <th scope="row">Day {day.number}</th>
                        <td>{shortDate(day.date)}</td>
                        {[
                          'fajr_begins',
                          'fajr_jamah',
                          'zuhr_jamah',
                          'asr_jamah',
                          'maghrib_begins',
                          'isha_jamah',
                        ].map((field) => (
                          <td key={field}>{displayTime(row?.[field])}</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p>
              Suhoor ends uses Fajr begins; Iftar uses Maghrib begins. A dash means the time has not
              been published.
            </p>
          </details>
        )}
      </section>
      <section
        className="ramadan-hub-section ramadan-visit-grid"
        id="ramadan-iftar"
        aria-label="Iftar and Taraweeh"
      >
        <article className="ramadan-visit-card jic-journey-panel">
          <p className="ramadan-hub-eyebrow">
            <MapPin size={17} />
            Come together
          </p>
          <h2>Iftar at the centre.</h2>
          <p className="ramadan-venue">
            {programme.iftar_location || 'Location and arrangements will be announced here.'}
          </p>
          {selected?.maghrib_begins && (
            <p className="ramadan-iftar-clock">
              Iftar {displayTime(selected.maghrib_begins)}
              <span>{selectedDay ? `${shortDate(selectedDay.date)} · ` : ''}Maghrib begins</span>
            </p>
          )}
          {arrival && programme.iftar_location && (
            <p className="ramadan-arrival">Please arrive by {arrival}.</p>
          )}
          <p className="ramadan-programme-text">
            {programme.iftar_details ||
              'Please contact the centre for attendance and access details.'}
          </p>
          <Link to="/contact" className="ramadan-hub-text-link">
            Plan your visit <ArrowRight size={16} />
          </Link>
        </article>
        <article className="ramadan-visit-card is-evening">
          <p className="ramadan-hub-eyebrow">
            <Moon size={17} />
            Prayer in community
          </p>
          <h2>Evenings of worship.</h2>
          <p className="ramadan-programme-text">
            {programme.taraweeh_details ||
              'Taraweeh and evening programme details will be shared here once confirmed.'}
          </p>
          <Link to="/prayer-times" className="ramadan-hub-text-link">
            Daily prayer times <ArrowRight size={16} />
          </Link>
        </article>
      </section>
      {showPlan && (
        <section className="ramadan-hub-section" id="ramadan-quran">
          <Suspense fallback={<p role="status">Opening your Qur’an reading plan…</p>}>
            <QuranReadingPlan
              seasonKey={season?.id || 'ramadan'}
              dayCount={season?.day_count || 30}
              currentDay={programme.dates_confirmed ? currentDay?.number || 1 : 1}
              title="Your daily Qur’an plan"
            />
          </Suspense>
        </section>
      )}
      <section
        className="ramadan-hub-section"
        id="ramadan-give"
        aria-labelledby="ramadan-give-title"
      >
        <div className="ramadan-hub-section-heading">
          <div>
            <p className="ramadan-hub-eyebrow">Family. Friends. Community.</p>
            <h2 id="ramadan-give-title">Let your giving grow.</h2>
          </div>
          <p>Share a meal today. Help create a place for generations to pray.</p>
        </div>
        <div className="ramadan-giving-grid">
          {choices.map(([kind, title]) => {
            const Icon = sponsorshipIcons[kind];
            return (
              <Link
                className="ramadan-giving-card jic-journey-panel"
                to={RAMADAN_PATHS[kind]}
                key={kind}
              >
                <Icon size={23} />
                <h3>{title}</h3>
                <p>
                  {kind === 'daily'
                    ? 'Choose days and make a regular contribution.'
                    : `Choose a day to help provide ${kind === 'iftar' ? 'an Iftar' : 'a Suhoor'} meal.`}
                </p>
                <span>
                  View sponsorships <ArrowRight size={17} />
                </span>
              </Link>
            );
          })}
          {showAppeal && (
            <Link className="ramadan-space-tile" to="/space">
              <div>
                <img src={appeal.page.heroImage} alt="" loading="lazy" />
                <span>
                  <Building2 size={17} />
                  Our shared masjid
                </span>
              </div>
              <section>
                <h3>Fund a Prayer Space.</h3>
                <p>Explore the hall, choose a space and contribute together.</p>
                <span>
                  See your contribution take shape <ArrowRight size={17} />
                </span>
              </section>
            </Link>
          )}
        </div>
        {!choices.length && !showAppeal && <p>The centre will share giving opportunities here.</p>}
      </section>
    </div>
  );
}
