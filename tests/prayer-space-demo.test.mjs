import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEMO_TARGET_PENCE,
  createDemoBalances,
  formatPrayerMoney,
  getDemoStatus,
  parseDonationPence,
  sanitizeDemoContributions,
} from '../src/features/prayer-spaces/demo.js';

const slots = Array.from({ length: 40 }, (_, index) => ({
  id: `A-${String(index + 1).padStart(3, '0')}`,
}));
const entry = (id, spaceId, pence) => ({ id, spaceId, pence });

test('typed amounts use exact integer pennies within £1 and £1,000', () => {
  for (const [input, expected] of [
    ['1', 100],
    [' 25.29 ', 2529],
    ['1000', 100000],
    ['999.99', 99999],
    [25, 2500],
  ])
    assert.equal(parseDonationPence(input), expected);
  for (const input of [
    '',
    '0',
    '0.99',
    '-1',
    '1000.01',
    '1.001',
    '1e2',
    '£10',
    '1,000',
    'Infinity',
    null,
    {},
    true,
    NaN,
  ])
    assert.equal(parseDonationPence(input), null, String(input));
});

test('seeded examples follow actual available slots and cannot create extra spaces', () => {
  const balances = createDemoBalances(slots);
  assert.deepEqual(
    Object.keys(balances),
    slots.map((slot) => slot.id),
  );
  assert.equal(Object.values(balances).filter((value) => value === DEMO_TARGET_PENCE).length, 24);
  assert.equal(balances['A-025'], 35000);
  assert.equal(balances['A-026'], 0);
  assert.equal(
    Object.values(balances).reduce((sum, value) => sum + value, 0),
    2435000,
  );
  assert.equal(Object.keys(createDemoBalances(slots.slice(0, 6))).length, 6);
  assert.deepEqual(createDemoBalances([]), {});
});

test('sanitization rejects duplicate, invalid and unknown entries and keeps only public fields', () => {
  const raw = [
    { ...entry('first', 'A-025', 10000), privateNote: 'discard this' },
    entry('first', 'A-026', 10000),
    entry('unknown', 'A-999', 100),
    entry('fraction', 'A-026', 1.5),
    entry('string', 'A-026', '100'),
    entry('negative', 'A-026', -100),
    entry('zero', 'A-026', 0),
    entry('invalid/id', 'A-026', 100),
    entry('proto', '__proto__', 100),
    null,
    [],
  ];
  assert.deepEqual(sanitizeDemoContributions(raw, slots), [entry('first', 'A-025', 10000)]);
});

test('each contribution respects seed plus earlier entries; overfunding is rejected, not clipped', () => {
  const raw = [
    entry('already-funded', 'A-001', 100),
    entry('too-much', 'A-025', 65001),
    entry('first', 'A-025', 20000),
    entry('too-much-later', 'A-025', 45001),
    entry('complete', 'A-025', 45000),
    entry('over', 'A-025', 1),
    entry('almost', 'A-026', 99950),
    entry('last-pennies', 'A-026', 50),
  ];
  const clean = sanitizeDemoContributions(raw, slots);
  assert.deepEqual(
    clean.map((item) => item.id),
    ['first', 'complete', 'almost', 'last-pennies'],
  );
  const balances = createDemoBalances(slots, raw);
  assert.equal(balances['A-025'], DEMO_TARGET_PENCE);
  assert.equal(balances['A-026'], DEMO_TARGET_PENCE);
  assert.ok(Object.values(balances).every((value) => value >= 0 && value <= DEMO_TARGET_PENCE));
});

test('undo and reset recompute from the seed without mutating input', () => {
  const contributions = Object.freeze([
    Object.freeze(entry('first', 'A-025', 10000)),
    Object.freeze(entry('second', 'A-025', 20000)),
  ]);
  assert.equal(createDemoBalances(slots, contributions)['A-025'], 65000);
  assert.equal(createDemoBalances(slots, contributions.slice(0, -1))['A-025'], 45000);
  assert.equal(createDemoBalances(slots, [])['A-025'], 35000);
});

test('input work and ledger length remain bounded and malformed serialized values are harmless', () => {
  const raw = Array.from({ length: 101 }, (_, index) => entry(`entry-${index}`, 'A-026', 1));
  assert.equal(sanitizeDemoContributions(raw, slots).length, 100);
  assert.equal(createDemoBalances(slots, raw)['A-026'], 100);
  assert.deepEqual(sanitizeDemoContributions('{invalid', slots), []);
  assert.deepEqual(sanitizeDemoContributions('null', slots), []);
  assert.deepEqual(
    sanitizeDemoContributions(JSON.stringify([entry('json', 'A-025', 100)]), slots),
    [entry('json', 'A-025', 100)],
  );
});

test('statuses and display amounts stay consistent at the funding boundary', () => {
  assert.equal(getDemoStatus(0), 'available');
  assert.equal(getDemoStatus(35000), 'partial');
  assert.equal(getDemoStatus(DEMO_TARGET_PENCE), 'funded');
  assert.equal(formatPrayerMoney(100000), '£1,000');
  assert.equal(formatPrayerMoney(100050), '£1,000.50');
  assert.equal(formatPrayerMoney(NaN), '—');
});
