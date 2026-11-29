import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRAYER_SPACE_PAGE,
  isPrayerSpaceImageUrl,
  readPrayerSpaceConfig,
  prayerSpaceConfigDraft,
  validatePrayerSpaceDraft,
} from '../src/features/prayer-spaces/model.js';
import { normalisePrayerLayoutOptions } from '../src/features/prayer-spaces/layout.js';

const defaults = {
  version: 2,
  homeEnabled: true,
  landingEnabled: false,
  campaignSlug: '',
  unitTargetPence: null,
  confirmedSpaceCount: null,
  page: DEFAULT_PRAYER_SPACE_PAGE,
  layout: normalisePrayerLayoutOptions(),
};

test('an unconfigured appeal has no invented campaign, price, capacity or landing override', () => {
  for (const raw of [null, undefined, '', 'invalid', '[]', 'true', 'null', '{}'])
    assert.deepEqual(readPrayerSpaceConfig(raw), defaults);
  assert.equal(defaults.layout.aisleWidth, 0);
  assert.equal(defaults.layout.measured, false);
  assert.equal(defaults.page.showCurrentImage, false);
});

test('legacy settings preserve approved values while upgrading page and layout defaults', () => {
  const saved = {
    version: 1,
    homeEnabled: false,
    campaignSlug: 'support-1234',
    unitTargetPence: 100000,
    confirmedSpaceCount: 86,
  };
  const expected = { ...defaults, ...saved, version: 2 };
  assert.deepEqual(
    readPrayerSpaceConfig(
      JSON.stringify({ ...saved, raisedPence: 2435000, allocations: ['A-024'] }),
    ),
    expected,
  );
  assert.deepEqual(readPrayerSpaceConfig(saved), expected);
  assert.equal('allocations' in readPrayerSpaceConfig(saved), false);
});

test('unsafe slugs, fractional capacities and malformed monetary values cannot become public settings', () => {
  for (const campaignSlug of [
    '/donate',
    '../other',
    'https://example.com',
    'a?x=1',
    'a'.repeat(121),
    true,
  ])
    assert.equal(readPrayerSpaceConfig({ campaignSlug }).campaignSlug, '');
  for (const value of [0, -1, Infinity, '100', 2.5, Number.MAX_SAFE_INTEGER]) {
    assert.equal(readPrayerSpaceConfig({ unitTargetPence: value }).unitTargetPence, null);
    assert.equal(readPrayerSpaceConfig({ confirmedSpaceCount: value }).confirmedSpaceCount, null);
  }
});

test('editor converts exact pounds and pennies without floating point rounding', () => {
  const draft = {
    ...prayerSpaceConfigDraft(null),
    campaignSlug: 'support-a1',
    unitAmount: '1000.29',
    spaceCount: '86',
  };
  const config = validatePrayerSpaceDraft(draft);
  assert.equal(config.unitTargetPence, 100029);
  assert.equal(config.confirmedSpaceCount, 86);
  assert.deepEqual(prayerSpaceConfigDraft(config), draft);
  assert.equal(validatePrayerSpaceDraft({ ...draft, unitAmount: '0.01' }).unitTargetPence, 1);
  assert.equal(
    validatePrayerSpaceDraft({ ...draft, unitAmount: '1000000' }).unitTargetPence,
    100000000,
  );
});

test('blank optional amounts and counts remain unconfirmed', () => {
  assert.deepEqual(
    validatePrayerSpaceDraft({
      homeEnabled: true,
      campaignSlug: '',
      unitAmount: '',
      spaceCount: '',
    }),
    defaults,
  );
  assert.equal(prayerSpaceConfigDraft(defaults).unitAmount, '');
  assert.equal(prayerSpaceConfigDraft(defaults).spaceCount, '');
});

test('editor rejects invalid input instead of silently losing saved values', () => {
  const draft = prayerSpaceConfigDraft(null);
  for (const unitAmount of ['0', '-1', '1.001', '1e3', 'Infinity', '1000001', '£100', '1,000'])
    assert.throws(() => validatePrayerSpaceDraft({ ...draft, unitAmount }), /amount|pounds/);
  for (const spaceCount of ['0', '-1', '2.5', '1e2', '10001'])
    assert.throws(() => validatePrayerSpaceDraft({ ...draft, spaceCount }), /number of spaces/);
  assert.throws(() => validatePrayerSpaceDraft({ ...draft, campaignSlug: '../other' }), /campaign/);
});

