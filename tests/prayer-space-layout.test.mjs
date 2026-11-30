import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPrayerLayout,
  rectanglesOverlap,
  normalisePrayerLayoutOptions,
  validatePrayerLayoutOptions,
  PRAYER_LAYOUT_OBJECT_LIMITS,
  rectangleInsidePrayerHall,
  pointInsidePrayerHall,
  prayerHallFootprint,
  createProjection,
} from '../src/features/prayer-spaces/layout.js';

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
    const sideDoor = door.wall === 'left' || door.wall === 'right';
    const depth = sideDoor ? approach.width : approach.depth;
    const start = sideDoor ? approach.z : approach.x;
    const width = sideDoor ? approach.depth : approach.width;
    assert.equal(depth, 1.5);
    assert.ok(start <= door.offset && start + width >= door.offset + door.width);
    assert.ok(layout.slots.every((space) => !rectanglesOverlap(space, approach)));
    assert.ok(door.width / 2 <= depth, 'Each modelled door leaf must fit the reserved approach');
  }
  assert.ok(!layout.aisles.some((area) => area.id === 'central'));
  assert.equal(layout.aisleWidth, 0);
});

test('an internal aisle only appears when explicitly configured and preserves remaining spaces', () => {
  const original = createPrayerLayout();
  const withAisle = createPrayerLayout({ aisleWidth: 1.2, aislePosition: 10.98 });
  assert.ok(!original.aisles.some((area) => area.id === 'central'));
  const aisle = withAisle.aisles.find((area) => area.id === 'central');
  assert.equal(aisle.width, 1.2);
  assert.equal(aisle.x, 10.38);
  assert.ok(withAisle.slots.length < original.slots.length);
  assert.ok(withAisle.slots.every((space) => !rectanglesOverlap(space, aisle)));
});

test('saved pillars, openings on every wall and perimeter clearances drive the shared layout', () => {
  const saved = normalisePrayerLayoutOptions({
    width: 20,
    depth: 16,
    measured: true,
    frontRightChamferWidth: 0.9,
    frontRightChamferDepth: 0.9,
    leftClearance: 0.8,
    rightClearance: 1.4,
    frontClearance: 1.2,
    rearClearance: 1.6,
    pillars: [{ id: 'survey-p1', x: 6.25, z: 5.75, width: 0.55, depth: 0.4 }],
    windows: [{ id: 'survey-w1', wall: 'rear', offset: 3, width: 2, sill: 1, height: 1.2 }],
    doors: ['left', 'right', 'front', 'rear'].map((wall, index) => ({
      id: `D${index}`,
      label: `${wall} door`,
      wall,
      offset: 8,
      width: 1.6,
      height: 2.3,
      leaves: 2,
      approachDepth: 1.5,
      approachPadding: 0.3,
    })),
  });
  assert.equal(validatePrayerLayoutOptions(saved).valid, true);
  const layout = createPrayerLayout(saved);
  assert.equal(layout.measured, true);
  assert.deepEqual(layout.pillars, saved.pillars);
  assert.deepEqual(layout.windows, saved.windows);
  for (const door of layout.doors) {
    const approach = layout.aisles.find((area) => area.id === `${door.id}-approach`);
    assert.ok(approach);
    assert.ok(layout.slots.every((space) => !rectanglesOverlap(space, approach)));
    assert.ok(
      approach.x >= 0 &&
        approach.z >= 0 &&
        approach.x + approach.width <= layout.width &&
        approach.z + approach.depth <= layout.depth,
    );
  }
  assert.ok(
    layout.slots.every(
      (space) =>
        space.x >= saved.leftClearance &&
        space.x + space.width <= saved.width - saved.rightClearance,
    ),
  );
});

test('validation reports invalid survey values instead of silently accepting moved structure', () => {
  const candidate = normalisePrayerLayoutOptions();
  candidate.pillars = [
    { id: 'bad', x: -2, z: 3, width: 0.4, depth: 0.4 },
    { id: 'bad', x: 1, z: 3, width: 0.4, depth: 0.4 },
  ];
  candidate.windows = [{ id: 'W1', wall: 'left', offset: 12, width: 4, sill: 2, height: 2 }];
  const checked = validatePrayerLayoutOptions(candidate);
  assert.equal(checked.valid, false);
  assert.ok(checked.errors['pillars.0.x']);
  assert.ok(checked.errors['pillars.1.id']);
  assert.ok(checked.errors['windows.0.offset']);
  assert.ok(checked.errors['windows.0.height']);
  assert.ok(checked.value.pillars.every((pillar) => pillar.x >= 0));
});

