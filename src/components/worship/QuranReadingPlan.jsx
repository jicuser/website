import React, { useEffect, useId, useMemo, useState } from 'react';
import { BookOpen, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { QURAN_SURAHS } from '@/content/quranSurahs';
import { getReaderStorage } from '@/lib/quranReader';
import {
  loadQuranPlanProgress,
  makeQuranPlan,
  QURAN_PLAN_DAYS,
  QURAN_PLAN_EVENT,
  quranPlanStorageKey,
  quranRangeLabel,
  quranReadHref,
  saveQuranPlanProgress,
  normaliseQuranPlanProgress,
  updateQuranPlanProgress,
} from '@/lib/quranPlan';
import '@/styles/quran-plan.css';

function QuranPlanContents({
  seasonKey,
  dayCount,
  currentDay,
  title,
  progress,
  onProgressChange,
  saveLabel,
  profileId,
}) {
  const controlled = progress !== undefined;
  const headingId = useId();
  const plan = useMemo(() => makeQuranPlan(dayCount), [dayCount]);
  const [selectedDay, setSelectedDay] = useState(() =>
    Math.min(dayCount, Math.max(1, Math.trunc(Number(currentDay) || 1))),
  );
  const [localDays, setLocalDays] = useState(() =>
    controlled ? [] : loadQuranPlanProgress(getReaderStorage(), seasonKey, dayCount),
  );
  const completedDays = controlled
    ? normaliseQuranPlanProgress(progress, dayCount).plans[dayCount]
    : localDays;
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const portion = plan[selectedDay - 1];
  const complete = completedDays.includes(selectedDay);
  const href = quranReadHref(portion, { day: selectedDay, dayCount, seasonKey, person: profileId });

  useEffect(() => {
    if (controlled) return undefined;
    const refresh = (event) => {
      if (
        event.type === 'storage' &&
        event.key &&
        event.key !== quranPlanStorageKey(seasonKey, dayCount)
      )
        return;
      setLocalDays(loadQuranPlanProgress(getReaderStorage(), seasonKey, dayCount));
    };
    window.addEventListener('storage', refresh);
    window.addEventListener(QURAN_PLAN_EVENT, refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener(QURAN_PLAN_EVENT, refresh);
    };
  }, [seasonKey, dayCount, controlled]);

  async function toggleComplete() {
    if (controlled) {
      if (!onProgressChange || saving) return;
      setSaving(true);
      try {
        const result = await onProgressChange(
          updateQuranPlanProgress(progress, { dayCount, day: selectedDay, complete: !complete }),
        );
        setNotice(
          result === false
            ? 'This change could not be saved. Please try again.'
            : `Day ${selectedDay} ${complete ? 'marked as still to read' : 'completed'}.`,
        );
      } catch {
        setNotice('This change could not be saved. Please try again.');
      } finally {
        setSaving(false);
      }
      return;
    }
    const next = complete
      ? completedDays.filter((day) => day !== selectedDay)
      : [...completedDays, selectedDay];
    setLocalDays(next);
    const stored = saveQuranPlanProgress(getReaderStorage(), seasonKey, dayCount, next);
    setNotice(
      stored
        ? `Day ${selectedDay} ${complete ? 'marked as still to read' : 'completed'}.`
        : 'Your progress will last for this visit. Saving on this device is unavailable.',
    );
    if (stored) window.dispatchEvent(new Event(QURAN_PLAN_EVENT));
  }

  return (
    <section className="jic-quran-plan" aria-labelledby={headingId}>
      <header className="jic-quran-plan-heading">
        <span className="jic-quran-plan-icon">
          <BookOpen size={23} aria-hidden="true" />
        </span>
        <div>
          <p>A little, consistently</p>
          <h3 id={headingId}>{title}</h3>
        </div>
        <span className="jic-quran-plan-total">
          {completedDays.length}
          <span> / {dayCount} days</span>
        </span>
      </header>
      <div
        className="jic-quran-plan-progress"
        role="progressbar"
        aria-label="Reading plan completed"
        aria-valuemin={0}
        aria-valuemax={dayCount}
        aria-valuenow={completedDays.length}
        aria-valuetext={`${completedDays.length} of ${dayCount} days completed`}
      >
        <span style={{ width: `${(completedDays.length / dayCount) * 100}%` }} />
      </div>
      <div className="jic-quran-plan-portion">
        <div className="jic-quran-plan-day-heading">
          <button
            type="button"
            onClick={() => setSelectedDay((day) => day - 1)}
            disabled={selectedDay === 1}
            aria-label="Previous reading day"
          >
            <ChevronLeft size={20} />
          </button>
          <div>
            <span>Day {selectedDay}</span>
            <strong>
              {portion.juzStart === portion.juzEnd
                ? `Juz ${portion.juzStart}`
                : `Juz ${portion.juzStart}–${portion.juzEnd}`}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => setSelectedDay((day) => day + 1)}
            disabled={selectedDay === dayCount}
            aria-label="Next reading day"
          >
            <ChevronRight size={20} />
          </button>
        </div>
        <p className="jic-quran-plan-range">{quranRangeLabel(portion)}</p>
        <p className="jic-quran-plan-count">{portion.verseCount} verses · Read at your own pace</p>
        <div className="jic-quran-plan-actions">
          <Link className="jic-quran-plan-read" to={href}>
            <BookOpen size={18} aria-hidden="true" /> Read this portion
          </Link>
          <button
            type="button"
            className="jic-quran-plan-complete"
            aria-pressed={complete}
            disabled={saving || (controlled && !onProgressChange)}
            onClick={toggleComplete}
          >
            <Check size={18} aria-hidden="true" />{' '}
            {saving ? 'Saving…' : complete ? 'Completed' : 'Mark complete'}
          </button>
        </div>
        {portion.segments.length > 1 && (
          <details className="jic-quran-plan-segments">
            <summary>
              Surahs in this portion <span>{portion.segments.length}</span>
            </summary>
            <ol>
              {portion.segments.map((segment) => (
                <li key={segment.surah}>
                  <Link to={`${href}&atSurah=${segment.surah}&atAyah=${segment.startAyah}`}>
                    {QURAN_SURAHS[segment.surah - 1].name}
                    <span>
                      {segment.startAyah}–{segment.endAyah}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
      <details className="jic-quran-plan-calendar">
        <summary>
          Choose a day <span>{dayCount}-day plan</span>
        </summary>
        <div className="jic-quran-plan-days" aria-label="Reading days">
          {plan.map((part) => {
            const done = completedDays.includes(part.day);
            return (
              <button
                type="button"
                key={part.day}
                aria-pressed={part.day === selectedDay}
                className={done ? 'is-complete' : ''}
                aria-label={`Day ${part.day}${done ? ', completed' : ''}`}
                onClick={() => setSelectedDay(part.day)}
              >
                {done && <Check size={12} aria-hidden="true" />}
                <span>{part.day}</span>
              </button>
            );
          })}
        </div>
      </details>
      <p className="jic-quran-plan-note">
        {dayCount === 30
          ? 'One juz each day.'
          : dayCount === 60
            ? 'Each juz is divided into two portions by verse count.'
            : dayCount === 90
              ? 'Each juz is divided into three portions by verse count.'
              : 'The complete Qur’an is divided into 29 portions by verse count.'}{' '}
        Verse lengths vary.
      </p>
      <p className="jic-quran-plan-storage">
        {saveLabel || (controlled ? 'Your reading progress.' : 'Progress is saved on this device.')}
      </p>
      <p className="jic-quran-plan-notice" role="status">
        {notice}
      </p>
    </section>
  );
}

export default function QuranReadingPlan({
  seasonKey = 'personal',
  dayCount = 30,
  currentDay = 1,
  title = 'Your Qur’an plan',
  allowPace = false,
  progress,
  onProgressChange,
  saveLabel,
  profileId,
}) {
  const initialDays = QURAN_PLAN_DAYS.includes(Number(dayCount)) ? Number(dayCount) : 30;
  const [chosenDays, setChosenDays] = useState(null);
  const days = allowPace
    ? progress !== undefined
      ? normaliseQuranPlanProgress(progress, initialDays).activeDays
      : chosenDays || initialDays
    : initialDays;
  const [paceNotice, setPaceNotice] = useState('');
  async function changePace(next) {
    if (progress === undefined) {
      setChosenDays(next);
      return;
    }
    if (!onProgressChange) return;
    try {
      const result = await onProgressChange(updateQuranPlanProgress(progress, { dayCount: next }));
      setPaceNotice(result === false ? 'Your pace could not be saved. Please try again.' : '');
    } catch {
      setPaceNotice('Your pace could not be saved. Please try again.');
    }
  }
  return (
    <div className="jic-quran-plan-wrapper">
      {allowPace && (
        <label className="jic-quran-plan-pace">
          Choose your pace
          <select
            value={days}
            disabled={progress !== undefined && !onProgressChange}
            onChange={(event) => changePace(Number(event.target.value))}
          >
            <option value="30">30 days · one juz a day</option>
            <option value="60">60 days · smaller daily portions</option>
            <option value="90">90 days · a gentler pace</option>
          </select>
        </label>
      )}
      {paceNotice && <p role="status">{paceNotice}</p>}
      <QuranPlanContents
        key={`${seasonKey}:${days}:${progress === undefined ? 'guest' : 'profile'}`}
        seasonKey={seasonKey}
        dayCount={days}
        currentDay={currentDay}
        title={title}
        progress={progress}
        onProgressChange={onProgressChange}
        saveLabel={saveLabel}
        profileId={profileId}
      />
    </div>
  );
}
