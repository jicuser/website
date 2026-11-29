import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrayerLayout, rectanglesOverlap } from '../src/features/prayer-spaces/layout.js';

test('selectable prayer spaces stay within the room and outside columns, their buffers and circulation', () => {
  for (const options of [
    {},
    { width: 12.8, depth: 9.6 },
    { width: 23.4, depth: 18, spaceWidth: 0.8, spaceDepth: 1.3, rowPitch: 1.45 },
  ]) {
    const layout = createPrayerLayout(options);
    assert.ok(layout.slots.length > 0);
    for (const space of layout.slots) {
      assert.ok(
        space.x >= 0 &&
          space.z >= 0 &&
          space.x + space.width <= layout.width &&
          space.z + space.depth <= layout.depth,
      );
      assert.ok(
        layout.pillars.every((pillar) => !rectanglesOverlap(space, pillar, layout.pillarClearance)),
        `${space.id} intersects a column buffer`,
      );
      assert.ok(
        layout.aisles.every((aisle) => !rectanglesOverlap(space, aisle)),
        `${space.id} obstructs an access route`,
      );
    }
    for (let i = 0; i < layout.slots.length; i += 1)
      for (let j = i + 1; j < layout.slots.length; j += 1) {
        assert.equal(
          rectanglesOverlap(layout.slots[i], layout.slots[j]),
          false,
          'Prayer footprints overlap',
        );
      }
  }
});

test('nominal model preserves the middle column, side windows and entrance circulation without treating the study as a survey', () => {
  const layout = createPrayerLayout();
  assert.equal(layout.measured, false);
  assert.equal(layout.pillars.length, 5);
  assert.ok(
    layout.pillars.some(
      (pillar) => Math.abs(pillar.x + pillar.width / 2 - layout.width / 2) < 0.01,
    ),
  );
  assert.ok(layout.windows.length > 0 && layout.doors.length > 0);
  assert.ok(
    layout.pillars.every((pillar) =>
      layout.aisles.every((aisle) => !rectanglesOverlap(pillar, aisle)),
    ),
  );
  assert.ok(layout.exclusions.some((cell) => cell.reason === 'column'));
  assert.ok(layout.exclusions.some((cell) => cell.reason === 'access'));
});

test('IDs remain unique and deterministic; counts change with actual spacing assumptions', () => {
  const layout = createPrayerLayout();
  assert.deepEqual(layout.slots, createPrayerLayout().slots);
  assert.equal(new Set(layout.slots.map((slot) => slot.id)).size, layout.slots.length);
  const widerSpaces = createPrayerLayout({ spaceWidth: 0.95 });
  assert.ok(widerSpaces.slots.length < layout.slots.length);
  assert.notEqual(
    layout.slots.length,
    layout.rows * layout.columns,
    'Excluded cells must not be counted as fundable spaces',
  );
});

test('invalid input cannot create impossible geometry or footprints deeper than the row pitch', () => {
  const layout = createPrayerLayout({
    width: NaN,
    depth: -12,
    spaceWidth: Infinity,
    spaceDepth: 1.5,
    rowPitch: 1.1,
  });
  assert.ok(Number.isFinite(layout.width) && layout.depth >= 8);
  assert.ok(layout.rowPitch >= layout.spaceDepth);
  assert.ok(
    layout.slots.every((space) => Number.isFinite(space.x + space.z + space.width + space.depth)),
  );
});

test('double-leaf entrances retain a full approach outside every selectable prayer footprint', () => {
  const layout = createPrayerLayout();
  for (const door of layout.doors) {
    assert.equal(door.leaves, 2);
    const approach = layout.aisles.find((area) => area.id === `${door.id}-approach`);
    assert.ok(approach, 'Every opening needs an approach reservation');
    assert.equal(approach.width, 1.5);
    assert.ok(approach.z <= door.z && approach.z + approach.depth >= door.z + door.width);
    assert.ok(layout.slots.every((space) => !rectanglesOverlap(space, approach)));
    assert.ok(
      door.width / 2 <= approach.width,
      'Each modelled door leaf must fit the reserved approach',
    );
  }
  assert.equal(layout.aisles[4].id, 'central');
});
