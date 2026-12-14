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
import * as donationEnquiries from '../src/lib/donationEnquiries.js';
import * as fundingPresentation from '../src/features/prayer-spaces/fundingPresentation.js';
import * as fundingVisual from '../src/features/prayer-spaces/funding-visual.js';
import { readPrayerSpaceFundingResponse } from '../src/features/prayer-spaces/funding.js';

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

const detailCompiled = ts.transpileModule(
  readFileSync(new URL('../src/features/prayer-spaces/SpaceDetail.jsx', import.meta.url), 'utf8'),
  {
    compilerOptions: {
      jsx: ts.JsxEmit.React,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  },
).outputText;
const detailModule = { exports: {} };
const detailDependencies = {
  react: React,
  'lucide-react': require('lucide-react'),
  './FundingGlass': defaultModule(({ spaceId }) =>
    React.createElement('svg', { 'aria-label': `Glass volume ${spaceId}` }),
  ),
  './funding-visual': fundingVisual,
  './giving': giving,
  './hall-viewer.css': {},
  './space-detail.css': {},
};
new Function('require', 'module', 'exports', detailCompiled)(
  (name) => {
    assert.ok(name in detailDependencies, `Unresolved detail dependency ${name}`);
    return detailDependencies[name];
  },
  detailModule,
  detailModule.exports,
);
const RealSpaceDetail = detailModule.exports.default;

function renderPage(
  config = {},
  campaign = null,
  { hidden = [], query = '', funding = {}, onFundingRequest = () => {}, embedded = false } = {},
) {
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
    '@/components/icons/JicTopicIcon': defaultModule(() => null),
    '@/components/HeroAtmosphere': { PageAtmosphere: () => null },
    '@/lib/donationEnquiries': donationEnquiries,
    './model': model,
    './layout': layout,
    './share': sharing,
    './giving': giving,
    './fundingPresentation': fundingPresentation,
    './usePrayerSpaceCampaign': defaultModule(() => ({ campaign, loading: false, error: '' })),
    './usePrayerSpaceFunding': defaultModule((slug, enabled) => {
      onFundingRequest({ slug, enabled });
      return {
        byId: {},
        spaces: [],
        loading: false,
        error: '',
        refresh: () => {},
        catalogReady: false,
        ...funding,
      };
    }),
    './PrayerSpaceDialog': defaultModule(() => null),
    // The public-page unit harness uses a small SVG test double for the
    // shared home-page wireframe; browser tests exercise the real projection.
    './PrayerSpaceHomeSection': {
      HallWirePreview: ({ layout: hall }) =>
        React.createElement('svg', {
          'aria-label': 'Proposed prayer hall wire map',
          'data-hero-layout-width': hall.width,
          'data-hero-layout-slots': hall.slots.length,
        }),
    },
    './HallViewer': defaultModule(({ layout: hall, selectedId, statusById }) =>
      React.createElement('div', {
        'data-hall-width': hall.width,
        'data-centre-aisles': hall.aisles.filter((item) => item.id === 'central').length,
        'data-slots': hall.slots.length,
        'data-selected-status': statusById[selectedId],
      }),
    ),
    './SpaceDetail': defaultModule(({ layout: hall, space, funding: selectedFunding, ...rest }) =>
      React.createElement(
        'div',
        {
          'data-space-height': hall.height,
          'data-detail-space': space.id,
          'data-detail-raised': selectedFunding?.raisedPence ?? 'unknown',
          'data-detail-target': selectedFunding?.targetPence ?? 'unknown',
          'data-detail-assignment': selectedFunding?.assignment?.displayName,
          'data-detail-sponsors': selectedFunding?.sponsors
            ?.map((person) => person.displayName)
            .join(' | '),
        },
        React.createElement(RealSpaceDetail, {
          layout: hall,
          space,
          funding: selectedFunding,
          ...rest,
        }),
      ),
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
  return renderToStaticMarkup(React.createElement(mod.exports.default, { embedded }));
}

const campaign = {
  slug: 'prayer-hall',
  status: 'published',
  title: 'Our prayer hall appeal',
  reference: 'JIC-APPEAL',
  target_pence: 10000000,
  raised_pence: 432123,
};

const verifiedFunding = (spaces) =>
  readPrayerSpaceFundingResponse({ campaign_id: 'test-campaign-id', catalog_ready: true, spaces });
const approvedConfig = { campaignSlug: campaign.slug, unitTargetPence: 75000 };

test('public appeal is usable without displaying invented donations, design instructions or the reference photo', () => {
  const html = renderPage();
  assert.match(html, /data-hero-layout-width=/);
  assert.match(html, /data-hero-layout-slots=/);
  assert.doesNotMatch(renderPage({}, null, { embedded: true }), /data-hero-layout-width=/);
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

test('appeal section shortcuts lead to existing targets and the glass detail keeps a permitted next action', () => {
  const general = renderPage();
  assert.ok(
    general.indexOf('aria-label="Prayer space page"') <
      general.indexOf('aria-label="Our prayer hall"'),
  );
  for (const target of ['explore-spaces', 'whole-space', 'space-design', 'appeal-questions']) {
    assert.match(general, new RegExp(`href="#${target}"`));
    assert.match(general, new RegExp(`id="${target}"`));
  }
  assert.match(general, /id="prayer-contribution"/);
  assert.doesNotMatch(general, /href="#appeal-progress"/);
  const linked = renderPage(approvedConfig, campaign);
  assert.match(linked, /href="#appeal-progress"/);
  assert.match(linked, /id="appeal-progress"/);
  const closed = renderPage(approvedConfig, { ...campaign, status: 'closed' });
  assert.doesNotMatch(closed, /href="#prayer-contribution"|id="prayer-contribution"/);
  const noGiving = renderPage({}, null, { hidden: ['/donate', '/fundraise'] });
  assert.doesNotMatch(noGiving, /href="#prayer-contribution"|id="prayer-contribution"/);
});

test('saved page content and geometry are used together; old shared dimensions cannot override staff settings', () => {
  const html = renderPage(
    {
      page: {
        title: 'Our new prayer hall',
        heroImage: '/images/approved-hall.webp',
        intro: 'A place for everyone.',
      },
      layout: {
        width: 20,
        height: 2.9,
        measured: true,
        frontRightChamferWidth: 0.9,
        frontRightChamferDepth: 0.9,
      },
    },
    null,
    { query: 'w=27&h=4&space=A-002' },
  );
  assert.match(html, /<h1>Our new prayer hall<\/h1>/);
  assert.match(html, /src="\/images\/approved-hall.webp"/);
  assert.match(html, /data-hall-width="20"/);
  assert.match(html, /data-space-height="2.9"/);
  assert.match(html, /data-detail-space="A-002"/);
  assert.match(html, /Measured layout/);
  const unchecked = renderPage({ layout: { width: 20, height: 2.9, measured: true } });
  assert.match(unchecked, /Proposed layout/);
  assert.doesNotMatch(unchecked, /Measured layout/);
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

test('selected confirmed funding keeps exact pennies and reaches the same detail and map status', () => {
  const funding = verifiedFunding([
    {
      space_id: 'A-002',
      target_pence: 75000,
      raised_pence: 25017,
      assignment: { display_name: 'PRIVATE ORGANISER', anonymous: true },
      sponsors: [
        { display_name: 'PRIVATE DONOR', anonymous: true, amount_pence: 15000 },
        { display_name: 'The Ali family', anonymous: false, amount_pence: 10017 },
      ],
    },
  ]);
  let request;
  const html = renderPage(approvedConfig, campaign, {
    query: 'space=A-002',
    funding,
    onFundingRequest: (value) => {
      request = value;
    },
  });
  assert.deepEqual(request, { slug: campaign.slug, enabled: true });
  assert.match(html, /data-selected-status="partial"/);
  assert.match(html, /aria-label="Funding for A-002"/);
  assert.match(
    html,
    /aria-valuetext="£250\.17 received toward £750. £499\.83 remaining. With your £100, this would reach £350\.17 and leave £399\.83 remaining. This contribution has not been received."/,
  );
  assert.match(html, /data-preview-pence="10000"/);
  assert.match(html, /£399\.83 would remain/);
  assert.match(html, /£499\.83 to go/);
  assert.match(html, /Remaining amount/);
  assert.match(html, /data-detail-space="A-002"/);
  assert.match(html, /data-detail-raised="25017"/);
  assert.match(html, /data-detail-target="75000"/);
  assert.match(html, /data-detail-assignment="Anonymous"/);
  assert.match(html, /data-detail-sponsors="Anonymous \| The Ali family"/);
  assert.doesNotMatch(html, /PRIVATE ORGANISER|PRIVATE DONOR/);
});

test('a missing selected-space record stays unknown even when campaign totals or other spaces are funded', () => {
  for (const funding of [
    {},
    { loading: true },
    { error: 'Could not load funding.' },
    verifiedFunding([
      { space_id: 'A-002', target_pence: 75000, raised_pence: 50000, sponsors: [] },
    ]),
  ]) {
    const html = renderPage(approvedConfig, campaign, { query: 'space=A-001', funding });
    assert.match(html, /£4,321\.23/);
    assert.match(html, /data-selected-status="unallocated"/);
    assert.match(html, /data-detail-raised="unknown"/);
    assert.match(html, /data-detail-target="unknown"/);
    assert.match(html, /data-preview-known="false"/);
    assert.match(html, /data-preview-pence="10000"/);
    assert.doesNotMatch(
      html,
      /aria-label="Funding for A-001"|£0 received|£750 left to fund|Remaining amount/,
    );
    if (funding.error) assert.match(html, /Space funding is temporarily unavailable/);
  }
});

test('an explicitly verified zero balance is distinct from missing funding', () => {
  const funding = verifiedFunding([
    { space_id: 'A-001', target_pence: 75000, raised_pence: 0, sponsors: [] },
  ]);
  const html = renderPage(approvedConfig, campaign, { funding });
  assert.match(html, /data-selected-status="available"/);
  assert.match(html, /aria-label="Funding for A-001"/);
  assert.match(
    html,
    /aria-valuetext="£0 received toward £750. £750 remaining. With your £100, this would reach £100 and leave £650 remaining. This contribution has not been received."/,
  );
  assert.match(html, /data-detail-raised="0"/);
  assert.match(html, /data-detail-target="75000"/);
  assert.match(html, /Full space/);
});

test('a fully funded selection shows completion and does not offer a zero remaining contribution', () => {
  const funding = verifiedFunding([
    { space_id: 'A-001', target_pence: 75000, raised_pence: 75000, sponsors: [] },
  ]);
  const html = renderPage(approvedConfig, campaign, { funding });
  assert.match(html, /data-selected-status="funded"/);
  assert.match(html, /aria-valuetext="£750 received toward £750. £0 remaining."/);
  assert.match(html, /Fully funded/);
  assert.doesNotMatch(html, /Remaining amount|Full space<br/);
  assert.doesNotMatch(html, /data-preview-progress/);
});

test('hidden or unlinked campaigns cannot expose cached space funding or sponsor names', () => {
  const funding = verifiedFunding([
    {
      space_id: 'A-001',
      target_pence: 75000,
      raised_pence: 25017,
      assignment: { display_name: 'Approved organiser', anonymous: false },
      sponsors: [{ display_name: 'Approved sponsor', anonymous: false, amount_pence: 25017 }],
    },
  ]);
  for (const { config, hidden } of [
    { config: approvedConfig, hidden: ['/fundraise'] },
    { config: approvedConfig, hidden: ['/fundraise/prayer-hall'] },
    { config: { ...approvedConfig, campaignSlug: 'other-campaign' }, hidden: [] },
  ]) {
    let request;
    const html = renderPage(config, campaign, {
      hidden,
      funding,
      onFundingRequest: (value) => {
        request = value;
      },
    });
    assert.equal(request.enabled, false);
    assert.match(html, /data-selected-status="unallocated"/);
    assert.match(html, /data-detail-raised="unknown"/);
    assert.doesNotMatch(
      html,
      /£250\.17|£499\.83|Approved organiser|Approved sponsor|aria-label="Funding for A-001"/,
    );
  }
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

test('one selected workspace contains the glass, contribution and sharing without duplicated selected-space sections', () => {
  const html = renderPage({}, null, { query: 'space=B-006' });
  const selected = html.slice(html.indexOf('<aside'), html.indexOf('</aside>'));
  assert.equal((html.match(/id="whole-space"/g) || []).length, 1);
  assert.equal((html.match(/data-detail-space=/g) || []).length, 1);
  assert.equal((html.match(/id="prayer-contribution"/g) || []).length, 1);
  assert.match(selected, /Glass volume B-006/);
  assert.match(selected, /Donate to JIC/);
  assert.match(selected, /Share this space/);
  assert.doesNotMatch(html, /View the full space, funding and sponsors|A shared future/);
});

test('the embedded project hall uses the same selected workspace without another page or long supporting sections', () => {
  const html = renderPage({}, null, { embedded: true, query: 'space=B-006' });
  assert.match(html, /Explore and support the prayer hall/);
  assert.match(html, /data-detail-space="B-006"/);
  assert.match(html, /Donate to JIC/);
  assert.doesNotMatch(
    html,
    /<h1|<main|aria-label="Our prayer hall"|id="space-design"|id="appeal-questions"|Build something together/,
  );
});

test('public hall puts one choose-and-contribute workspace before optional building information', () => {
  const html = renderPage();
  assert.match(html, /1 · Choose a space/);
  assert.match(html, /2 · Your contribution/);
  assert.equal((html.match(/aria-label="Space view"/g) || []).length, 1);
  assert.equal((html.match(/aria-label="Selected prayer space"/g) || []).length, 1);
  assert.match(html, /<details class="ps-facility-details ps-container" id="hall-facilities">/);
  assert.ok(html.indexOf('id="hall-facilities"') > html.indexOf('</aside>'));
  assert.match(html, /aria-label="Building overview"/);
  assert.match(html, /aria-label="Explore mosque facilities"/);
  assert.match(html, /Wudu area/);
  assert.match(html, /Entrance &amp; office/);
  assert.match(html, /Stairs &amp; lift/);
  assert.match(html, /Early floor plan/);
  assert.doesNotMatch(html, /Hall view shortcuts|Space preview|Photos to follow|ps-immersive/);
  assert.doesNotMatch(html, /360°|£1,000/);
  assert.doesNotMatch(
    renderPage({}, null, { embedded: true }),
    /aria-label="Explore mosque facilities"/,
  );
  const funded = renderPage(approvedConfig, campaign);
  assert.ok(funded.indexOf('id="appeal-progress"') > funded.indexOf('</aside>'));
});

test('the hero offers a no-space giving route without mislabelling general donations', () => {
  const hero = (html) => html.split('class="ps-intro-actions"')[1].split('<nav')[0];
  const enabled = hero(renderPage(approvedConfig, campaign));
  assert.match(enabled, /href="\/fundraise\/prayer-hall">Give to the hall<\/a>/);
  const general = hero(renderPage());
  assert.match(general, /href="\/donate">Donate to JIC<\/a>/);
  assert.doesNotMatch(general, /Give to the hall/);
  assert.doesNotMatch(
    hero(renderPage(approvedConfig, { ...campaign, status: 'closed' })),
    /Give to the hall|Donate to JIC/,
  );
  assert.doesNotMatch(hero(renderPage({}, null, { hidden: ['/donate'] })), /Donate to JIC/);
});
