import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as model from '../src/features/prayer-spaces/model.js';

const require = createRequire(import.meta.url);
const compiled = ts.transpileModule(
  readFileSync(
    new URL('../src/features/prayer-spaces/PrayerSpaceHomeSection.jsx', import.meta.url),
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

function renderFeature(config = {}, campaign = null, hidden = []) {
  const mod = { exports: {} };
  const dependencies = {
    react: React,
    'lucide-react': require('lucide-react'),
    'react-router-dom': {
      Link: ({ to, children, ...props }) =>
        React.createElement('a', { ...props, href: to }, children),
    },
    '@/context/ContentContext': {
      useContent: () => ({ getContent: (_key, fallback) => JSON.stringify(config) || fallback }),
    },
    '@/lib/pageVisibility': { isPageVisible: (_get, path) => !hidden.includes(path) },
    './model': model,
    './usePrayerSpaceCampaign': {
      __esModule: true,
      default: () => ({ campaign, loading: false, error: '' }),
    },
    './prayer-space-home.css': {},
  };
  new Function('require', 'module', 'exports', compiled)(
    (name) => {
      assert.ok(name in dependencies, `Unresolved dependency ${name}`);
      return dependencies[name];
    },
    mod,
    mod.exports,
  );
  return renderToStaticMarkup(React.createElement(mod.exports.default));
}

const campaign = {
  slug: 'our-hall',
  title: 'Our prayer hall',
  status: 'published',
  raised_pence: 123456,
  target_pence: 10000000,
};

test('homepage feature uses saved public copy and image and respects its publishing switches', () => {
  const config = {
    page: {
      title: 'A shared prayer hall',
      intro: 'Help our community.',
      heroImage: '/images/approved-hall.webp',
      heroCaption: '',
    },
  };
  const html = renderFeature(config);
  assert.match(html, /A shared prayer hall/);
  assert.match(html, /Help our community\./);
  assert.match(html, /src="\/images\/approved-hall.webp"/);
  assert.doesNotMatch(html, /Design concept based|Final dimensions|£24,350|<progress|<figcaption/);
  assert.equal(renderFeature({ ...config, homeEnabled: false }), '');
  assert.equal(renderFeature(config, null, ['/fund-a-prayer-space']), '');
});

test('homepage shows only matching public visible campaign totals with valid integer pence', () => {
  const config = { campaignSlug: campaign.slug };
  assert.match(renderFeature(config, campaign), /£1,234\.56/);
  for (const invalid of [
    null,
    { ...campaign, slug: 'other' },
    { ...campaign, status: 'pending' },
    { ...campaign, raised_pence: -1 },
    { ...campaign, raised_pence: null },
    { ...campaign, target_pence: 0 },
  ])
    assert.doesNotMatch(renderFeature(config, invalid), /<progress/);
  for (const hidden of [['/fundraise'], ['/fundraise/our-hall']])
    assert.doesNotMatch(renderFeature(config, campaign, hidden), /£1,234\.56|<progress/);
});

test('a hidden fundraiser creation route removes only its CTA, keeping visible real progress', () => {
  const html = renderFeature({ campaignSlug: campaign.slug }, campaign, ['/fundraise/new']);
  assert.doesNotMatch(html, /Start a fundraiser/);
  assert.match(html, /£1,234\.56/);
  assert.match(html, /Donate to JIC/);
  assert.doesNotMatch(renderFeature({}, null, ['/donate']), /Donate to JIC/);
});
