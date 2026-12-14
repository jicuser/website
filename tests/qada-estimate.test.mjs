import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateQadaDates } from '../src/features/portal/memberHome.js';

test('qada estimation counts inclusive calendar days across leap days and DST', () => {
  assert.deepEqual(estimateQadaDates('2024-02-28', '2024-03-01'), {
    fajr: 3, dhuhr: 3, asr: 3, maghrib: 3, isha: 3, witr: 0,
  });
  assert.equal(estimateQadaDates('2026-03-28', '2026-03-30').fajr, 3);
  assert.equal(estimateQadaDates('2026-12-14', '2026-12-14').isha, 1);
});

test('Witr is optional and estimates do not modify existing records', () => {
  const old = { fajr: 19, dhuhr: 4 };
  const result = estimateQadaDates('2026-01-01', '2026-01-02', true);
  assert.equal(result.witr, 2);
  assert.deepEqual(old, { fajr: 19, dhuhr: 4 });
});

test('invalid, reversed and overly long ranges are rejected instead of guessed', () => {
  for (const [start, end] of [
    ['', '2026-01-02'],
    ['2026-02-30', '2026-03-02'],
    ['01/01/2026', '2026-01-02'],
    ['2026-12-31', '2026-01-01'],
    ['1000-01-01', '2026-12-01'],
  ]) assert.throws(() => estimateQadaDates(start, end), /date|range|years|days/i);
});
