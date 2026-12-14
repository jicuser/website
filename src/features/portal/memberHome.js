export const MEMBER_AGE_GROUPS = [
  ['unset', 'Choose an age group'],
  ['adult', 'Adult · 18+'],
  ['teen', 'Young person · 13–17'],
  ['child', 'Child · under 13'],
];
export const QADA_PRAYERS = [
  ['fajr', 'Fajr'],
  ['dhuhr', 'Dhuhr'],
  ['asr', 'Asr'],
  ['maghrib', 'Maghrib'],
  ['isha', 'Isha'],
  ['witr', 'Witr (optional)'],
];
export const MEMBER_VIEWS = ['today', 'quran', 'fajr', 'qada', 'activities', 'account'];
export function memberView(value) {
  return MEMBER_VIEWS.includes(value) ? value : 'today';
}
export function normaliseQada(value) {
  return Object.fromEntries(
    QADA_PRAYERS.map(([key]) => [
      key,
      Number.isSafeInteger(value?.[key]) && value[key] >= 0 && value[key] <= 100000
        ? value[key]
        : 0,
    ]),
  );
}
export function changeQada(value, key, change) {
  const next = normaliseQada(value);
  if (!QADA_PRAYERS.some(([id]) => id === key) || ![-1, 1].includes(change)) return next;
  next[key] = Math.max(0, Math.min(100000, next[key] + change));
  return next;
}
export function validateQadaDraft(value) {
  const next = {};
  for (const [key] of QADA_PRAYERS) {
    const raw = String(value?.[key] ?? '0').trim();
    if (!/^\d{1,6}$/.test(raw) || Number(raw) > 100000)
      throw new Error('Use whole numbers from 0 to 100,000.');
    next[key] = Number(raw);
  }
  return next;
}
/**
 * Estimate, never silently save, a full day of missed prayers for each calendar
 * date in an inclusive period. Individual missed salahs must be corrected by
 * the member before using the estimate as their private record.
 */
export function estimateQadaDates(startDate, endDate, includeWitr = false) {
  const epochDay = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value)
      return null;
    return Math.floor(date.getTime() / 86400000);
  };
  const start = epochDay(startDate);
  const end = epochDay(endDate);
  if (start === null || end === null)
    throw new Error('Enter a valid start and end date.');
  if (end < start)
    throw new Error('The end date must be on or after the start date.');
  const days = end - start + 1;
  if (days > 100000)
    throw new Error('Choose a shorter date range.');
  return Object.fromEntries(
    QADA_PRAYERS.map(([key]) => [key, key === 'witr' && !includeWitr ? 0 : days]),
  );
}

export function memberStatus(status) {
  const labels = {
    new: 'Received',
    pending: 'Awaiting review',
    in_progress: 'In progress',
    resolved: 'Completed',
    closed: 'Closed',
    confirmed: 'Confirmed',
    cancelled: 'Cancelled',
    submitted: 'Submitted',
    published: 'Published',
    draft: 'Draft',
    rejected: 'Returned for changes',
    approved: 'Approved',
  };
  return labels[status] || 'With the centre';
}
