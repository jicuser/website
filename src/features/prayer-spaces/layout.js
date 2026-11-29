/**
 * A configurable layout study, not a measured survey of the JIC building.
 * Every view uses these same metre-based rectangles. The defaults must be
 * replaced with a measured plan before publishing an approved hall capacity.
 */
export const DEFAULT_LAYOUT_OPTIONS = Object.freeze({
  width: 18,
  depth: 12.6,
  height: 2.7,
  spaceWidth: 0.75,
  spaceDepth: 1.2,
  rowPitch: 1.35,
  sideClearance: 1,
  frontClearance: 1.6,
  rearClearance: 1.2,
  aisleWidth: 1.2,
  pillarClearance: 0.2,
});

const finite = (value, fallback, min, max) => {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};
const rounded = (value) => Math.round(value * 10000) / 10000;

export function rectanglesOverlap(a, b, clearance = 0) {
  const epsilon = 0.00001;
  return (
    a.x < b.x + b.width + clearance - epsilon &&
    a.x + a.width > b.x - clearance + epsilon &&
    a.z < b.z + b.depth + clearance - epsilon &&
    a.z + a.depth > b.z - clearance + epsilon
  );
}

export function createPrayerLayout(options = {}) {
  const fallback = DEFAULT_LAYOUT_OPTIONS;
  const width = finite(options.width, fallback.width, 10, 28);
  const depth = finite(options.depth, fallback.depth, 8, 24);
  const height = finite(options.height, fallback.height, 2.4, 4.5);
  const spaceWidth = finite(options.spaceWidth, fallback.spaceWidth, 0.65, 1);
  const spaceDepth = finite(options.spaceDepth, fallback.spaceDepth, 1.1, 1.6);
  const rowPitch = Math.max(spaceDepth, finite(options.rowPitch, fallback.rowPitch, 1.1, 1.8));
  const sideClearance = finite(options.sideClearance, fallback.sideClearance, 0.8, 1.6);
  const frontClearance = finite(options.frontClearance, fallback.frontClearance, 1.2, 2.4);
  const rearClearance = finite(options.rearClearance, fallback.rearClearance, 1, 2.4);
  const aisleWidth = finite(options.aisleWidth, fallback.aisleWidth, 1, 1.8);
  const pillarClearance = finite(options.pillarClearance, fallback.pillarClearance, 0.1, 0.5);
  const doors = [
    {
      id: 'entrance',
      label: 'Glazed entrance',
      z: depth * 0.34,
      width: 2.15,
      height: 2.3,
      leaves: 2,
    },
    { id: 'rear-exit', label: 'Glazed exit', z: depth * 0.76, width: 1.7, height: 2.3, leaves: 2 },
  ];

  // The aisle sits between the two central column lines, never through a column.
  // Side access connects the modelled glazed entrances with the front/rear routes.
  const aisleCentre = width * 0.61;
  const aisles = [
    { id: 'front', label: 'Front circulation', x: 0, z: 0, width, depth: frontClearance },
    {
      id: 'rear',
      label: 'Rear circulation',
      x: 0,
      z: depth - rearClearance,
      width,
      depth: rearClearance,
    },
    {
      id: 'left',
      label: 'Window-side access',
      x: 0,
      z: frontClearance,
      width: sideClearance,
      depth: depth - frontClearance - rearClearance,
    },
    {
      id: 'right',
      label: 'Entrance-side access',
      x: width - sideClearance,
      z: frontClearance,
      width: sideClearance,
      depth: depth - frontClearance - rearClearance,
    },
    {
      id: 'central',
      label: 'Through access',
      x: aisleCentre - aisleWidth / 2,
      z: frontClearance,
      width: aisleWidth,
      depth: depth - frontClearance - rearClearance,
    },
  ];
  // Illustrative approach reservations, not an approved accessibility or escape plan.
  // Keep the first five circulation regions stable for the shared camera labels.
  doors.forEach((door) => {
    const start = Math.max(0, door.z - 0.3);
    const end = Math.min(depth, door.z + door.width + 0.3);
    aisles.push({
      id: `${door.id}-approach`,
      label: `${door.label} approach (study)`,
      kind: 'door-approach',
      x: width - 1.5,
      z: start,
      width: 1.5,
      depth: end - start,
    });
  });
  const pillars = [
    [0.22, 0.4],
    [0.5, 0.4],
    [0.77, 0.4],
    [0.22, 0.78],
    [0.77, 0.78],
  ].map(([x, z], index) => ({
    id: `P${index + 1}`,
    x: rounded(width * x - 0.22),
    z: rounded(depth * z - 0.22),
    width: 0.44,
    depth: 0.44,
  }));
  const columns = Math.floor((width - sideClearance * 2) / spaceWidth);
  const rows = Math.max(
    0,
    Math.floor((depth - frontClearance - rearClearance - spaceDepth) / rowPitch + 1),
  );
  const gridStart = (width - columns * spaceWidth) / 2;
  const slots = [];
  const exclusions = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const cell = {
        id: `${String.fromCharCode(65 + row)}-${String(column + 1).padStart(3, '0')}`,
        x: rounded(gridStart + column * spaceWidth),
        z: rounded(frontClearance + row * rowPitch),
        width: spaceWidth,
        depth: spaceDepth,
        row,
        column,
      };
      const aisle = aisles.find((area) => rectanglesOverlap(cell, area));
      const pillar = pillars.find((area) => rectanglesOverlap(cell, area, pillarClearance));
      if (aisle || pillar) {
        exclusions.push({
          ...cell,
          reason: aisle ? 'access' : 'column',
          obstacleId: (aisle || pillar).id,
        });
      } else slots.push(cell);
    }
  }
  return {
    width,
    depth,
    height,
    spaceWidth,
    spaceDepth,
    rowPitch,
    sideClearance,
    frontClearance,
    rearClearance,
    aisleWidth,
    pillarClearance,
    rows,
    columns,
    slots,
    pillars,
    aisles,
    exclusions,
    windows: [0.08, 0.3, 0.52, 0.74].map((position, index) => ({
      id: `W${index + 1}`,
      z: depth * position,
      width: depth * 0.16,
      sill: 1.15,
      height: 1.15,
    })),
    doors,
    measured: false,
  };
}

