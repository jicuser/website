import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as model from '../src/features/prayer-spaces/model.js';
import * as layout from '../src/features/prayer-spaces/layout.js';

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
    './layout': layout,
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
  assert.doesNotMatch(
    html,
    /Design concept based|Final dimensions|£24,350|<progress|Proposed prayer hall design/,
  );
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

test('home preserves the saved measured hall footprint and architectural features', () => {
  const html = renderFeature({
    layout: {
      measured: true,
      frontRightChamferWidth: 2,
      frontRightChamferDepth: 1,
      pillars: [{ id: 'P-home', x: 4, z: 4, width: 0.4, depth: 0.4 }],
      doors: [{ id: 'D-home', wall: 'front', offset: 2, width: 1.6, height: 2.1, leaves: 2 }],
    },
  });
  assert.match(html, /role="img" aria-label="Proposed prayer hall wire map"/);
  assert.match(html, /data-layout-pillar="P-home"/);
  assert.match(html, /data-layout-door="D-home"/);
  assert.match(html, /data-layout-footprint="true"/);
  assert.doesNotMatch(html, /Concept layout|measurements to be confirmed/);
  assert.match(html, /href="\/fund-a-prayer-space"[^>]*>.*Explore prayer spaces/);
});

test('an unmeasured home uses the outline artwork without displaying an estimated layout notice', () => {
  const html = renderFeature();
  assert.match(html, /src="\/brand\/prayer-hall\/wireframe.svg"/);
  assert.match(html, /alt="JIC prayer hall wireframe based on the ground-floor drawing"/);
  assert.doesNotMatch(html, /Concept layout|data-layout-pillar/);
});
