import { normalizeClock } from '../../lib/clockTime.js';

export const FAJR_CLUB_NAME = 'Rijāl ul-Fajr';
export const FAJR_CLUB_CONFIG_KEY = 'fajr_club_page';
export const FAJR_PROGRESS_KEY = 'jic.fajr-club.progress.v1';
export const FAJR_PROGRESS_SCHEMA_VERSION = 1;
export const FAJR_CLUB_PATH = '/fajr-club';
export const FAJR_CLUB_INVITE_PATH = `${FAJR_CLUB_PATH}/invite`;

export const DEFAULT_FAJR_CLUB = {
  title: FAJR_CLUB_NAME,
  introduction:
    'Join us for Fajr. Collect attendance badges for grand prizes at the end of Ramadan.',
  communityTitle: 'Holiday mornings',
  communityText: 'Fajr at the masjid, followed by breakfast for the children.',
  familyNote: 'A parent or guardian stays with each child throughout the morning.',
  breakfastText: 'Breakfast for the children after Fajr on club mornings.',
  supportText: 'Donate towards breakfast for the children.',
  supportUrl: '',
  breakfastReference: '',
  defaultGoal: 7,
  showJourney: true,
  showLearning: true,
  showBadges: true,
  event: {
    enabled: false,
    title: '',
    startDate: '',
    endDate: '',
    venue: '',
    details: '',
    registrationUrl: '',
    registrationLabel: 'Holiday morning details',
  },
};

const plain = (value, fallback, limit) =>
  typeof value === 'string' ? value.trim().slice(0, limit) : fallback;

export function validFajrDate(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) &&
    new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value
  );
}