/** Orthographic camera shared by the hall and individual-space diagrams. */
export function createProjection(
  { width, depth, height },
  {
    yaw = -18,
    pitch = 38,
    viewportWidth = 1000,
    viewportHeight = 590,
    zoom = 1,
    centreX,
    centreY,
  } = {},
) {
  const a = (yaw * Math.PI) / 180;
  const p = (pitch * Math.PI) / 180;
  const transform = ([x, y, z]) => {
    const dx = x - width / 2;
    const dz = z - depth / 2;
    const rx = dx * Math.cos(a) - dz * Math.sin(a);
    const rz = dx * Math.sin(a) + dz * Math.cos(a);
    return [rx, rz * Math.sin(p) - y * Math.cos(p), rz * Math.cos(p) + y * Math.sin(p)];
  };
  const corners = [0, width].flatMap((x) =>
    [0, height].flatMap((y) => [0, depth].map((z) => transform([x, y, z]))),
  );
  const minX = Math.min(...corners.map((point) => point[0]));
  const maxX = Math.max(...corners.map((point) => point[0]));
  const minY = Math.min(...corners.map((point) => point[1]));
  const maxY = Math.max(...corners.map((point) => point[1]));
  const scale =
    Math.min((viewportWidth - 110) / (maxX - minX), (viewportHeight - 100) / (maxY - minY)) * zoom;
  return ([x, y, z]) => {
    const point = transform([x, y, z]);
    return [
      (centreX ?? viewportWidth / 2) + (point[0] - (minX + maxX) / 2) * scale,
      (centreY ?? viewportHeight / 2) + (point[1] - (minY + maxY) / 2) * scale,
      point[2],
    ];
  };
}

export const rectanglePoints = ({ x, z, width, depth }, y = 0) => [
  [x, y, z],
  [x + width, y, z],
  [x + width, y, z + depth],
  [x, y, z + depth],
];
