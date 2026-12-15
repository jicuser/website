import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import * as calendar from '../src/lib/bookingCalendar.js';
import * as formJourney from '../src/lib/publicFormJourney.js';
import * as model from '../src/features/ramadan/model.js';
import * as amounts from '../src/features/operations/model.js';
import * as booking from '../src/features/ramadan/publicBooking.js';
import * as programme from '../src/features/ramadan/programme.js';

const require = createRequire(import.meta.url);
const defaultModule = (value) => ({ __esModule: true, default: value });
function component(name, dependencies) {
  const mod = { exports: {} };
  const source = ts.transpileModule(
    readFileSync(new URL(`../src/features/ramadan/${name}.jsx`, import.meta.url), 'utf8'),
    {
      compilerOptions: {
        jsx: ts.JsxEmit.React,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    },
  ).outputText;
  new Function('require', 'module', 'exports', source)(
    (path) => {
      if (path.endsWith('.css')) return {};
      assert.ok(path in dependencies, `Unresolved ${name} dependency: ${path}`);
      return dependencies[path];
    },
    mod,
    mod.exports,
  );
  return mod.exports.default;
}
const base = {
  react: React,
  'lucide-react': require('lucide-react'),
  '@/lib/bookingCalendar': calendar,
  '@/lib/publicFormJourney': formJourney,
  '@/features/operations/model': amounts,
  './model': model,
  './publicBooking': booking,
  './programme': programme,
};
const key = component('SponsorshipKey', base);
const keyModule = {
  __esModule: true,
  default: key,
  SponsorshipMark: ({ status }) => React.createElement('span', { 'data-status': status }),
};
const month = component('SponsorshipMonth', { ...base, './SponsorshipKey': keyModule });
const range = component('SponsorshipRange', base);
const Request = component('PublicSponsorshipRequest', {
  ...base,
  '@/components/HumanCheck': defaultModule(
    React.forwardRef(() => React.createElement('span', { 'data-human-check': 'true' })),
  ),
});
const season = {
  id: 'season-one',
  title: 'Saved Ramadan',
  start_date: '2027-02-09',
  day_count: 30,
  iftar_target_pence: 20000,
  daily_target_pence: 334,
};

function renderPage({
  kind = 'iftar',
  data = { season, settings: {} },
  loading = false,
  error = '',
  visible = true,
} = {}) {
  const Page = component('RamadanPage', {
    ...base,
    'react-router-dom': {
      Link: ({ to, children, ...props }) =>
        React.createElement('a', { ...props, href: to }, children),
    },
    '@/lib/supabaseClient': {
      supabase: new Proxy(
        {},
        {
          get() {
            throw new Error('Rendering must not write or query records.');
          },
        },
      ),
    },
    '@/context/ContentContext': { useContent: () => ({ getContent: () => null }) },
    '@/lib/pageVisibility': { isPageVisible: () => visible },
    './SponsorshipMonth': defaultModule(month),
    './SponsorshipKey': defaultModule(key),
    './SponsorshipRange': defaultModule(range),
    './useRamadanCalendar': defaultModule(() => ({ data, loading, error, refresh: () => {} })),
    './RamadanHub': defaultModule(() => React.createElement('section', null, 'Ramadan hub')),
    './PublicSponsorshipRequest': defaultModule(Request),
  });
  return renderToStaticMarkup(React.createElement(Page, { kind }));
}

test('public booking starts with one calendar and a disabled next action, without a second form or duplicate option menu', () => {
  const html = renderPage();
  assert.match(html, /Choose your days/);
  assert.equal((html.match(/class="sponsorship-month-day/g) || []).length, 30);
  assert.match(html, /disabled="">Continue/);
  assert.match(html, /Suggested sponsorship: £200\.00/);
  assert.doesNotMatch(
    html,
    /<form|Sponsorship view|Show all questions|Print sponsorships|sponsorship-kind-links/,
  );
  assert.match(html, /<details class="sponsorship-range-options"><summary>Select several days/);
  assert.match(html, /<details class="ramadan-public-sponsors"><summary>View sponsorships/);
});

test('meal days keep their real unavailable states and public names remain inside the collapsed list', () => {
  const html = renderPage({
    data: {
      season,
      days: [
        { kind: 'iftar', day_date: '2027-02-10', pending: 1 },
        { kind: 'iftar', day_date: '2027-02-11', confirmed: 1, names: ['Consented sponsor'] },
      ],
      day_settings: [{ kind: 'iftar', day_date: '2027-02-12', enabled: false }],
    },
  });
  for (const label of [
    'Day 2, 10 February 2027, Reserved',
    'Day 3, 11 February 2027, Sponsored',
    'Day 4, 12 February 2027, Closed',
  ]) {
    assert.match(html, new RegExp(`aria-label="${label}"[^>]*disabled=""`));
  }
  assert.match(html, /27 available/);
  assert.ok(html.indexOf('Consented sponsor') > html.indexOf('ramadan-public-sponsors'));
});

test('an unpublished season, hidden page or disabled option never shows a bookable calendar', () => {
  const empty = renderPage({ data: { season: null } });
  assert.match(empty, /Meal bookings coming soon/);
  assert.doesNotMatch(empty, /Ramadan month|<form|£5\.00|2027/);
  for (const args of [
    { visible: false },
    { data: { season, settings: { iftar_enabled: false } } },
  ]) {
    const html = renderPage(args);
    assert.match(html, /Bookings are closed/);
    assert.doesNotMatch(html, /Ramadan month|Consented sponsor|Continue/);
  }
});

test('failed or refreshing availability prevents selecting cached calendar days', () => {
  for (const args of [{ loading: true }, { error: 'Sponsorships unavailable.' }]) {
    const html = renderPage(args);
    assert.equal(
      (html.match(/class="sponsorship-month-day [^"]*"[^>]*disabled=""/g) || []).length,
      30,
    );
    assert.match(html, /disabled="">Continue/);
  }
});

test('details render as one short form with exact total, default anonymity and no immediate submit action', () => {
  const html = renderToStaticMarkup(
    React.createElement(Request, {
      kind: 'daily',
      selected: ['2027-02-09', '2027-02-10', '2027-02-11'],
      values: {
        name: 'Sponsor',
        contact: 'sponsor@example.invalid',
        amount: '3.34',
        showName: false,
      },
      onChange: () => {},
      onChangeDates: () => {},
      onSubmit: () => {},
      protection: { current: null },
    }),
  );
  assert.match(html, /£10\.02/);
  for (const field of ['sponsor-name', 'sponsor-contact', 'sponsor-amount'])
    assert.match(html, new RegExp(`id="${field}"`));
  assert.match(html, /Review request/);
  assert.doesNotMatch(html, /Request sponsorship|checked=""|Show all questions|Step 1 of/);
  assert.match(html, /No payment is taken here/);
  assert.match(html, /data-human-check="true"/);
});

test('request validation accepts a phone or email, and requires a valid daily pledge', () => {
  const details = {
    kind: 'daily',
    name: 'Amina Yusuf',
    contact: '+44 7123 456789',
    amount: '3.34',
  };
  assert.equal(booking.sponsorshipRequestProblem(details), null);
  assert.equal(
    booking.sponsorshipRequestProblem({ ...details, contact: 'amina@example.invalid' }),
    null,
  );
  assert.equal(
    booking.sponsorshipRequestProblem({ ...details, amount: '' }).field,
    'sponsor-amount',
  );
  assert.equal(
    booking.sponsorshipRequestProblem({ ...details, amount: '1.999' }).field,
    'sponsor-amount',
  );
  assert.equal(
    booking.sponsorshipRequestProblem({ ...details, contact: 'invalid' }).field,
    'sponsor-contact',
  );
  assert.equal(booking.sponsorshipRequestProblem({ ...details, name: 'A' }).field, 'sponsor-name');
  assert.equal(booking.sponsorshipRequestProblem({ ...details, kind: 'iftar', amount: '' }), null);
});

test('pledge totals retain pennies and never invent an unknown or invalid amount', () => {
  assert.equal(booking.sponsorshipPledge('3.34', 3), 1002);
  assert.equal(booking.sponsorshipPledge('0.01', 30), 30);
  for (const amount of ['', '0', '-1', 'NaN', '3.333', '1000001'])
    assert.equal(booking.sponsorshipPledge(amount, 3), null);
  for (const count of [0, 31, 2.5]) assert.equal(booking.sponsorshipPledge('5', count), null);
});
