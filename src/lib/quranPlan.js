import { QURAN_SURAHS } from '../content/quranSurahs.js';
import { QURAN_JUZ } from '../content/quranJuz.js';

export const QURAN_PLAN_EVENT = 'jic:quran-plan-progress';
export const QURAN_PLAN_DAYS = Object.freeze([29, 30, 60, 90]);
export const QURAN_TOTAL_AYAHS = QURAN_SURAHS.reduce((sum, surah) => sum + surah.ayahCount, 0);
const offsets = QURAN_SURAHS.map((_, index) =>
  QURAN_SURAHS.slice(0, index).reduce((sum, surah) => sum + surah.ayahCount, 0),
);
const daysFor = (value) => (QURAN_PLAN_DAYS.includes(Number(value)) ? Number(value) : 30);
const cleanDays = (value, dayCount) =>
  Array.isArray(value)
    ? [
        ...new Set(value.filter((day) => Number.isInteger(day) && day >= 1 && day <= dayCount)),
      ].sort((a, b) => a - b)
    : [];

/** Account-safe value. It never reads or merges guest/device storage. */
export function normaliseQuranPlanProgress(value, fallbackDayCount = 30) {
  return {
    activeDays: QURAN_PLAN_DAYS.includes(value?.activeDays)
      ? value.activeDays
      : daysFor(fallbackDayCount),
    plans: Object.fromEntries(
      QURAN_PLAN_DAYS.map((days) => [String(days), cleanDays(value?.plans?.[days], days)]),
    ),
  };
}

export function updateQuranPlanProgress(value, { dayCount = 30, day, complete } = {}) {
  const days = daysFor(dayCount);
  const next = normaliseQuranPlanProgress(value, days);
  next.activeDays = days;
  if (Number.isInteger(day) && day >= 1 && day <= days && typeof complete === 'boolean') {
    next.plans[days] = complete
      ? cleanDays([...next.plans[days], day], days)
      : next.plans[days].filter((item) => item !== day);
  }
  return next;
}

export function verseOrdinal(reference) {
  if (!Number.isInteger(reference?.surah) || !Number.isInteger(reference?.ayah)) return null;
  const surah = QURAN_SURAHS[reference.surah - 1];
  return surah && reference.ayah >= 1 && reference.ayah <= surah.ayahCount
    ? offsets[surah.number - 1] + reference.ayah
    : null;
}

export function verseFromOrdinal(value) {
  if (!Number.isInteger(value) || value < 1 || value > QURAN_TOTAL_AYAHS) return null;
  const index = offsets.findIndex((offset, i) => value <= offset + QURAN_SURAHS[i].ayahCount);
  return { surah: index + 1, ayah: value - offsets[index] };
}

export function juzForVerse(reference) {
  const ordinal = verseOrdinal(reference);
  return ordinal === null
    ? null
    : QURAN_JUZ.find((juz) => ordinal >= juz.firstOrdinal && ordinal <= juz.lastOrdinal)?.number ||
        null;
}

export function quranPortion(start, end) {
  const firstOrdinal = verseOrdinal(start);
  const lastOrdinal = verseOrdinal(end);
  if (!firstOrdinal || !lastOrdinal || lastOrdinal < firstOrdinal) return null;
  const segments = [];
  for (let surah = start.surah; surah <= end.surah; surah += 1) {
    segments.push({
      surah,
      startAyah: surah === start.surah ? start.ayah : 1,
      endAyah: surah === end.surah ? end.ayah : QURAN_SURAHS[surah - 1].ayahCount,
    });
  }
  return {
    start: { ...start },
    end: { ...end },
    firstOrdinal,
    lastOrdinal,
    verseCount: lastOrdinal - firstOrdinal + 1,
    juzStart: juzForVerse(start),
    juzEnd: juzForVerse(end),
    segments,
  };
}

/** Whole-verse portions, contiguous from 1:1 to 114:6 with no gaps or repeats. */
export function makeQuranPlan(dayCount = 30) {
  const days = daysFor(dayCount);
  return Array.from({ length: days }, (_, index) => {
    let firstOrdinal, lastOrdinal;
    if (days % 30 === 0) {
      const parts = days / 30;
      const juz = QURAN_JUZ[Math.floor(index / parts)];
      const part = index % parts;
      firstOrdinal = juz.firstOrdinal + Math.floor((juz.verseCount * part) / parts);
      lastOrdinal = juz.firstOrdinal + Math.floor((juz.verseCount * (part + 1)) / parts) - 1;
    } else {
      firstOrdinal = Math.floor((QURAN_TOTAL_AYAHS * index) / days) + 1;
      lastOrdinal = Math.floor((QURAN_TOTAL_AYAHS * (index + 1)) / days);
    }
    return {
      day: index + 1,
      ...quranPortion(verseFromOrdinal(firstOrdinal), verseFromOrdinal(lastOrdinal)),
    };
  });
}