export function fajrLink(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (
    !text ||
    text.length > 1000 ||
    /[\s\\]/.test(text) ||
    [...text].some((character) => character.charCodeAt(0) < 32)
  )
    return '';
  if (/^\/(?!\/)/.test(text)) return text;
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

/** Payment references are configured by JIC; never infer a payment destination. */
export function fajrBreakfastReference(value) {
  const reference = typeof value === 'string' ? value.trim() : '';
  return /^[A-Za-z0-9][A-Za-z0-9 -]{0,17}$/.test(reference) ? reference : '';
}

export function readFajrClubConfig(value) {
  let raw = value;
  try {
    if (typeof raw === 'string') raw = JSON.parse(raw);
  } catch {
    raw = null;
  }
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const event = source.event && typeof source.event === 'object' ? source.event : {};
  const base = DEFAULT_FAJR_CLUB;
  // Replace only shipped copy; staff-authored content remains editable.
  const legacy = {
    title: ['Fajr together this holiday.', 'Rijal ul Fajir'],
    introduction: [
      'Rijal ul Fajir brings families to the masjid for Fajr during the school holidays. Join us on a club morning for prayer, followed by breakfast for the children.',
      'Rijāl ul-Fajr brings families to the masjid for Fajr during the school holidays. Join us on a club morning for prayer, followed by breakfast for the children.',
    ],
    communityTitle: ['A morning to share.'],
    communityText: [
      'A welcoming start to the day: prayer, familiar faces and a little time together at the masjid.',
    ],
    breakfastText: [
      'After the prayer, children can sit down to breakfast and spend time with their friends at the masjid.',
      'A simple breakfast for children after Fajr, on the advertised club mornings.',
    ],
    supportText: [
      'Donate towards breakfast, provide food or help on a club morning.',
      'A small, voluntary donation, some food or a little of your time can help provide breakfast for the children. The team will agree arrangements with you.',
    ],
  };
  const copy = (key, limit) =>
    legacy[key]?.includes(source[key])
      ? base[key]
      : plain(source[key], base[key], limit) || base[key];
  return {
    title: copy('title', 80),
    introduction: copy('introduction', 400),
    communityTitle: copy('communityTitle', 100),
    communityText: copy('communityText', 800),
    familyNote: plain(source.familyNote, base.familyNote, 400) || base.familyNote,
    breakfastText: copy('breakfastText', 500),
    supportText: copy('supportText', 500),
    supportUrl: fajrLink(source.supportUrl),
    breakfastReference: fajrBreakfastReference(source.breakfastReference),
    defaultGoal: source.defaultGoal === 14 ? 14 : 7,
    showJourney: source.showJourney !== false,
    showLearning: source.showLearning !== false,
    showBadges: source.showBadges !== false,
    event: {
      enabled: event.enabled === true,
      title: plain(event.title, '', 120),
      startDate: validFajrDate(event.startDate) ? event.startDate : '',
      endDate: validFajrDate(event.endDate) ? event.endDate : '',
      venue: plain(event.venue, '', 180),
      details: plain(event.details, '', 1200),
      registrationUrl: fajrLink(event.registrationUrl),
      registrationLabel:
        plain(event.registrationLabel, base.event.registrationLabel, 60) ||
        base.event.registrationLabel,
    },
  };
}

export function validateFajrClubConfig(value) {
  for (const [key, max] of [
    ['title', 80],
    ['introduction', 400],
    ['communityTitle', 100],
    ['communityText', 800],
    ['familyNote', 400],
    ['breakfastText', 500],
    ['supportText', 500],
  ]) {
    if (typeof value[key] !== 'string' || !value[key].trim() || value[key].length > max)
      throw new Error(
        `Complete ${key.replace(/([A-Z])/g, ' $1').toLowerCase()} using up to ${max} characters.`,
      );
  }
  if (value.breakfastReference && !fajrBreakfastReference(value.breakfastReference))
    throw new Error('Enter an approved breakfast reference of up to 18 letters, numbers, spaces or hyphens.');
  if (value.supportUrl && !fajrLink(value.supportUrl))
    throw new Error(
      'Use a secure https:// breakfast support link or a website path beginning with /.',
    );
  const e = value.event || {};
  if (e.registrationUrl && !fajrLink(e.registrationUrl))
    throw new Error('Use a secure https:// registration link or a website path beginning with /.');
  if ((e.startDate && !validFajrDate(e.startDate)) || (e.endDate && !validFajrDate(e.endDate)))
    throw new Error('Choose real session dates.');
  if (e.endDate && (!e.startDate || e.endDate < e.startDate))
    throw new Error('The session end date must be on or after its start date.');
  if (e.enabled && (!e.title?.trim() || !e.startDate || !e.venue?.trim() || !e.details?.trim()))
    throw new Error(
      'Add a confirmed title, start date, venue and session details before showing an organised session.',
    );
  for (const [key, max] of [
    ['title', 120],
    ['venue', 180],
    ['details', 1200],
    ['registrationLabel', 60],
  ]) {
    if ((e[key] || '').length > max)
      throw new Error(`Keep session ${key} within ${max} characters.`);
  }
  return readFajrClubConfig(value);
}

export function londonFajrDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (key) => parts.find((part) => part.type === key)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function fajrDateLabel(value, { weekday } = {}) {
  if (!validFajrDate(value)) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${value}T12:00:00Z`));
}

export function visibleFajrEvent(config, today = londonFajrDate()) {
  const event = config.event;
  return event?.enabled &&
    event.title &&
    validFajrDate(event.startDate) &&
    event.venue &&
    event.details &&
    (!event.endDate || event.endDate >= event.startDate) &&
    (event.endDate || event.startDate) >= today
    ? event
    : null;
}

export const FAJR_LESSONS = [
  {
    id: 'dawn',
    kicker: 'A moment in the Qur’an',
    title: 'There is something special about dawn.',
    text: 'Qur’an 17:78 highlights the dawn recitation and tells us that it is witnessed.',
    question: 'Which prayer welcomes the dawn?',
    choices: ['Fajr', 'Dhuhr', 'Isha'],
    answer: 0,
    explanation:
      'Fajr is the dawn prayer. Read the verse with someone at home and talk about a peaceful start to the day.',
    sourceLabel: 'Qur’an · Al-Isra 17:78',
    source: 'https://quran.com/17/78',
  },
  {
    id: 'sunnah',
    kicker: 'A small act with great value',
    title: 'Two precious rak’ahs.',
    text: 'Sahih Muslim 725a describes the two Sunnah rak’ahs of Fajr as more valuable than this world and everything it holds.',
    question: 'How many Sunnah rak’ahs does this teaching describe?',
    choices: ['Four', 'Two', 'Six'],
    answer: 1,
    explanation:
      'Two. These are the Sunnah rak’ahs before the obligatory Fajr prayer. Ask a parent or teacher to help you learn.',
    sourceLabel: 'Sahih Muslim · 725a',
    source: 'https://sunnah.com/muslim:725a',
  },
];

export const FAJR_BADGES = [
  {
    id: 'first-light',
    title: 'First light',
    caption: 'One small beginning',
    detail: 'Save your first morning step.',
    kind: 'sun',
    colour: '#edbb77',
  },
  {
    id: 'curious-mind',
    title: 'Curious mind',
    caption: 'Learning at dawn',
    detail: 'Explore both short learning cards.',
    kind: 'book',
    colour: '#9ad8d3',
  },
  {
    id: 'growing-glow',
    title: 'Growing glow',
    caption: 'Seven little steps',
    detail: 'Save a step on seven different days.',
    kind: 'star',
    colour: '#d9c2ec',
  },
  {
    id: 'dawn-explorer',
    title: 'Dawn explorer',
    caption: 'Fourteen little steps',
    detail: 'Save a step on fourteen different days.',
    kind: 'arch',
    colour: '#b8dbb8',
  },
];

export function normaliseFajrProgress(value, today = londonFajrDate(), defaultGoal = 7) {
  let raw = value;
  try {
    if (typeof raw === 'string') raw = JSON.parse(raw);
  } catch {
    raw = null;
  }
  const source = raw?.version === FAJR_PROGRESS_SCHEMA_VERSION ? raw : {};
  const days = [
    ...new Set(
      Array.isArray(source.days)
        ? source.days.filter((day) => validFajrDate(day) && day <= today)
        : [],
    ),
  ]
    .sort()
    .slice(-366);
  const lessons = FAJR_LESSONS.map((lesson) => lesson.id).filter(
    (id) => Array.isArray(source.lessons) && source.lessons.includes(id),
  );
  return {
    version: FAJR_PROGRESS_SCHEMA_VERSION,
    goal: source.goal === 7 || source.goal === 14 ? source.goal : defaultGoal === 14 ? 14 : 7,
    days,
    lessons,
  };
}

// Explicit, versioned reducer can be reused by an opt-in member-progress adapter.
// No profile, child name, attendance claim or prayer record belongs in this model.
export function updateFajrProgress(current, action, today = londonFajrDate()) {
  const state = normaliseFajrProgress(current, today);
  if (action.type === 'goal' && [7, 14].includes(action.goal))
    return { ...state, goal: action.goal };
  if (action.type === 'step' && validFajrDate(today))
    return { ...state, days: [...new Set([...state.days, today])].sort().slice(-366) };
  if (action.type === 'undo') return { ...state, days: state.days.filter((day) => day !== today) };
  if (action.type === 'learn' && FAJR_LESSONS.some((lesson) => lesson.id === action.id))
    return { ...state, lessons: [...new Set([...state.lessons, action.id])] };
  if (action.type === 'reset') return { ...state, days: [], lessons: [] };
  return state;
}

export function earnedFajrBadges(progress) {
  const state = normaliseFajrProgress(progress);
  return FAJR_BADGES.filter(
    (badge) =>
      ({
        'first-light': state.days.length >= 1,
        'curious-mind': state.lessons.length === FAJR_LESSONS.length,
        'growing-glow': state.days.length >= 7,
        'dawn-explorer': state.days.length >= 14,
      })[badge.id],
  );
}

export function nextFajrTimes(todayRow, tomorrowRow, now = new Date()) {
  const today = londonFajrDate(now);
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
  const sunrise = normalizeClock(todayRow?.sunrise);
  const next = new Date(`${today}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const tomorrow = next.toISOString().slice(0, 10);
  if (todayRow?.d_date === today && sunrise && clock >= sunrise && tomorrowRow?.d_date === tomorrow)
    return { label: 'Tomorrow at JIC', row: tomorrowRow };
  return { label: 'Today at JIC', row: todayRow?.d_date === today ? todayRow : null };
}