test('normalization caps geometry and handles malformed collections without runaway rendering', () => {
  const value = normalisePrayerLayoutOptions({
    width: Infinity,
    depth: -3,
    pillars: Array.from({ length: 2000 }, () => ({
      id: 'P',
      x: 999,
      z: NaN,
      width: 100,
      depth: -2,
    })),
    windows: 'not a list',
    doors: [],
  });
  assert.equal(value.pillars.length, PRAYER_LAYOUT_OBJECT_LIMITS.pillars);
  assert.equal(new Set(value.pillars.map((pillar) => pillar.id)).size, value.pillars.length);
  assert.ok(
    value.pillars.every(
      (pillar) =>
        Number.isFinite(pillar.x + pillar.z + pillar.width + pillar.depth) &&
        pillar.x + pillar.width <= value.width,
    ),
  );
  assert.deepEqual(value.doors, []);
  assert.equal(validatePrayerLayoutOptions({ pillars: Array(33).fill({}) }).valid, false);
  assert.ok(
    createPrayerLayout({
      width: 28,
      depth: 24,
      leftClearance: 0,
      rightClearance: 0,
      frontClearance: 0,
      rearClearance: 0,
      spaceWidth: 0.65,
      spaceDepth: 1.1,
      rowPitch: 1.1,
    }).slots.length < 1000,
  );
});

test('overlapping structure, overlapping wall openings and an aisle through a pillar are rejected', () => {
  const candidate = normalisePrayerLayoutOptions({ aisleWidth: 1.2, aislePosition: 9 });
  candidate.pillars = [
    { id: 'P1', x: 8.8, z: 5, width: 0.4, depth: 0.4 },
    { id: 'P2', x: 8.9, z: 5.1, width: 0.4, depth: 0.4 },
  ];
  candidate.windows = [
    { id: 'W1', wall: 'left', offset: 3, width: 2, sill: 1, height: 1 },
    { id: 'W2', wall: 'left', offset: 4, width: 2, sill: 1, height: 1 },
  ];
  const checked = validatePrayerLayoutOptions(candidate);
  assert.equal(checked.valid, false);
  assert.ok(checked.errors.aislePosition);
  assert.ok(checked.errors['pillars.1.x']);
  assert.ok(checked.errors['windows.1.offset']);
});

test('an invalid narrow door approach cannot place selectable spaces in the previewed leaf sweep', () => {
  const candidate = normalisePrayerLayoutOptions({
    pillars: [],
    windows: [],
    doors: [
      {
        id: 'D1',
        wall: 'right',
        offset: 3,
        width: 2,
        height: 2.3,
        leaves: 1,
        approachDepth: 0.6,
        approachPadding: 0,
      },
    ],
  });
  assert.equal(validatePrayerLayoutOptions(candidate).valid, false);
  const layout = createPrayerLayout(candidate);
  const approach = layout.aisles.find((area) => area.id === 'D1-approach');
  assert.equal(approach.width, 2);
  assert.ok(layout.slots.every((space) => !rectanglesOverlap(space, approach)));
});

test('a pillar outside the hall keeps its bounds error even when its clamped preview intersects a door approach', () => {
  const candidate = normalisePrayerLayoutOptions({ width: 19 });
  candidate.pillars[0].x = 25;
  const result = validatePrayerLayoutOptions(candidate);
  assert.equal(result.valid, false);
  assert.equal(result.errors['pillars.0.x'], 'Enter a number from 0 to 18.56.');
});

