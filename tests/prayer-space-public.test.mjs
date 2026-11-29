import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as model from '../src/features/prayer-spaces/model.js';
import * as layout from '../src/features/prayer-spaces/layout.js';
import * as sharing from '../src/features/prayer-spaces/share.js';
import * as giving from '../src/features/prayer-spaces/giving.js';

const require = createRequire(import.meta.url);
const compiled = ts.transpileModule(
  readFileSync(
    new URL('../src/features/prayer-spaces/PrayerSpacePage.jsx', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      jsx: ts.JsxEmit.React,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  },
).outputText;
const defaultModule = (value) => ({ __esModule: true, default: value });

function renderPage(config = {}, campaign = null, { hidden = [], query = '' } = {}) {
  const mod = { exports: {} };
  const dependencies = {
    react: React,
    'lucide-react': require('lucide-react'),
    'react-router-dom': {
      Link: ({ to, children, ...props }) =>
        React.createElement('a', { ...props, href: to }, children),
      useSearchParams: () => [new URLSearchParams(query)],
    },
    '@/context/ContentContext': {
      useContent: () => ({ getContent: () => JSON.stringify(config) }),
    },
    '@/lib/pageVisibility': { isPageVisible: (_get, path) => !hidden.includes(path) },
    '@/components/shell/PageMetadata': defaultModule(() => null),
    './model': model,
    './layout': layout,
    './share': sharing,
    './giving': giving,
    './usePrayerSpaceCampaign': defaultModule(() => ({ campaign, loading: false, error: '' })),
    './PrayerSpaceDialog': defaultModule(() => null),
    './HallViewer': defaultModule(({ layout: hall }) =>
      React.createElement('div', {
        'data-hall-width': hall.width,
        'data-centre-aisles': hall.aisles.filter((item) => item.id === 'central').length,
        'data-slots': hall.slots.length,
      }),
    ),
    './SpaceDetail': defaultModule(({ layout: hall }) =>
      React.createElement('div', { 'data-space-height': hall.height }),
    ),
    './prayer-spaces.css': {},
  };
  new Function('require', 'module', 'exports', compiled)(
    (name) => {
      assert.ok(name in dependencies, `Unresolved ${name}`);
      return dependencies[name];
    },
    mod,
    mod.exports,
  );
  return renderToStaticMarkup(React.createElement(mod.exports.default));
}

const campaign = {
  slug: 'prayer-hall',
  status: 'published',
  title: 'Our prayer hall appeal',
  reference: 'JIC-APPEAL',
  target_pence: 10000000,
  raised_pence: 432123,
};

test('public appeal is usable without displaying invented donations, design instructions or the reference photo', () => {
  const html = renderPage();
  assert.match(html, /Donate to JIC/);
  assert.match(html, /data-centre-aisles="0"/);
  assert.doesNotMatch(
    html,
    /£24,350|£1,000|Example funding|Selected example|material reference|wudu-reference|Interactive layout study|Adjust the layout estimates/i,
  );
  assert.doesNotMatch(html, /aria-label="Campaign progress"/);
  assert.doesNotMatch(html, /Current hall/);
  assert.match(html, /href="\/space"/);
});

test('saved page content and geometry are used together; old shared dimensions cannot override staff settings', () => {
  const html = renderPage(
    {
      page: {
        title: 'Our new prayer hall',
        heroImage: '/images/approved-hall.webp',
        intro: 'A place for everyone.',
      },
      layout: { width: 20, height: 2.9, measured: true },
    },
    null,
    { query: 'w=27&h=4&space=A-002' },
  );
  assert.match(html, /<h1>Our new prayer hall<\/h1>/);
  assert.match(html, /src="\/images\/approved-hall.webp"/);
  assert.match(html, /data-hall-width="20"/);
  assert.match(html, /data-space-height="2.9"/);
  assert.match(html, /<h3>A-002<\/h3>/);
  assert.match(html, /Measured layout/);
});

test('only the linked visible campaign supplies totals and the approved full-space amount', () => {
  const config = { campaignSlug: campaign.slug, unitTargetPence: 75000 };
  const html = renderPage(config, campaign);
  assert.match(html, /£4,321.23/);
  assert.match(html, /£750/);
  assert.match(html, /Support this appeal/);
  for (const hidden of [['/fundraise'], ['/fundraise/prayer-hall']]) {
    const hiddenHtml = renderPage(config, campaign, { hidden });
    assert.doesNotMatch(hiddenHtml, /£4,321.23|£750|Support this appeal/);
    assert.match(hiddenHtml, /Donate to JIC/);
  }
  assert.doesNotMatch(renderPage({ ...config, campaignSlug: 'other' }, campaign), /£4,321.23|£750/);
});

test('closed campaigns retain their real progress without offering a contribution or invented space balance', () => {
  const html = renderPage(
    { campaignSlug: campaign.slug, unitTargetPence: 75000 },
    { ...campaign, status: 'closed' },
  );
  assert.match(html, /£4,321.23/);
  assert.match(html, /View campaign/);
  assert.doesNotMatch(html, /Support this appeal|Or choose your amount|Full space/);
  assert.doesNotMatch(html, /Choose an amount and use the campaign/);
  assert.match(html, /This campaign is closed/);
});

test('fundraiser creation visibility is respected independently of the campaign listing', () => {
  assert.doesNotMatch(
    renderPage({}, null, { hidden: ['/fundraise/new'] }),
    /href="\/fundraise\/new"/,
  );
});

test('a hidden giving page does not expose a substitute payment form', () => {
  assert.doesNotMatch(
    renderPage({}, null, { hidden: ['/donate'] }),
    /Or choose your amount|Donate to JIC/,
  );
});

test('contribution amounts preserve pennies and reject ambiguous or out-of-range input', () => {
  for (const [value, expected] of [
    ['0.01', 1],
    ['25', 2500],
    ['1000.29', 100029],
    ['1000000', 100000000],
  ])
    assert.equal(giving.parsePrayerContributionPence(value), expected);
  for (const value of ['', '0', '-1', '1e3', '1.001', '1000000.01', '£50', '1,000', Infinity, null])
    assert.equal(giving.parsePrayerContributionPence(value), null);
});

test('payment instructions preserve the existing campaign reference and never invent a space allocation reference', () => {
  const config = model.readPrayerSpaceConfig({
    campaignSlug: campaign.slug,
    unitTargetPence: 75000,
  });
  const visible = { donate: true, fundraise: true, campaign: true };
  const destination = giving.prayerGivingDestination(config, campaign, visible);
  assert.equal(destination.reference, 'JIC-APPEAL');
  assert.equal(destination.canGive, true);
  assert.equal(
    giving.prayerGivingDestination(config, { ...campaign, status: 'closed' }, visible).canGive,
    false,
  );
  assert.equal(
    giving.prayerGivingDestination(config, { ...campaign, reference: '' }, visible).canGive,
    false,
  );
  const fallback = giving.prayerGivingDestination(config, campaign, {
    ...visible,
    campaign: false,
  });
  assert.equal(fallback.reference, 'JIC-DONATION');
  assert.equal(fallback.unitTargetPence, null);
  assert.equal(fallback.campaign, null);
});
