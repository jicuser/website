import { normalizeClock } from '../../lib/clockTime.js';

export const RAMADAN_PROGRAMME_DEFAULTS = Object.freeze({
  dates_confirmed: false,
  iftar_location: '',
  iftar_details: '',
  iftar_days: Object.freeze({}),
  iftar_arrival_minutes: null,
  taraweeh_details: '',
  announcement: '',
  reading_plan_enabled: true,
  prayer_space_enabled: true,
});
const limits = {
  iftar_location: 180,
  iftar_details: 1000,
  taraweeh_details: 600,
  announcement: 600,
};
const validWhole = (value, maximum) => Number.isInteger(value) && value > 0 && value <= maximum;
function readIftarDays(value, strict = false) {
  const result = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    if (strict) throw new Error('Choose valid Iftar dates and meal details.');
    return result;
  }
  const entries = Object.entries(value);
  if (strict && entries.length > 30) throw new Error('Enter no more than 30 Iftar days.');
  for (const [date, raw] of entries.slice(0, 30)) {
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T12:00:00Z`) : null;
    const menu = typeof raw?.menu === 'string' ? raw.menu.trim() : '';
    const malformed =
      !validDate ||
      !Number.isFinite(validDate.getTime()) ||
      validDate.toISOString().slice(0, 10) !== date ||
      !raw ||
      typeof raw !== 'object' ||
      Array.isArray(raw) ||
      (raw.menu != null && typeof raw.menu !== 'string') ||
      menu.length > 180 ||
      (raw.people != null && !validWhole(raw.people, 10000)) ||
      (raw.cost_pence != null && !validWhole(raw.cost_pence, 10000000));
    if (malformed) {
      if (strict) throw new Error('Check the dishes, people served and meal cost for each Iftar.');
      continue;
    }
    const { people = null, cost_pence = null } = raw;
    if (menu || people || cost_pence) result[date] = { menu, people, cost_pence };
  }
  return result;
}
export function readRamadanProgramme(raw) {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    ...RAMADAN_PROGRAMME_DEFAULTS,
    ...Object.fromEntries(
      Object.entries(limits).map(([key, limit]) => [
        key,
        typeof value[key] === 'string' ? value[key].trim().slice(0, limit) : '',
      ]),
    ),
    iftar_days: readIftarDays(value.iftar_days),
    dates_confirmed: value.dates_confirmed === true,
    iftar_arrival_minutes:
      Number.isInteger(value.iftar_arrival_minutes) &&
      value.iftar_arrival_minutes >= 0 &&
      value.iftar_arrival_minutes <= 120
        ? value.iftar_arrival_minutes
        : null,
    reading_plan_enabled: value.reading_plan_enabled !== false,
    prayer_space_enabled: value.prayer_space_enabled !== false,
  };
}
export function validateRamadanProgramme(raw) {
  for (const [key, limit] of Object.entries(limits)) {
    if (typeof raw[key] !== 'string' || raw[key].trim().length > limit)
      throw new Error(`Keep ${key.replaceAll('_', ' ')} within ${limit} characters.`);
  }
  for (const key of ['dates_confirmed', 'reading_plan_enabled', 'prayer_space_enabled'])
    if (typeof raw[key] !== 'boolean') throw new Error('Choose a valid programme option.');
  if (
    raw.iftar_arrival_minutes !== null &&
    (!Number.isInteger(raw.iftar_arrival_minutes) ||
      raw.iftar_arrival_minutes < 0 ||
      raw.iftar_arrival_minutes > 120)
  )
    throw new Error(
      'Enter an arrival time from 0 to 120 minutes before Maghrib, or leave it blank.',
    );
  if (raw.iftar_days !== undefined) readIftarDays(raw.iftar_days, true);
  return readRamadanProgramme(raw);
}
export const ramadanLondonDate = (date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
const clockParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
export function ramadanClockInstant(day, clock) {
  const normalized = normalizeClock(clock);
  if (!normalized || !/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return null;
  const date = new Date(`${day}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null;
  const target =
    date.getTime() + (Number(normalized.slice(0, 2)) * 60 + Number(normalized.slice(3))) * 60000;
  let instant = target;
  for (let pass = 0; pass < 3; pass++) {
    const p = Object.fromEntries(
      clockParts.formatToParts(instant).map(({ type, value }) => [type, value]),
    );
    instant += target - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  }
  return instant;
}
export function ramadanCountdown(season, programme, days, rows, now) {
  if (!season || !programme.dates_confirmed || !days.length || !Number.isFinite(now.getTime()))
    return null;
  const today = ramadanLondonDate(now);
  const current = days.find((day) => day.date === today);
  const row = rows.find((entry) => entry.d_date === today);
  const result = (label, day, clock) => {
    const instant = ramadanClockInstant(day, clock);
    return instant !== null && instant > now.getTime()
      ? { label, date: day, seconds: Math.ceil((instant - now.getTime()) / 1000) }
      : null;
  };
  if (today < days[0].date)
    return result(
      'Until the first fast',
      days[0].date,
      rows.find((entry) => entry.d_date === days[0].date)?.fajr_begins,
    );
  if (!current || !row) return null;
  const fajr = result('Suhoor ends in', today, row.fajr_begins);
  if (fajr) return fajr;
  const iftar = result('Iftar in', today, row.maghrib_begins);
  if (iftar) return iftar;
  const nextDay = days[current.number];
  return nextDay
    ? result(
        'Next fast begins in',
        nextDay.date,
        rows.find((entry) => entry.d_date === nextDay.date)?.fajr_begins,
      )
    : null;
}
export function ramadanCountdownParts(seconds) {
  const safe = Math.max(0, Math.floor(seconds || 0));
  return [
    Math.floor(safe / 86400),
    Math.floor((safe % 86400) / 3600),
    Math.floor((safe % 3600) / 60),
    safe % 60,
  ].map((value) => String(value).padStart(2, '0'));
}
