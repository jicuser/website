import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPrayerLayout,
  normalisePrayerLayoutOptions,
  rectangleInsidePrayerHall,
  rectanglesOverlap,
  validatePrayerLayoutOptions,
} from '../src/features/prayer-spaces/layout.js';
import {
  movePrayerLayoutObject,
  tenPillarPrayerLayoutProposal,
} from '../src/features/prayer-spaces/layoutEditorModel.js';

test('a visual pillar move changes only that draft feature and clears measurement confirmation', () => {
  const original = normalisePrayerLayoutOptions({
    measured: true,
    frontRightChamferWidth: 0.9,
    frontRightChamferDepth: 0.9,
  });
  const before = structuredClone(original);
  const moved = movePrayerLayoutObject(original, { kind: 'pillars', id: 'P2' }, 1.03, -0.31);
  assert.deepEqual(original, before);
  assert.equal(moved.measured, false);
  assert.equal(moved.pillars[1].id, 'P2');
  assert.equal(moved.pillars[1].x, 9.83);
  assert.equal(moved.pillars[1].z, 4.52);
  assert.deepEqual(
    moved.pillars.filter((p) => p.id !== 'P2'),
    original.pillars.filter((p) => p.id !== 'P2'),
  );
  assert.deepEqual(moved.windows, original.windows);
  assert.deepEqual(moved.doors, original.doors);
});

test('keyboard increments preserve off-grid coordinates and do not move the other axis', () => {
  const original = normalisePrayerLayoutOptions({ measured: true });
  const selection = { kind: 'pillars', id: 'P2' };
  const right = movePrayerLayoutObject(original, selection, 0.05, 0);
  assert.equal(right.pillars[1].x, 8.83);
  assert.equal(right.pillars[1].z, 4.82);
  const down = movePrayerLayoutObject(right, selection, 0, 0.25);
  assert.equal(down.pillars[1].x, 8.83);
  assert.equal(down.pillars[1].z, 5.07);
  const back = movePrayerLayoutObject(down, selection, -0.05, -0.25);
  assert.deepEqual(back.pillars, original.pillars);
  assert.equal(movePrayerLayoutObject(original, selection, 0.01, 0.01), original);
});

test('window and door nudges preserve their measured offset from grid lines', () => {
  const original = normalisePrayerLayoutOptions();
  original.doors[0].offset = 3.673;
  const door = movePrayerLayoutObject(
    original,
    { kind: 'doors', id: original.doors[0].id },
    0.05,
    0,
  );
  assert.equal(door.doors[0].offset, 3.723);
  const window = movePrayerLayoutObject(original, { kind: 'windows', id: 'W1' }, 0, 0.05);
  assert.equal(window.windows[0].offset, 1.058);
  assert.deepEqual(window.pillars, original.pillars);
});

test('dragging cannot move a pillar beyond the room or into the removed front-right corner', () => {
  const original = normalisePrayerLayoutOptions();
  for (const [dx, dz] of [
    [-100, -100],
    [100, 100],
    [100, -100],
    [-100, 100],
  ]) {
    const moved = movePrayerLayoutObject(original, { kind: 'pillars', id: 'P1' }, dx, dz);
    assert.ok(rectangleInsidePrayerHall(moved.pillars[0], moved));
  }
});

test('window and door drag follow their current wall and stay clear of the angled wall', () => {
  const original = normalisePrayerLayoutOptions();
  const door = original.doors.find((d) => d.wall === 'right');
  const moved = movePrayerLayoutObject(original, { kind: 'doors', id: door.id }, -100, -100);
  assert.equal(moved.doors.find((d) => d.id === door.id).offset, original.frontRightChamferDepth);
  assert.deepEqual(moved.pillars, original.pillars);
  const front = original.doors.find((d) => d.wall === 'front');
  const max = movePrayerLayoutObject(original, { kind: 'doors', id: front.id }, 100, 100);
  const item = max.doors.find((d) => d.id === front.id);
  assert.equal(item.offset + item.width, original.width - original.frontRightChamferWidth);
});

test('moving features updates space exclusions without renumbering surviving prayer footprints', () => {
  const original = normalisePrayerLayoutOptions();
  const before = createPrayerLayout(original);
  const after = createPrayerLayout(
    movePrayerLayoutObject(original, { kind: 'pillars', id: 'P1' }, 1.1, 0.6),
  );
  for (const space of after.slots) {
    assert.ok(after.pillars.every((p) => !rectanglesOverlap(space, p, after.pillarClearance)));
    const old = before.slots.find((s) => s.id === space.id);
    if (old) assert.deepEqual(space, old);
  }
});

test('ten pillars are an explicit unmeasured proposal and never replace a saved or default layout automatically', () => {
  const original = normalisePrayerLayoutOptions({
    measured: true,
    frontRightChamferWidth: 0.9,
    frontRightChamferDepth: 0.9,
  });
  const before = structuredClone(original);
  const proposal = tenPillarPrayerLayoutProposal(original);
  assert.deepEqual(original, before);
  assert.equal(original.pillars.length, 5);
  assert.equal(createPrayerLayout().pillars.length, 5);
  assert.equal(proposal.pillars.length, 10);
  assert.equal(new Set(proposal.pillars.map((p) => p.id)).size, 10);
  assert.equal(proposal.measured, false);
  assert.deepEqual(proposal.doors, original.doors);
  assert.deepEqual(proposal.windows, original.windows);
  assert.equal(validatePrayerLayoutOptions(proposal).valid, true);
  for (const space of createPrayerLayout(proposal).slots) {
    assert.ok(
      proposal.pillars.every((p) => !rectanglesOverlap(space, p, proposal.pillarClearance)),
    );
  }
});

test('unknown selections or invalid movement leave the current draft untouched', () => {
  const original = normalisePrayerLayoutOptions();
  for (const selection of [null, { kind: 'bad', id: 'P1' }, { kind: 'pillars', id: 'missing' }])
    assert.equal(movePrayerLayoutObject(original, selection, 1, 1), original);
  assert.equal(movePrayerLayoutObject(original, { kind: 'pillars', id: 'P1' }, NaN, 1), original);
});
