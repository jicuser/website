import { normalisePrayerLayoutOptions } from './layout.js';

const snap = (value) => Math.round(value * 20) / 20;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const roundCoordinate = (value) => Math.round(value * 1e6) / 1e6;

/** Move one draft feature, leaving every other feature and all space IDs untouched. */
export function movePrayerLayoutObject(raw, selection, dx = 0, dz = 0) {
  if (!['pillars', 'windows', 'doors'].includes(selection?.kind)) return raw;
  const layout = normalisePrayerLayoutOptions(raw);
  const item = layout[selection.kind].find((feature) => feature.id === selection.id);
  if (!item || !Number.isFinite(dx) || !Number.isFinite(dz)) return raw;
  // Snap the movement, not the measured position: a 5 cm nudge must stay 5 cm
  // even when a feature starts between grid lines.
  const moveX = snap(dx);
  const moveZ = snap(dz);
  if (moveX === 0 && moveZ === 0) return raw;
  let patch;
  if (selection.kind === 'pillars') {
    const z = roundCoordinate(clamp(item.z + moveZ, 0, layout.depth - item.depth));
    const cut = layout.frontRightChamferWidth > 0 && layout.frontRightChamferDepth > 0;
    const rightEdge =
      cut && z < layout.frontRightChamferDepth
        ? layout.width -
          layout.frontRightChamferWidth +
          (layout.frontRightChamferWidth * z) / layout.frontRightChamferDepth
        : layout.width;
    const x = roundCoordinate(clamp(item.x + moveX, 0, rightEdge - item.width));
    patch = { x, z };
  } else {
    const side = item.wall === 'left' || item.wall === 'right';
    const cut = layout.frontRightChamferWidth > 0 && layout.frontRightChamferDepth > 0;
    const min = item.wall === 'right' && cut ? layout.frontRightChamferDepth : 0;
    const max =
      (side ? layout.depth : layout.width) -
      item.width -
      (item.wall === 'front' && cut ? layout.frontRightChamferWidth : 0);
    patch = {
      offset: roundCoordinate(clamp(item.offset + (side ? moveZ : moveX), min, max)),
    };
  }
  if (Object.entries(patch).every(([key, next]) => next === Number(item[key]))) return raw;
  return {
    ...raw,
    measured: false,
    [selection.kind]: raw[selection.kind].map((feature) =>
      feature.id === selection.id ? { ...feature, ...patch } : feature,
    ),
  };
}

/** An explicit, unmeasured starting proposal; never used as a migration/default. */
export function tenPillarPrayerLayoutProposal(raw) {
  const layout = normalisePrayerLayoutOptions(raw);
  const left = Math.max(layout.leftClearance + 0.8, 1.8);
  const right = layout.width - Math.max(layout.rightClearance + 1.2, 2);
  const front = Math.max(layout.frontClearance + 1.4, 2.4);
  const rear = layout.depth - Math.max(layout.rearClearance + 1.8, 2.4);
  const reservedIds = new Set([...layout.windows, ...layout.doors].map((item) => item.id));
  let pillarNumber = 1;
  const nextId = () => {
    while (reservedIds.has(`P${pillarNumber}`)) pillarNumber += 1;
    return `P${pillarNumber++}`;
  };
  const pillars = [front, rear].flatMap((z) =>
    Array.from({ length: 5 }, (_, col) => ({
      id: nextId(),
      x: snap(left + ((right - left) * col) / 4),
      z: snap(z),
      width: 0.44,
      depth: 0.44,
    })),
  );
  return { ...raw, measured: false, pillars };
}
