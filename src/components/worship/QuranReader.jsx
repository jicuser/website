import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Link2,
  Loader2,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { QURAN_SURAHS } from '@/content/quranSurahs';
import { QURAN_JUZ } from '@/content/quranJuz';
import {
  fetchQuranSurah,
  findSurahs,
  getReaderStorage,
  loadQuranPreferences,
  QURAN_FALLBACK,
  saveQuranPreferences,
  validSavedVerse,
} from '@/lib/quranReader';
import {
  juzForVerse,
  loadQuranPlanProgress,
  parseQuranReaderLocation,
  QURAN_PLAN_EVENT,
  quranRangeLabel,
  saveQuranPlanProgress,
  normaliseQuranPlanProgress,
  updateQuranPlanProgress,
} from '@/lib/quranPlan';
import { useAuth } from '@/context/AuthContext';
import useMemberJourney from '@/features/portal/useMemberJourney';
import { canViewAccountFeature } from '@/features/access/accountExperience';
import ReadingControls from './ReadingControls';
import '@/styles/worship-readers.css';
import '@/styles/quran-reader.css';
import '@/styles/journey-design.css';
import '@/styles/journey-learning.css';

export default function QuranReader() {
  const auth = useAuth();
  const [preferences, setPreferences] = useState(() => loadQuranPreferences(getReaderStorage()));
  const [searchParams, setSearchParams] = useSearchParams();
  const person = searchParams.get('person') || 'self';
  const journey = useMemberJourney(person);
  const account = Boolean(auth.user);
  const accountProgress = account || auth.loading;
  const progressUnavailable =
    accountProgress &&
    (!canViewAccountFeature(auth, 'personal.quran') ||
      !journey.active ||
      journey.loading ||
      journey.saving ||
      Boolean(journey.error));
  const saved = account
    ? validSavedVerse(journey.data?.quran?.reader?.savedVerse)
    : auth.loading
      ? null
      : preferences.savedVerse;
  const location = useMemo(
    () => parseQuranReaderLocation(searchParams, saved || { surah: 1, ayah: 1 }),
    [searchParams, saved?.surah, saved?.ayah],
  );
  const { range, plan: readingPlan } = location;
  const surah = location.current.surah;
  const [query, setQuery] = useState('');
  const [result, setResult] = useState({ surah: null, status: 'loading', ayahs: [], error: '' });
  const [retry, setRetry] = useState(0);
  const [pendingAyah, setPendingAyah] = useState(() =>
    location.hasRequest ? location.current.ayah : null,
  );
  const [activeAyah, setActiveAyah] = useState(location.current.ayah);
  const [jumpValue, setJumpValue] = useState(String(location.current.ayah));
  const noticeIdentity = `${auth.user?.id || 'guest'}:${person}`;
  const [notice, setNotice] = useState({ identity: '', text: '' });
  const saveNotice = notice.identity === noticeIdentity ? notice.text : '';
  const setSaveNotice = (text) => setNotice({ identity: noticeIdentity, text });
  const [planComplete, setPlanComplete] = useState(false);
  const versesRef = useRef(null);
  const matches = useMemo(() => findSurahs(query), [query]);
  const selected = QURAN_SURAHS[surah - 1];
  const savedSurah = saved ? QURAN_SURAHS[saved.surah - 1] : null;
  const loading = result.surah !== surah || result.status === 'loading';
  const currentSegment = range?.segments.find((part) => part.surah === surah);
  const firstAyah = currentSegment?.startAyah || 1;
  const lastAyah = currentSegment?.endAyah || selected.ayahCount;
  const visibleAyahs = result.ayahs.filter(
    (ayah) => ayah.number >= firstAyah && ayah.number <= lastAyah,
  );
  const currentJuz = juzForVerse({ surah, ayah: activeAyah }) || juzForVerse(location.current);
  const segmentIndex = range?.segments.findIndex((segment) => segment.surah === surah) ?? -1;
  const previousSurah = range
    ? range.segments[segmentIndex - 1]?.surah
    : surah > 1
      ? surah - 1
      : null;
  const nextSurah = range
    ? range.segments[segmentIndex + 1]?.surah
    : surah < 114
      ? surah + 1
      : null;

  useEffect(() => {
    setActiveAyah(location.current.ayah);
    setJumpValue(String(location.current.ayah));
    if (location.hasRequest) setPendingAyah(location.current.ayah);
  }, [surah, location.current.ayah, location.hasRequest]);

  useEffect(() => {
    if (account || auth.loading) {
      setPlanComplete(
        Boolean(
          readingPlan &&
          normaliseQuranPlanProgress(
            journey.data?.quran?.[readingPlan.seasonKey],
            readingPlan.dayCount,
          ).plans[readingPlan.dayCount].includes(readingPlan.day),
        ),
      );
      return undefined;
    }
    if (!readingPlan) {
      setPlanComplete(false);
      return undefined;
    }
    const refresh = () =>
      setPlanComplete(
        loadQuranPlanProgress(
          getReaderStorage(),
          readingPlan.seasonKey,
          readingPlan.dayCount,
        ).includes(readingPlan.day),
      );
    refresh();
    window.addEventListener('storage', refresh);
    window.addEventListener(QURAN_PLAN_EVENT, refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener(QURAN_PLAN_EVENT, refresh);
    };
  }, [
    readingPlan?.seasonKey,
    readingPlan?.dayCount,
    readingPlan?.day,
    account,
    auth.loading,
    journey.data,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 20000);
    setResult({ surah, status: 'loading', ayahs: [], error: '' });
    fetchQuranSurah(surah, { signal: controller.signal })
      .then((ayahs) => {
        if (active) setResult({ surah, status: 'ready', ayahs, error: '' });
      })
      .catch((error) => {
        if (!active) return;
        setResult({
          surah,
          status: 'error',
          ayahs: [],
          error: timedOut
            ? 'Loading took too long. Please try again or open Quran.com.'
            : error.message,
        });
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [surah, retry]);

  useEffect(() => {
    if (loading || result.status !== 'ready' || !pendingAyah) return;
    const verse = document.getElementById(`quran-ayah-${surah}-${pendingAyah}`);
    if (verse) {
      verse.scrollIntoView({ block: 'center' });
      verse.focus({ preventScroll: true });
    }
    setPendingAyah(null);
  }, [loading, pendingAyah, result, surah]);

  useEffect(() => {
    if (loading || result.status !== 'ready' || !versesRef.current || !window.IntersectionObserver)
      return undefined;
    const visible = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting)
            visible.set(entry.target, entry.target.getBoundingClientRect().top);
          else visible.delete(entry.target);
        });
        const first = [...visible.keys()].sort(
          (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top,
        )[0];
        if (first) setActiveAyah(Number(first.dataset.ayah));
      },
      { rootMargin: '-15% 0px -60% 0px', threshold: 0 },
    );
    versesRef.current.querySelectorAll('[data-ayah]').forEach((verse) => observer.observe(verse));
    return () => observer.disconnect();
  }, [loading, result.status, surah, firstAyah, lastAyah]);

  async function updatePreferences(patch, message = '') {
    if (Object.hasOwn(patch, 'savedVerse') && (account || auth.loading)) {
      if (!journey.active || journey.loading || journey.saving || journey.error) return;
      const stored = await journey.saveSection('quran', {
        ...journey.data.quran,
        reader: { savedVerse: validSavedVerse(patch.savedVerse) },
      });
      setSaveNotice(
        stored
          ? message.replace(
              /on this (?:device|browser)/,
              person === 'self' ? 'in your account' : 'in this family profile',
            )
          : 'Your bookmark could not be saved. Refresh and try again.',
      );
      return;
    }
    const next = { ...preferences, ...patch };
    setPreferences(next);
    const stored = saveQuranPreferences(getReaderStorage(), next);
    setSaveNotice(
      stored
        ? message
        : 'Saving on this device is unavailable. You can keep reading; changes last for this visit.',
    );
  }

  function chooseSurah(number, ayah = 1, keepRange = false) {
    const params = keepRange ? new URLSearchParams(searchParams) : new URLSearchParams();
    if (person !== 'self') params.set('person', person);
    params.set(keepRange ? 'atSurah' : 'surah', String(number));
    if (keepRange || ayah !== 1) params.set(keepRange ? 'atAyah' : 'ayah', String(ayah));
    setSearchParams(params);
    setPendingAyah(ayah);
    setQuery('');
  }

  function moveSurah(number) {
    const startAyah = range?.segments.find((part) => part.surah === number)?.startAyah || 1;
    chooseSurah(number, startAyah, Boolean(range));
  }

  function jumpToVerse(event) {
    event.preventDefault();
    const ayah = Number(jumpValue);
    if (Number.isInteger(ayah) && ayah >= firstAyah && ayah <= lastAyah)
      chooseSurah(surah, ayah, Boolean(range));
  }

  async function copyVerse(ayah) {
    const href = `${window.location.origin}/worship/quran?surah=${surah}&ayah=${ayah}`;
    try {
      await navigator.clipboard.writeText(href);
      setSaveNotice(`Link to ${selected.name}, verse ${ayah}, copied.`);
    } catch {
      setSaveNotice(
        'The link could not be copied. Select this verse with “Go to verse” to share it from the address bar.',
      );
    }
  }

  async function finishPortion() {
    if (!readingPlan) return;
    if (account || auth.loading) {
      if (!journey.active || journey.loading || journey.saving || journey.error) return;
      const next = updateQuranPlanProgress(journey.data?.quran?.[readingPlan.seasonKey], {
        dayCount: readingPlan.dayCount,
        day: readingPlan.day,
        complete: !planComplete,
      });
      const stored = await journey.saveSection('quran', {
        ...journey.data.quran,
        [readingPlan.seasonKey]: next,
      });
      setSaveNotice(
        stored
          ? `Day ${readingPlan.day} ${planComplete ? 'marked as still to read' : 'completed'} in your account.`
          : 'This change could not be saved. Refresh progress and try again.',
      );
      return;
    }
    const days = loadQuranPlanProgress(
      getReaderStorage(),
      readingPlan.seasonKey,
      readingPlan.dayCount,
    );
    const next = planComplete
      ? days.filter((day) => day !== readingPlan.day)
      : [...days, readingPlan.day];
    const stored = saveQuranPlanProgress(
      getReaderStorage(),
      readingPlan.seasonKey,
      readingPlan.dayCount,
      next,
    );
    setPlanComplete(!planComplete);
    setSaveNotice(
      stored
        ? `Day ${readingPlan.day} ${planComplete ? 'marked as still to read' : 'completed'} on this device.`
        : 'Your progress will last for this visit. Saving on this device is unavailable.',
    );
    if (stored) window.dispatchEvent(new Event(QURAN_PLAN_EVENT));
  }

  const nextPrevious = (className = '') => (
    <nav
      className={`jic-quran-page-turn ${className}`}
      aria-label={className ? 'Continue reading' : 'Surah navigation'}
    >
      <button type="button" disabled={!previousSurah} onClick={() => moveSurah(previousSurah)}>
        <ChevronLeft size={18} aria-hidden="true" />
        <span>{previousSurah ? QURAN_SURAHS[previousSurah - 1].name : 'First surah'}</span>
      </button>
      <span>
        {range ? `${segmentIndex + 1} / ${range.segments.length} surahs` : `${surah} / 114`}
      </span>
      <button type="button" disabled={!nextSurah} onClick={() => moveSurah(nextSurah)}>
        <span>
          {nextSurah
            ? QURAN_SURAHS[nextSurah - 1].name
            : range
              ? 'Portion complete'
              : 'Final surah'}
        </span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </nav>
  );

  return (
    <section
      className="worship-reading jic-quran-reading jic-journey"
      style={{ '--worship-arabic-size': `${preferences.fontSize}px` }}
    >
      <header className="jic-guide-heading jic-quran-heading jic-journey-hero">
        <Link to="/worship" className="worship-back-link">
          <ChevronLeft size={15} aria-hidden="true" /> Read &amp; Learn
        </Link>
        <div className="jic-quran-title-row">
          <div>
            <p className="jic-quran-eyebrow jic-journey-kicker">Read. Reflect. Return.</p>
            <h1>Read Qur’an</h1>
          </div>
          <span className="jic-quran-title-icon">
            <BookOpen size={31} aria-hidden="true" />
          </span>
        </div>
        <p>A clear space for your daily reading. Uthmani Arabic with English translation.</p>
      </header>
      <div className="worship-reader jic-quran-reader jic-journey-panel">
        <div className="worship-quran-navigation">
          <label className="jic-quran-search">
            Search surahs
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, meaning or number"
            />
          </label>
          {query.trim() && (
            <div className="worship-surah-search">
              <p role="status">
                {matches.length
                  ? `${matches.length} surah${matches.length === 1 ? '' : 's'} found${matches.length > 10 ? '; showing the first 10' : ''}.`
                  : 'No surahs found. Try another name or number.'}
              </p>
              <ul aria-label="Matching surahs">
                {matches.slice(0, 10).map((item) => (
                  <li key={item.number}>
                    <button type="button" onClick={() => chooseSurah(item.number)}>
                      {item.number}. {item.name} — {item.meaning}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="jic-quran-jump-fields">
            <label>
              Surah
              <select
                aria-label="Surah"
                value={surah}
                onChange={(event) => chooseSurah(Number(event.target.value))}
              >
                {QURAN_SURAHS.map((item) => (
                  <option key={item.number} value={item.number}>
                    {item.number}. {item.name} — {item.meaning}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Juz
              <select
                aria-label="Juz"
                value={currentJuz || 1}
                onChange={(event) => {
                  const params = new URLSearchParams({ juz: event.target.value });
                  if (person !== 'self') params.set('person', person);
                  setSearchParams(params);
                  setQuery('');
                }}
              >
                {QURAN_JUZ.map((juz) => (
                  <option key={juz.number} value={juz.number}>
                    Juz {juz.number} · {juz.start.surah}:{juz.start.ayah}
                  </option>
                ))}
              </select>
            </label>
            <form onSubmit={jumpToVerse}>
              <label htmlFor="quran-jump-verse">Go to verse</label>
              <div>
                <input
                  id="quran-jump-verse"
                  type="number"
                  min={firstAyah}
                  max={lastAyah}
                  step="1"
                  inputMode="numeric"
                  value={jumpValue}
                  onChange={(event) => setJumpValue(event.target.value)}
                  required
                />
                <button type="submit" aria-label="Go to selected verse">
                  <ChevronRight size={20} />
                </button>
              </div>
            </form>
          </div>
          {saved && (
            <button
              className="worship-continue"
              type="button"
              onClick={() => chooseSurah(saved.surah, saved.ayah)}
            >
              <Bookmark size={18} aria-hidden="true" />
              <span>
                Continue reading
                <span>
                  {savedSurah.name}, verse {saved.ayah}
                </span>
              </span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          )}
          <p className="worship-save-hint">
            {accountProgress
              ? journey.loading || auth.loading
                ? 'Loading your private reading progress…'
                : person === 'self'
                  ? 'Bookmarks are saved privately in your account. Reading settings stay on this device.'
                  : 'Bookmarks are saved privately for this family profile. Reading settings stay on this device.'
              : saved
                ? 'Your bookmark and reading settings stay on this device.'
                : 'Save any verse to keep your place on this device.'}
          </p>
        </div>
        {range && (
          <div className="jic-quran-portion-banner">
            <BookOpen size={21} aria-hidden="true" />
            <div>
              <strong>
                {readingPlan
                  ? `Day ${readingPlan.day} · your reading portion`
                  : `Juz ${range.juzStart}${range.juzStart === range.juzEnd ? '' : `–${range.juzEnd}`}`}
              </strong>
              <p>
                {quranRangeLabel(range)} · {range.verseCount} verses
              </p>
            </div>
            <button type="button" onClick={() => chooseSurah(surah, firstAyah)}>
              Read full surah
            </button>
          </div>
        )}
        <ReadingControls
          fontSize={preferences.fontSize}
          onFontSizeChange={(fontSize) => updatePreferences({ fontSize })}
          showMeaning={preferences.showTranslation}
          onMeaningChange={(showTranslation) => updatePreferences({ showTranslation })}
          meaningLabel="Show English translation"
        />
        <div className="worship-surah-heading">
          <p className="jic-quran-surah-kicker">
            {range ? `Verses ${firstAyah}–${lastAyah}` : `${selected.ayahCount} verses`}{' '}
            <span>•</span> {selected.meaning}
          </p>
          <p className="jic-quran-arabic-heading" lang="ar" dir="rtl">
            {selected.arabicName}
          </p>
          <h2>
            {selected.number}. {selected.name}
          </h2>
        </div>
        {nextPrevious()}
        <div className="jic-quran-reading-position">
          <span>
            <span className="jic-quran-position-dot" /> Juz {currentJuz}{' '}
            <span className="jic-quran-position-divider">/</span> Verse {activeAyah}
          </span>
          <button
            type="button"
            disabled={loading || result.status !== 'ready' || progressUnavailable}
            onClick={() =>
              updatePreferences(
                { savedVerse: { surah, ayah: activeAyah } },
                `Saved ${selected.name}, verse ${activeAyah} on this device.`,
              )
            }
          >
            <Bookmark size={16} aria-hidden="true" /> Save my place
          </button>
        </div>
        <p className="worship-save-notice jic-quran-notice" role="status">
          {saveNotice}
        </p>
        {loading && (
          <p className="worship-loading" role="status">
            <Loader2 className="animate-spin" aria-hidden="true" /> Loading {selected.name}…
          </p>
        )}
        {!loading && result.status === 'error' && (
          <div className="worship-reader-error" role="alert">
            <p>{result.error}</p>
            <button
              className="jic-button"
              type="button"
              onClick={() => setRetry((value) => value + 1)}
            >
              Try again
            </button>
            <a href={`${QURAN_FALLBACK}/${surah}`} target="_blank" rel="noopener noreferrer">
              Open {selected.name} on Quran.com
            </a>
          </div>
        )}
        {!loading && result.status === 'ready' && (
          <div className="worship-ayah-list" ref={versesRef}>
            {visibleAyahs.map((ayah) => {
              const isSaved = saved?.surah === surah && saved?.ayah === ayah.number;
              return (
                <article
                  key={ayah.number}
                  id={`quran-ayah-${surah}-${ayah.number}`}
                  data-ayah={ayah.number}
                  className={`worship-quran-ayah${isSaved ? ' is-saved' : ''}`}
                  tabIndex={-1}
                  aria-label={`${selected.name}, verse ${ayah.number}`}
                >
                  <div className="worship-verse-toolbar">
                    <span className="jic-quran-verse-number">
                      {surah}:{ayah.number}
                    </span>
                    <div>
                      <button
                        type="button"
                        className="jic-quran-copy"
                        aria-label={`Copy link to verse ${surah}:${ayah.number}`}
                        onClick={() => copyVerse(ayah.number)}
                      >
                        <Link2 size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={progressUnavailable}
                        aria-pressed={isSaved}
                        aria-label={`${isSaved ? 'Saved' : 'Save'} verse ${surah}:${ayah.number}`}
                        onClick={() =>
                          updatePreferences(
                            { savedVerse: { surah, ayah: ayah.number } },
                            `Saved ${selected.name}, verse ${ayah.number} on this browser.`,
                          )
                        }
                      >
                        <Bookmark size={16} aria-hidden="true" />
                        {isSaved ? 'Saved verse' : 'Save verse'}
                      </button>
                    </div>
                  </div>
                  <p className="worship-recitation-arabic" lang="ar" dir="rtl">
                    {ayah.arabic}
                  </p>
                  {preferences.showTranslation && (
                    <p className="worship-quran-translation">{ayah.english}</p>
                  )}
                </article>
              );
            })}
            {nextPrevious('jic-quran-page-turn--bottom')}
            {readingPlan && !nextSurah && (
              <div className="jic-quran-finish">
                <Check size={25} aria-hidden="true" />
                <div>
                  <strong>You have reached the end of day {readingPlan.day}.</strong>
                  <p>Mark your portion complete when you have finished reading.</p>
                </div>
                <button
                  type="button"
                  aria-pressed={planComplete}
                  disabled={
                    auth.loading ||
                    (account &&
                      (!journey.active ||
                        journey.loading ||
                        journey.saving ||
                        Boolean(journey.error)))
                  }
                  onClick={finishPortion}
                >
                  {planComplete ? 'Day completed' : 'Mark day complete'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="worship-external-links worship-reader-sources">
        {journey.error && (
          <p role="alert">
            {journey.error}{' '}
            <button type="button" onClick={journey.reload}>
              Refresh progress
            </button>
          </p>
        )}
        {account && (
          <Link
            to={`/portal?view=quran${person !== 'self' ? `&person=${encodeURIComponent(person)}` : ''}`}
          >
            {person === 'self' ? 'My reading plan' : 'Back to this family reading plan'}
          </Link>
        )}
        <Link to="/learning/arabic">Explore Arabic words</Link>
        <a href={`${QURAN_FALLBACK}/${surah}`} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={16} aria-hidden="true" /> Quran.com
        </a>
        <a href="https://tarteel.ai" target="_blank" rel="noopener noreferrer">
          Tarteel
        </a>
      </div>
      <p className="worship-reading-footnote">
        Text provided by{' '}
        <a href="https://alquran.cloud/api" target="_blank" rel="noopener noreferrer">
          AlQuran Cloud
        </a>
        : Uthmani Arabic and Sahih International English. Translation is an interpretation of the
        meaning. Juz boundaries follow{' '}
        <a
          href="https://api-docs.quran.com/docs/content_apis_versioned/4.0.0/list-juzs/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Quran Foundation
        </a>
        . If the reader is unavailable, use Quran.com.
      </p>
    </section>
  );
}
