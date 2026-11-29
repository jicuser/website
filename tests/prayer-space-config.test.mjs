import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readPrayerSpaceConfig,
  prayerSpaceConfigDraft,
  validatePrayerSpaceDraft,
} from '../src/features/prayer-spaces/model.js';

const defaults = {
  version: 1,
  homeEnabled: true,
  campaignSlug: '',
  unitTargetPence: null,
  confirmedSpaceCount: null,
};

test('an unconfigured appeal has no invented campaign, price or measured capacity', () => {
  for (const raw of [null, undefined, '', 'invalid', '[]', 'true', 'null', '{}'])
    assert.deepEqual(readPrayerSpaceConfig(raw), defaults);
});

test('configuration preserves approved values and drops unsupported financial fields', () => {
  const saved = {
    version: 1,
    homeEnabled: false,
    campaignSlug: 'support-1234',
    unitTargetPence: 100000,
    confirmedSpaceCount: 86,
  };
  assert.deepEqual(
    readPrayerSpaceConfig(
      JSON.stringify({ ...saved, raisedPence: 2435000, allocations: ['A-024'] }),
    ),
    saved,
  );
  assert.deepEqual(readPrayerSpaceConfig(saved), saved);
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
    homeEnabled: true,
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

test('blank optional values stay unconfirmed and cannot be mistaken for zero approved cost', () => {
  assert.deepEqual(
    validatePrayerSpaceDraft({
      homeEnabled: true,
      campaignSlug: '',
      unitAmount: '',
      spaceCount: '',
    }),
    defaults,
  );
  assert.deepEqual(prayerSpaceConfigDraft(defaults), {
    homeEnabled: true,
    campaignSlug: '',
    unitAmount: '',
    spaceCount: '',
  });
});

test('editor rejects invalid input instead of silently losing saved values', () => {
  const draft = { homeEnabled: true, campaignSlug: '', unitAmount: '', spaceCount: '' };
  for (const unitAmount of ['0', '-1', '1.001', '1e3', 'Infinity', '1000001', '£100', '1,000'])
    assert.throws(() => validatePrayerSpaceDraft({ ...draft, unitAmount }), /amount|pounds/);
  for (const spaceCount of ['0', '-1', '2.5', '1e2', '10001'])
    assert.throws(() => validatePrayerSpaceDraft({ ...draft, spaceCount }), /number of spaces/);
  assert.throws(() => validatePrayerSpaceDraft({ ...draft, campaignSlug: '../other' }), /campaign/);
});