test('landing and comparison options require explicit booleans', () => {
  for (const landingEnabled of ['true', 1, {}, []])
    assert.equal(readPrayerSpaceConfig({ landingEnabled }).landingEnabled, false);
  assert.equal(readPrayerSpaceConfig({ landingEnabled: true }).landingEnabled, true);
  assert.equal(
    readPrayerSpaceConfig({ page: { showCurrentImage: 'true' } }).page.showCurrentImage,
    false,
  );
});

test('edited page content and image choices survive saving without unrelated reference material', () => {
  const draft = prayerSpaceConfigDraft(null);
  draft.landingEnabled = true;
  draft.page.title = 'A space for our community';
  draft.page.heroCaption = '';
  draft.page.details.pillars = {
    title: 'Our pillars',
    body: 'A simple stone finish.',
    image: '/images/prayer-spaces/pillars.webp',
  };
  draft.layout = { ...draft.layout, width: 19, measured: true };
  const config = validatePrayerSpaceDraft(draft);
  assert.equal(config.landingEnabled, true);
  assert.equal(config.page.title, draft.page.title);
  assert.equal(config.page.heroCaption, '');
  assert.deepEqual(config.page.details.pillars, draft.page.details.pillars);
  assert.equal(config.layout.width, 19);
  assert.equal(config.layout.measured, true);
  assert.equal('wudu' in config.page, false);
  assert.deepEqual(readPrayerSpaceConfig(JSON.stringify(config)), config);
});

test('image sources accept website assets and uploaded storage images while rejecting executable and foreign sources', () => {
  for (const url of [
    '/images/prayer-spaces/hall-proposed.webp',
    'https://www.jicmasjid.org/images/prayer-spaces/hall-proposed.webp',
    'https://project.supabase.co/storage/v1/object/public/site-images/prayer-spaces/image.webp',
  ])
    assert.equal(isPrayerSpaceImageUrl(url), true, url);
  for (const url of [
    'javascript:alert(1)',
    'data:image/svg+xml,test',
    '//example.com/image.png',
    'https://attacker.example/image.png',
    'https://attacker.example/storage/v1/object/public/site-images/image.png',
    'https://user:password@www.jicmasjid.org/image.png',
    'https://www.jicmasjid.org/image.svg',
    '/images/../private/image.png',
    '/images/a\\b.png',
    '/images/foo.png" onerror="alert(1)',
  ]) {
    assert.equal(isPrayerSpaceImageUrl(url), false, url);
    assert.equal(
      readPrayerSpaceConfig({ page: { heroImage: url } }).page.heroImage,
      defaults.page.heroImage,
    );
  }
});

test('bad copy, unsafe images and invalid measured geometry are rejected on save', () => {
  const draft = prayerSpaceConfigDraft(null);
  assert.throws(
    () => validatePrayerSpaceDraft({ ...draft, page: { ...draft.page, title: ' ' } }),
    /title/,
  );
  assert.throws(
    () => validatePrayerSpaceDraft({ ...draft, page: { ...draft.page, intro: 'a'.repeat(401) } }),
    /400/,
  );
  assert.throws(
    () =>
      validatePrayerSpaceDraft({
        ...draft,
        page: { ...draft.page, heroImage: 'javascript:alert(1)' },
      }),
    /image/,
  );
  assert.throws(
    () => validatePrayerSpaceDraft({ ...draft, layout: { ...draft.layout, width: -1 } }),
    /number/,
  );
  assert.throws(
    () =>
      validatePrayerSpaceDraft({
        ...draft,
        layout: { ...draft.layout, rowPitch: 1.1, spaceDepth: 1.6 },
      }),
    /Row pitch/,
  );
  const pillars = draft.layout.pillars.map((pillar, index) =>
    index === 0 ? { ...pillar, x: 50 } : pillar,
  );
  assert.throws(
    () => validatePrayerSpaceDraft({ ...draft, layout: { ...draft.layout, pillars } }),
    /number|pillar|approach/i,
  );
});

test('separate editor drafts do not share mutable nested configuration', () => {
  const first = prayerSpaceConfigDraft(null);
  const second = prayerSpaceConfigDraft(null);
  first.page.details.pillars.title = 'Changed';
  first.layout.pillars[0].x = 8;
  assert.equal(second.page.details.pillars.title, DEFAULT_PRAYER_SPACE_PAGE.details.pillars.title);
  assert.notEqual(second.layout.pillars[0].x, 8);
});

test('corrupt stored geometry cannot retain measured confirmation after normalization', () => {
  const layout = normalisePrayerLayoutOptions();
  const config = readPrayerSpaceConfig({ layout: { ...layout, measured: true, width: -1 } });
  assert.equal(config.layout.measured, false);
});
