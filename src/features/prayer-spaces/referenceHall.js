import { createProjection } from './layout.js';

/**
 * Outline traced from JIC's colour-marked May 2023 ground-floor drawing
 * (Oakley, drawing 5490-01), rotated so Qibla is at the top.
 * Coordinates are relative drawing units, NOT surveyed metres.
 * This source deliberately has no numbered spaces, funding, pillar or door positions.
 */
export const REFERENCE_HALL = Object.freeze({
  width: 695,
  depth: 918,
  recessDepth: 66,
  visualHeight: 100,
  source: 'Ground floor plan · 5490-01 · May 2023',
});

// The curved Qibla projection is sampled on the same outline used for 2D and 3D.
// Front wall ends at x=553, right side remains straight to z=199,
// then the diagonal reaches x=695 at z=418. Left side has a separate step.
export function referenceHallOutline() {
  const arc = Array.from({ length: 17 }, (_, index) => {
    const a = Math.PI * index / 16;
    return [307 - 67 * Math.cos(a), -66 * Math.sin(a)];
  });
  return [
    [49, 0], ...arc, [553, 0], [553, 199], [695, 418],
    [695, 918], [0, 918], [0, 175], [49, 175],
  ];
}

export function referenceHallPath(vertices = referenceHallOutline()) {
  return vertices.map(([x, z], i) => `${i ? 'L' : 'M'}${x.toFixed(3)} ${z.toFixed(3)}`).join(' ') + ' Z';
}

export function referenceHallWireframe(yaw = -26) {
  const { width, depth, recessDepth, visualHeight } = REFERENCE_HALL;
  const outline = referenceHallOutline();
  const project = createProjection(
    { width, depth, height: visualHeight, conservatoryDepth: recessDepth },
    { yaw, pitch: 40, viewportWidth: 640, viewportHeight: 480 },
  );
  const floor = outline.map(([x, z]) => project([x, 0, z]).slice(0, 2));
  const ceiling = outline.map(([x, z]) => project([x, visualHeight, z]).slice(0, 2));
  const walls = floor.map((point, i) => {
    const next = (i + 1) % floor.length;
    return [point, floor[next], ceiling[next], ceiling[i]];
  });
  return { floor, ceiling, walls };
}
