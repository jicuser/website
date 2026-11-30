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
