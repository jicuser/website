import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import ts from 'typescript';
import * as fajrModel from '../src/features/fajr-club/model.js';
import * as ramadanModel from '../src/features/ramadan/model.js';
import * as programme from '../src/features/ramadan/programme.js';
import * as calendar from '../src/lib/bookingCalendar.js';
import * as timetable from '../src/lib/timetable.js';
import * as prayerSpaceModel from '../src/features/prayer-spaces/model.js';
import { filterServices, getVisibleServices } from '../src/features/services/catalog.js';
import { buildHubCards } from '../src/features/services/hubLayout.js';
import { searchPages } from '../src/lib/siteSearch.js';

const require = createRequire(import.meta.url);
const empty = () => null;
const link = empty;
const text = (node) => {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(text).join('');
  return node?.props ? text(node.props.children) : '';
};

// Exercise page state and its real event handlers without a browser or network calls.
function pageHarness(file, dependencies, props) {
  const state = [];
  let cursor = 0;
  const imports = {
    react: {
      ...React,
      useState: (initial) => {
        const index = cursor++;
        if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
        return [
          state[index],
          (value) => {
            state[index] = typeof value === 'function' ? value(state[index]) : value;
          },
        ];
      },
      useMemo: (factory) => factory(),
      useEffect: () => {},
      useRef: (value) => ({ current: value }),
    },
    'react-router-dom': { Link: link, useLocation: () => ({ pathname: '/fajr-club', search: '' }) },
    'lucide-react': require('lucide-react'),
    ...dependencies,
  };
  const code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: {
      jsx: ts.JsxEmit.React,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const module = { exports: {} };
  new Function('require', 'window', 'module', 'exports', code)(
    (name) => {
      assert.ok(name in imports, `Unresolved dependency ${name}`);
      return imports[name];
    },
    { location: { origin: 'https://jic.example' } },
    module,
    module.exports,
  );
  return () => {
    cursor = 0;
    const elements = [];
    const visit = (node) => {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== 'object') return;
      elements.push(node);
      visit(node.props?.children);
    };
    visit(module.exports.default(props));
    return elements;
  };
}

function fajr({ user = null, loading = false, days = [], config = {} } = {}) {
  return pageHarness('../src/features/fajr-club/FajrClubPage.jsx', {
    '@/context/AuthContext': { useAuth: () => ({ user, loading, can: () => false }) },
    '@/context/ContentContext': {
      useContent: () => ({ getContent: () => JSON.stringify(config) }),
    },
    '@/context/PrayerTimesContext': {
      usePublicPrayerTimes: () => ({ currentDate: new Date('2027-02-09T10:00:00Z') }),
    },
    '@/lib/timetable': timetable,
    '@/components/icons/JicTopicIcon': empty,
    '@/components/HeroAtmosphere': { PageAtmosphere: empty },
    './model': fajrModel,
    './useFajrProgress': () => ({
      today: '2027-02-09',
      progress: { version: 1, goal: 7, days, lessons: [] },
      storageKind: user ? 'account' : undefined,
      update: () => {},
      disabled: loading,
    }),
    './FajrArt': { DawnArt: empty, BadgeArt: empty },
    './FajrAttendance': empty,
    './FajrInvitation': empty,
    './fajr-club.css': {},
  })();
}

test('Fajr opens holiday dates and children’s breakfast details without an account', () => {
  const guest = fajr();
  assert.match(text(guest[0]), /Rijāl ul-Fajr/);
  const main = guest.find((node) => node.props?.className === 'fajr-button fajr-button-gold');
  assert.equal(text(main), 'Join us');
  assert.equal(main.props.href, '/forms/fajr-club-registration');
  assert.match(
    text(guest.find((node) => node.props?.id === 'fajr-mornings')),
    /Dates to be confirmed/,
  );
  assert.doesNotMatch(text(guest[0]), /No account needed/);
  assert.match(text(guest[0]), /parent or guardian stays with each child/);
  assert.match(
    text(guest.find((node) => node.props?.id === 'fajr-breakfast')),
    /Breakfast for the children/,
  );
  const support = guest.find((node) => node.props?.id === 'fajr-support');
  assert.match(text(support), /Donate towards breakfast/);
  assert.ok(
    support.props.children.some(
      (node) => node?.type === 'a' && node.props.href === '/forms/fajr-breakfast-support',
    ),
  );
  assert.ok(
    guest.some((node) => node.type === link && node.props.to === '/forms/fajr-club-registration'),
  );
  assert.ok(guest.some((node) => node.props?.id === 'fajr-times'));

  const member = fajr({ user: { id: 'member' }, days: ['2027-02-08'] });
  assert.equal(
    text(member.find((node) => node.props?.className === 'fajr-button fajr-button-gold')),
    'Join us',
  );
  for (const view of [guest, member]) {
    assert.equal(
      view.filter((node) => node.type === link && node.props.to === '/portal?view=fajr').length,
      0,
    );
    assert.equal(view.filter((node) => node.props?.href === '#fajr-journey').length, 0);
  }
});

test('Fajr displays staff-authored family attendance guidance once in the family step', () => {
  const familyNote = 'Parents stay with children and collect breakfast from the side hall.';
  const page = fajr({ config: { familyNote } });
  const steps = page.find((node) => node.props?.className === 'fajr-holiday-steps');
  assert.ok(text(steps).includes(familyNote));
  assert.equal(text(page[0]).split(familyNote).length - 1, 1);
});