test('front double doors are symmetric about the qibla wall and open into the separate glazed lobby', () => {
  const layout = createPrayerLayout();
  const doors = layout.doors.filter((door) => door.wall === 'front');
  assert.equal(doors.length, 2);
  assert.equal(doors[0].width, doors[1].width);
  assert.equal(doors[0].offset + doors[1].offset + doors[0].width, layout.width);
  assert.ok(doors.every((door) => door.leaves === 2 && door.swing === 'outward'));
  assert.equal(layout.doors.filter((door) => door.wall === 'right').length, 2);
  assert.ok(layout.conservatoryDepth > 0);
  assert.ok(layout.slots.every((space) => space.z >= 0));
  assert.equal(validatePrayerLayoutOptions(normalisePrayerLayoutOptions()).valid, true);
  const tooShallow = normalisePrayerLayoutOptions({ conservatoryDepth: 0.5 });
  assert.ok(validatePrayerLayoutOptions(tooShallow).errors.conservatoryDepth);
});

test('angled corner removes the exact triangular footprint and any intersecting prayer rectangle', () => {
  const options = {
    width: 18,
    depth: 12.6,
    frontRightChamferWidth: 2.5,
    frontRightChamferDepth: 2,
    leftClearance: 0,
    rightClearance: 0,
    frontClearance: 0,
    rearClearance: 0,
    pillars: [],
    windows: [],
    doors: [],
  };
  const layout = createPrayerLayout(options);
  const footprint = prayerHallFootprint(layout);
  assert.equal(footprint.length, 5);
  const area =
    Math.abs(
      footprint.reduce((sum, [x, , z], index) => {
        const [nextX, , nextZ] = footprint[(index + 1) % footprint.length];
        return sum + x * nextZ - nextX * z;
      }, 0),
    ) / 2;
  assert.ok(Math.abs(area - (layout.width * layout.depth - 2.5)) < 0.00001);
  assert.ok(layout.exclusions.some((cell) => cell.reason === 'wall'));
  assert.ok(layout.slots.every((space) => rectangleInsidePrayerHall(space, layout)));
  assert.equal(pointInsidePrayerHall(layout.width, 0, layout), false);
  assert.equal(pointInsidePrayerHall(layout.width, 2, layout), true);
  const square = createPrayerLayout({
    ...options,
    frontRightChamferWidth: 0,
    frontRightChamferDepth: 0,
  });
  assert.equal(prayerHallFootprint(square).length, 4);
  assert.ok(square.slots.length > layout.slots.length);
});

test('structure and openings cannot be saved across the removed corner', () => {
  const candidate = normalisePrayerLayoutOptions({
    frontRightChamferWidth: 2,
    frontRightChamferDepth: 2,
    pillars: [],
    windows: [],
    doors: [],
  });
  candidate.pillars = [{ id: 'corner', x: 17.4, z: 0.1, width: 0.4, depth: 0.4 }];
  candidate.doors = [
    {
      id: 'bad-front',
      wall: 'front',
      offset: 16,
      width: 1.7,
      height: 2.3,
      leaves: 2,
      swing: 'outward',
    },
    {
      id: 'bad-right',
      wall: 'right',
      offset: 0.5,
      width: 1.7,
      height: 2.3,
      leaves: 2,
      swing: 'inward',
    },
  ];
  const checked = validatePrayerLayoutOptions(candidate);
  assert.equal(checked.valid, false);
  assert.match(checked.errors['pillars.0.x'], /angled corner/);
  assert.ok(checked.errors['doors.0.offset']);
  assert.ok(checked.errors['doors.1.offset']);
  assert.ok(
    validatePrayerLayoutOptions({ frontRightChamferWidth: 0 }).errors.frontRightChamferDepth,
  );
});

test('new corner measurements require confirmation and the camera includes the external lobby', () => {
  assert.equal(normalisePrayerLayoutOptions({ measured: true }).measured, false);
  const layout = createPrayerLayout({
    measured: true,
    frontRightChamferWidth: 0.9,
    frontRightChamferDepth: 0.9,
  });
  assert.equal(layout.measured, true);
  for (const yaw of [-100, -18, 100]) {
    const project = createProjection(layout, { yaw });
    for (const x of [0, layout.width])
      for (const y of [0, layout.height])
        for (const z of [-layout.conservatoryDepth, layout.depth]) {
          const [sx, sy] = project([x, y, z]);
          assert.ok(Number.isFinite(sx + sy));
          assert.ok(sx >= 0 && sx <= 1000 && sy >= 0 && sy <= 590);
        }
  }
});
