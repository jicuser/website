import test from 'node:test';
import assert from 'node:assert/strict';
import { REFERENCE_HALL, referenceHallOutline, referenceHallPath, referenceHallWireframe } from '../src/features/prayer-spaces/referenceHall.js';

test('architectural trace preserves the actual side step, long slant, and curved Qibla', () => {
  const outline = referenceHallOutline();
  for (const point of [[49, 0], [553, 0], [553, 199], [695, 418], [695, 918], [0, 918], [0, 175], [49, 175]])
    assert.ok(outline.some((v) => v[0] === point[0] && v[1] === point[1]));
  assert.equal(Math.min(...outline.map(([, z]) => z)), -REFERENCE_HALL.recessDepth);
  assert.equal(Math.max(...outline.map(([x]) => x)), REFERENCE_HALL.width);
  assert.equal(Math.max(...outline.map(([, z]) => z)), REFERENCE_HALL.depth);
  assert.ok(REFERENCE_HALL.width < REFERENCE_HALL.depth);
  assert.ok(referenceHallPath().endsWith(' Z'));
});

test('wireframe uses exactly the same polygon with one wall per boundary segment', () => {
  for (const yaw of [-180, -26, 0, 90, 180]) {
    const wire = referenceHallWireframe(yaw);
    const count = referenceHallOutline().length;
    assert.equal(wire.floor.length, count);
    assert.equal(wire.ceiling.length, count);
    assert.equal(wire.walls.length, count);
    assert.ok(wire.walls.flat(2).every(Number.isFinite));
    assert.deepEqual(wire.walls[0], [wire.floor[0], wire.floor[1], wire.ceiling[1], wire.ceiling[0]]);
  }
});

test('trace is isolated from the funding catalogue and cannot mutate subsequent renders', () => {
  const first = referenceHallOutline();
  first[0][0] = 100;
  assert.deepEqual(referenceHallOutline()[0], [49, 0]);
  assert.equal(REFERENCE_HALL.measured, undefined);
  assert.equal(REFERENCE_HALL.slots, undefined);
});