test('Fajr account prompts wait for identity and journey links respect the page switch', () => {
  const busy = fajr({ loading: true });
  assert.equal(
    busy.filter((node) => node.type === link && node.props.to === '/portal?view=fajr').length,
    0,
  );
  const hidden = fajr({ config: { showJourney: false } });
  assert.equal(hidden.filter((node) => node.props?.href === '#fajr-journey').length, 0);
  assert.equal(
    hidden.filter((node) => node.type === link && node.props.to === '/portal?view=fajr').length,
    0,
  );
  assert.ok(hidden.some((node) => node.props?.href === '#fajr-times'));
});

function ramadan({ now = '2027-02-09T10:00:00Z', season = true, rows = [] } = {}) {
  return pageHarness(
    '../src/features/ramadan/RamadanHub.jsx',
    {
      '@/context/ContentContext': {
        useContent: () => ({ getContent: (_key, fallback) => fallback }),
      },
      '@/lib/pageVisibility': { isPageVisible: () => true },
      '@/components/shell/PageMetadata': empty,
      '@/components/icons/JicTopicIcon': empty,
      '@/components/HeroAtmosphere': { PageAtmosphere: empty },
      '@/hooks/useDisplayClock': () => new Date(now),
      '@/lib/bookingCalendar': calendar,
      '@/lib/timetable': timetable,
      '@/lib/printTable': { printTable: () => {} },
      '@/features/prayer-spaces/model': prayerSpaceModel,
      './model': ramadanModel,
      './programme': programme,
      './useRamadanTimetable': () => ({ rows, loading: false }),
      '@/styles/ramadan-hub.css': {},
      '@/styles/journey-design.css': {},
    },
    {
      state: {
        loading: false,
        data: season
          ? {
              season: {
                id: 'ramadan-test',
                title: 'Ramadan',
                start_date: '2027-02-08',
                day_count: 30,
                programme: {
                  dates_confirmed: true,
                  reading_plan_enabled: false,
                  prayer_space_enabled: false,
                },
              },
            }
          : {},
      },
    },
  );
}

test('Ramadan browsing announces its date and the today action restores the current London day', () => {
  const render = ramadan({
    rows: [{ d_date: '2027-02-09', fajr_begins: '05:42', maghrib_begins: '17:08' }],
  });
  let page = render();
  assert.equal(page.find((node) => node.type === 'select').props.value, '2027-02-09');
  assert.match(
    text(page.find((node) => node.props?.className === 'ramadan-selected-day')),
    /Today · 2 Ramadan/,
  );
  page.find((node) => node.type === 'select').props.onChange({ target: { value: '2027-02-10' } });
  page = render();
  assert.match(
    text(page.find((node) => node.props?.className === 'ramadan-selected-day')),
    /3 Ramadan/,
  );
  assert.ok(
    page.some(
      (node) =>
        node.props?.role === 'status' &&
        text(node).includes('Times for this day have not been published.'),
    ),
  );
  const back = page.find((node) => node.type === 'button' && text(node).includes('Back to today'));
  back.props.onClick();
  page = render();
  assert.equal(page.find((node) => node.type === 'select').props.value, '2027-02-09');
  assert.equal(
    page.some((node) => node.type === 'button' && text(node).includes('Back to today')),
    false,
  );
  assert.equal(
    page.some(
      (node) =>
        node.props?.role === 'status' &&
        text(node).includes('Times for this day have not been published.'),
    ),
    false,
  );
});

test('Ramadan without a season does not manufacture a day or a current-day action', () => {
  const page = ramadan({ season: false })();
  assert.equal(
    page.some((node) => node.props?.className === 'ramadan-selected-day'),
    false,
  );
  assert.equal(
    page.some((node) => node.type === 'button' && text(node).includes('Back to today')),
    false,
  );
});

test('Fajr is findable in the existing Hub group and obeys both page and group visibility', () => {
  assert.deepEqual(
    filterServices({ query: 'fajr' }).map((item) => item.to),
    ['/fajr-club'],
  );
  const groups = buildHubCards(getVisibleServices());
  assert.equal(groups.length, 7);
  assert.ok(groups.find((group) => group.id === 'youth').serviceIds.includes('fajr'));
  const hiddenPage = (key, fallback) => (key === 'page-visibility:/fajr-club' ? 'false' : fallback);
  assert.deepEqual(filterServices({ query: 'fajr', getContent: hiddenPage }), []);
  assert.equal(
    buildHubCards(getVisibleServices(hiddenPage)).some((group) =>
      group.serviceIds.includes('fajr'),
    ),
    false,
  );
  assert.equal(
    buildHubCards(getVisibleServices(), { hidden: ['youth'] }).some((group) =>
      group.serviceIds.includes('fajr'),
    ),
    false,
  );
  for (const [query, path] of [
    ['Rijal ul Fajir', '/fajr-club'],
    ['Fajr Club', '/fajr-club'],
    ['family morning', '/fajr-club'],
    ['ramadan reading plan', '/ramadan'],
    ['prayer space sponsorship', '/fund-a-prayer-space'],
  ])
    assert.ok(
      searchPages(query).some((item) => item.path === path),
      query,
    );
});