export function quranRangeLabel(portion) {
  if (!portion) return '';
  const start = QURAN_SURAHS[portion.start.surah - 1];
  const end = QURAN_SURAHS[portion.end.surah - 1];
  return start.number === end.number
    ? `${start.name} ${portion.start.ayah}–${portion.end.ayah}`
    : `${start.name} ${portion.start.ayah} – ${end.name} ${portion.end.ayah}`;
}

export function quranReadHref(portion, { day, dayCount, seasonKey, person } = {}) {
  if (!portion || !quranPortion(portion.start, portion.end)) return '/worship/quran';
  const params = new URLSearchParams({
    surah: String(portion.start.surah),
    ayah: String(portion.start.ayah),
    endSurah: String(portion.end.surah),
    endAyah: String(portion.end.ayah),
  });
  if (
    typeof person === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(person)
  )
    params.set('person', person);
  if (Number.isInteger(day) && day >= 1 && day <= daysFor(dayCount)) {
    params.set('day', String(day));
    params.set('days', String(daysFor(dayCount)));
    if (typeof seasonKey === 'string' && seasonKey.trim())
      params.set('plan', seasonKey.trim().slice(0, 100));
  }
  return `/worship/quran?${params}`;
}

export function parseQuranReaderLocation(search, fallback = { surah: 1, ayah: 1 }) {
  const params = search instanceof URLSearchParams ? search : new URLSearchParams(search);
  const integer = (key) => (/^\d+$/.test(params.get(key) || '') ? Number(params.get(key)) : null);
  const requested = { surah: integer('surah'), ayah: integer('ayah') || 1 };
  const validRequest = verseOrdinal(requested) !== null;
  const juz = QURAN_JUZ[integer('juz') - 1];
  const base = validRequest
    ? requested
    : juz?.start || (verseOrdinal(fallback) ? fallback : { surah: 1, ayah: 1 });
  const end = { surah: integer('endSurah'), ayah: integer('endAyah') };
  const range = validRequest
    ? quranPortion(base, end)
    : juz
      ? quranPortion(juz.start, juz.end)
      : null;
  const at = { surah: integer('atSurah'), ayah: integer('atAyah') || 1 };
  const atOrdinal = verseOrdinal(at);
  const current =
    range && atOrdinal >= range.firstOrdinal && atOrdinal <= range.lastOrdinal ? at : base;
  const days = daysFor(integer('days'));
  const day = integer('day');
  const planPart = day >= 1 && day <= days ? makeQuranPlan(days)[day - 1] : null;
  // Only a link matching the actual full daily portion can mark that day complete.
  const plan =
    range &&
    planPart &&
    range.firstOrdinal === planPart.firstOrdinal &&
    range.lastOrdinal === planPart.lastOrdinal
      ? {
          day,
          dayCount: days,
          seasonKey: (params.get('plan') || 'personal').trim().slice(0, 100) || 'personal',
        }
      : null;
  return { current, range, plan, hasRequest: validRequest || Boolean(juz) };
}

export function quranPlanStorageKey(seasonKey = 'personal', dayCount = 30) {
  const key =
    typeof seasonKey === 'string' && seasonKey.trim() ? seasonKey.trim().slice(0, 100) : 'personal';
  return `jic-quran-plan-v1:${encodeURIComponent(key)}:${daysFor(dayCount)}`;
}

export function loadQuranPlanProgress(storage, seasonKey, dayCount) {
  try {
    const raw = JSON.parse(storage?.getItem(quranPlanStorageKey(seasonKey, dayCount)) || 'null');
    if (!Array.isArray(raw?.completedDays)) return [];
    return cleanDays(raw.completedDays, daysFor(dayCount));
  } catch {
    return [];
  }
}

export function saveQuranPlanProgress(storage, seasonKey, dayCount, completedDays) {
  if (!storage) return false;
  const days = cleanDays(completedDays, daysFor(dayCount));
  try {
    storage.setItem(
      quranPlanStorageKey(seasonKey, dayCount),
      JSON.stringify({ completedDays: days }),
    );
    return true;
  } catch {
    return false;
  }
}
