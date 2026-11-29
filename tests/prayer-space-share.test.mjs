import test from 'node:test';
import assert from 'node:assert/strict';
import { normalisePrayerLayoutOptions } from '../src/features/prayer-spaces/layout.js';
import {
  prayerSpaceShareParams,
  readSharedLayoutOptions,
} from '../src/features/prayer-spaces/share.js';

test('shared links identify a prayer space without copying mutable geometry or financial data', () => {
  const params = prayerSpaceShareParams(
    { width: 21, aisleWidth: 1.2, raised: 100000, donor: 'private' },
    'C-014',
  );
  assert.deepEqual([...params.entries()], [['space', 'C-014']]);
  assert.equal(prayerSpaceShareParams({}, 'A-025&donor=private').toString(), '');
});

test('recipients use the saved geometry even when an old link contains different dimensions', () => {
  const saved = normalisePrayerLayoutOptions({
    width: 19.5,
    depth: 14,
    measured: true,
    pillars: [{ id: 'P1', x: 5.5, z: 4.1, width: 0.4, depth: 0.5 }],
    aisleWidth: 0,
  });
  const params = new URLSearchParams(
    'w=24&d=20&h=3&sw=.8&sd=1.4&rp=1.5&aisleWidth=1.2&measured=false',
  );
  assert.deepEqual(readSharedLayoutOptions(params, saved), saved);
});

test('default and hostile share input cannot modify the configured layout', () => {
  const expected = normalisePrayerLayoutOptions();
  assert.deepEqual(
    readSharedLayoutOptions(new URLSearchParams('w=NaN&pillars=[]&measured=true')),
    expected,
  );
  assert.deepEqual(readSharedLayoutOptions(null), expected);
});
