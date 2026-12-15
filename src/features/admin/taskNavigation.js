const normalise = (value) =>
  String(value)
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Common staff requests route to the existing permission-checked editor, not a write action. */
const ACTION_INTENTS = [
  {
    id: 'learning',
    direct: true,
    pattern:
      /\b(madrasah|madrassah|learning|class|classes)\b.*\b(manage|management|admissions|students|register|registers)\b|\b(manage|management|admissions)\b.*\b(madrasah|madrassah|learning|class|classes)\b/,
  },
  {
    id: 'users',
    view: 'requests',
    direct: true,
    pattern:
      /\b(account|accounts|sign up|signup|registration)\b.*\b(request|requests|pending|approve|approval|create)\b|\b(request|requests|pending|approve|approval|create)\b.*\b(account|accounts|sign up|signup)\b/,
  },
  {
    id: 'users',
    view: 'data',
    pattern:
      /\b(account|accounts|member|members|people|profile|profiles|family)\b.*\b(csv|excel|import|export)\b|\b(csv|excel|import|export)\b.*\b(account|accounts|member|members|people|profile|profiles|family)\b/,
  },
  ...[
    ['staff', 'staff'],
    ['volunteers', 'volunteer|volunteers'],
    ['madrasah', 'madrasah|madrassah|teacher|teachers|student|students|parent|parents'],
    ['committee', 'committee|trustee|trustees'],
    ['members', 'member|members'],
  ].map(([groupFilter, words]) => ({
    id: 'users',
    view: 'accounts',
    groupFilter,
    direct: true,
    pattern: new RegExp(
      `\\b(${words})\\b.*\\b(accounts?|directory|logins?)\\b|\\b(accounts?|directory|logins?)\\b.*\\b(${words})\\b|^(${words})$`,
    ),
  })),
  {
    id: 'team',
    pattern:
      /\b(founder|founders|committee|trustee|trustees|biography|team profile|staff profile)\b/,
  },
  { id: 'livestream', direct: true, pattern: /\b(livestream|live stream|website stream|website broadcast)\b/ },
  { id: 'tv', direct: true, pattern: /\b(tv|screen|screens|display|scene|broadcast)\b/ },
  {
    id: 'prayer_space',
    tab: 'layout',
    pattern: /\b(pillar|pillars|qibla|floor plan|hall layout|door positions|window positions)\b/,
  },
  {
    id: 'prayer_space',
    tab: 'sponsors',
    pattern:
      /\b(assign|assigned|anonymous|anonymity|sponsor|sponsorship|funded)\b.*\b(space|spaces)\b|\b(prayer space|prayer spaces)\b.*\b(assign|assigned|anonymous|sponsor|sponsorship|funded)\b/,
  },
  { id: 'prayer_space', pattern: /\b(prayer space|prayer spaces|appeal|landing page)\b/ },
  {
    id: 'fajr_club',
    pattern:
      /\b(rijal ul fajir|rijal ul fajr|rijal|fajr club|fajar club|fajir club|fajr campaign|fajr journey)\b/,
  },
  {
    id: 'prayer',
    view: 'design',
    pattern:
      /\b(download|downloads|pdf|print|wallpaper)\b.*\b(timetable|prayer|salah|month)\b|\b(timetable|prayer|salah)\b.*\b(download|downloads|pdf|print|wallpaper|colour|colours|design)\b/,
  },
  { id: 'prayer', view: 'jummah', pattern: /\b(jummah|jumuah|friday prayer)\b/ },
  { id: 'prayer', view: 'additional', pattern: /\b(zawal|zawwal|sunset)\b/ },
  { id: 'prayer', view: 'csv', pattern: /\b(csv|import timetable)\b/ },
  { id: 'prayer', view: 'month', pattern: /\b(timetable|monthly times|month times)\b/ },
  {
    id: 'prayer',
    pattern: /\b(prayer times|asr|fajr|dhuhr|zuhr|maghrib|isha|jamaat|jamaah|iqamah|adhan|azan|salah)\b/,
  },
  {
    id: 'ramadan',
    view: 'programme',
    pattern: /\bramadan\b.*\b(programme|program)\b|\b(programme|program)\b.*\bramadan\b/,
  },
  { id: 'ramadan', view: 'bookings', pattern: /\b(ramadan|iftar|suhoor|daily giving)\b/ },
  { id: 'forms', pattern: /\b(form|forms|response|responses|questionnaire|application)\b/ },
  {
    id: 'users',
    pattern:
      /\b(staff|teacher account|user|users|member|members|volunteer|permission|login|account|accounts|family|children)\b/,
  },
];

/** Search only tasks permitted to this account; action queries navigate, never mutate. */
export function findAdminTasks(sections, can, search = '') {
  const cleaned = normalise(search);
  const words = cleaned.split(/\s+/).filter(Boolean);
  const isAction =
    /\b(add|create|make|change|edit|update|set|manage|remove|delete|show|publish|assign|open|find|new|download|print|import|export|approve|review|pending|invite)\b/.test(
      cleaned,
    );
  const intent = ACTION_INTENTS.find(
    ({ pattern, id, direct }) =>
      (direct ||
        isAction ||
        ['prayer', 'prayer_space', 'ramadan', 'fajr_club', 'tv'].includes(id)) &&
      pattern.test(cleaned),
  );
  return sections
    .filter((item) => {
      if (item.id === 'dashboard' || !canUseAdminSection(item, can)) return false;
      if (intent) return item.id === intent.id;
      const text = normalise(
        [item.name, item.description, item.group, ...(item.keywords || [])].join(' '),
      );
      return words.every((word) => text.includes(word));
    })
    .map((item) =>
      intent?.view || intent?.tab
        ? { ...item, view: intent.view, tab: intent.tab, groupFilter: intent.groupFilter }
        : item,
    );
}

/** Only known editor destinations become query parameters. */
export function adminTaskParams(section, options = {}) {
  const params = { section };
  if (
    section === 'prayer' &&
    ['month', 'daily', 'jummah', 'csv', 'additional', 'design'].includes(options.view)
  )
    params.view = options.view;
  if (section === 'prayer_space' && ['appeal', 'layout', 'sponsors'].includes(options.tab))
    params.tab = options.tab;
  if (
    section === 'ramadan' &&
    ['bookings', 'programme', 'setup', 'visibility'].includes(options.view)
  )
    params.view = options.view;
  if (section === 'users') {
    if (['requests', 'accounts', 'access', 'data'].includes(options.view))
      params.view = options.view;
    const accountGroup = options.groupFilter ?? options.group;
    if (['all', 'staff', 'volunteers', 'madrasah', 'committee', 'members'].includes(accountGroup))
      params.group = accountGroup;
  }
  return params;
}

/** Keep entry links within the destinations available to this staff member. */
export function getAdminEntrySections(sectionIds) {
  const overviewSection = sectionIds.includes('dashboard') ? 'dashboard' : null;
  return {
    defaultSection: overviewSection || sectionIds[0] || 'dashboard',
    overviewSection,
  };
}

/** Related editors use the same permission checks as the main navigation. */
export function getAdminWorkspaceTools(sections, can, active) {
  const current = sections.find((item) => item.id === active);
  if (!current || current.id === 'dashboard' || !canUseAdminSection(current, can)) return [];
  return sections.filter(
    (item) => item.id !== active && item.group === current.group && canUseAdminSection(item, can),
  );
}
import { canUseAdminSection } from '../../content/adminNavigation.js';
