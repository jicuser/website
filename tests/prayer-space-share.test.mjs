import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LAYOUT_OPTIONS,
  createPrayerLayout,
} from '../src/features/prayer-spaces/layout.js';
import {
  prayerSpaceShareParams,
  readSharedLayoutOptions,
} from '../src/features/prayer-spaces/share.js';

test('shared customised layouts reproduce the selected space and geometry', () => {
  const options = {
    ...DEFAULT_LAYOUT_OPTIONS,
    width: 20.5,
    depth: 15.2,
    height: 2.85,
    spaceWidth: 0.8,
    spaceDepth: 1.3,
    rowPitch: 1.45,
  };
  const layout = createPrayerLayout(options);
  const selected = layout.slots[40];
  const params = prayerSpaceShareParams(options, selected.id);
  const received = readSharedLayoutOptions(new URLSearchParams(params.toString()));
  assert.deepEqual(received, options);
  assert.equal(params.get('space'), selected.id);
  assert.deepEqual(
    createPrayerLayout(received).slots.find((space) => space.id === selected.id),
    selected,
  );
});

test('malformed, duplicate, nonfinite and out-of-range options fall back individually', () => {
  const params = new URLSearchParams('w=29&d=-1&h=Infinity&sw=1e0&sd=1.3&rp=NaN');
  const value = readSharedLayoutOptions(params);
  assert.equal(value.width, DEFAULT_LAYOUT_OPTIONS.width);
  assert.equal(value.depth, DEFAULT_LAYOUT_OPTIONS.depth);
  assert.equal(value.height, DEFAULT_LAYOUT_OPTIONS.height);
  assert.equal(value.spaceWidth, DEFAULT_LAYOUT_OPTIONS.spaceWidth);
  assert.equal(value.spaceDepth, 1.3);
  assert.equal(value.rowPitch, DEFAULT_LAYOUT_OPTIONS.rowPitch);
  assert.equal(
    readSharedLayoutOptions(new URLSearchParams('w=20&w=21')).width,
    DEFAULT_LAYOUT_OPTIONS.width,
  );
  assert.deepEqual(readSharedLayoutOptions(new URLSearchParams('w=&d=0x10&h=3.00000000000')), {
    ...DEFAULT_LAYOUT_OPTIONS,
  });
});

test('shared row pitch cannot overlap prayer footprints', () => {
  const value = readSharedLayoutOptions(new URLSearchParams('sd=1.6&rp=1.1'));
  assert.equal(value.spaceDepth, 1.6);
  assert.equal(value.rowPitch, 1.6);
});

test('sharing uses a bounded whitelist and carries no contributions or arbitrary URL fields', () => {
  const params = prayerSpaceShareParams(
    { ...DEFAULT_LAYOUT_OPTIONS, donor: 'private', raised: 100000, url: 'https://other.test/' },
    'A-025',
  );
  assert.deepEqual([...params.keys()], ['w', 'd', 'h', 'sw', 'sd', 'rp', 'space']);
  assert.ok(params.toString().length < 120);
  assert.equal(
    prayerSpaceShareParams(DEFAULT_LAYOUT_OPTIONS, 'A-025&donor=secret').has('space'),
    false,
  );
  assert.deepEqual(
    readSharedLayoutOptions(
      new URLSearchParams('sideClearance=0&pillarClearance=0&raised=1000000'),
    ),
    { ...DEFAULT_LAYOUT_OPTIONS },
  );
});

test('default reset and invalid writer values always produce valid default layout values', () => {
  assert.deepEqual(readSharedLayoutOptions(new URLSearchParams()), { ...DEFAULT_LAYOUT_OPTIONS });
  assert.deepEqual(
    readSharedLayoutOptions(prayerSpaceShareParams({ width: NaN, depth: Infinity, height: -1 })),
    { ...DEFAULT_LAYOUT_OPTIONS },
  );
});
