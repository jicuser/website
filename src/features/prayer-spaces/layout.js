/** Shared metre-based geometry for the prayer hall and floor plan. */
export const DEFAULT_LAYOUT_OPTIONS = Object.freeze({
  width: 18,
  depth: 12.6,
  height: 2.7,
  spaceWidth: 0.75,
  spaceDepth: 1.2,
  rowPitch: 1.35,
  leftClearance: 1,
  rightClearance: 1,
  frontClearance: 1.6,
  rearClearance: 1.2,
  aisleWidth: 0,
  aislePosition: 10.98,
  pillarClearance: 0.2,
  frontRightChamferWidth: 0.9,
  frontRightChamferDepth: 0.9,
  conservatoryDepth: 2.4,
  measured: false,
});

export const PRAYER_LAYOUT_LIMITS = Object.freeze({
  width: [10, 28],
  depth: [8, 24],
  height: [2.4, 4.5],
  spaceWidth: [0.65, 1],
  spaceDepth: [1.1, 1.6],
  rowPitch: [1.1, 1.8],
  leftClearance: [0, 3.5],
  rightClearance: [0, 3.5],
  frontClearance: [0, 4],
  rearClearance: [0, 4],
  aisleWidth: [0, 3],
  aislePosition: [0, 28],
  pillarClearance: [0, 1],
  frontRightChamferWidth: [0, 3],
  frontRightChamferDepth: [0, 3],
  conservatoryDepth: [0, 6],
});
export const PRAYER_LAYOUT_OBJECT_LIMITS = Object.freeze({ pillars: 32, windows: 24, doors: 16 });
const WALLS = ['left', 'right', 'front', 'rear'];
const rounded = (value) => Math.round(value * 10000) / 10000;
const numeric = (value) =>
  (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) &&
  Number.isFinite(Number(value));
const finite = (value, fallback, min, max) =>
  numeric(value) ? rounded(Math.min(max, Math.max(min, Number(value)))) : fallback;
const object = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const readRaw = (value) => {
  if (typeof value === 'string' && value.length <= 65536) {
    try {
      return object(JSON.parse(value));
    } catch {
      return {};
    }
  }
  return object(value);
};
const wallLength = (wall, options) =>
  wall === 'left' || wall === 'right' ? options.depth : options.width;
const wallRange = (wall, options) => {
  const cut = options.frontRightChamferWidth > 0 && options.frontRightChamferDepth > 0;
  return {
    start: wall === 'right' && cut ? options.frontRightChamferDepth : 0,
    end:
      wall === 'front' && cut
        ? options.width - options.frontRightChamferWidth
        : wallLength(wall, options),
  };
};
const openingOffset = (item) =>
  item.offset ?? (item.wall === 'front' || item.wall === 'rear' ? item.x : item.z);

export function rectanglesOverlap(a, b, clearance = 0) {
  const epsilon = 0.00001;
  return (
    a.x < b.x + b.width + clearance - epsilon &&
    a.x + a.width > b.x - clearance + epsilon &&
    a.z < b.z + b.depth + clearance - epsilon &&
    a.z + a.depth > b.z - clearance + epsilon
  );
}

function defaultPillars(width, depth) {
  return [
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
}
function defaultWindows(depth) {
  return [0.08, 0.3, 0.52, 0.74].map((position, index) => ({
    id: `W${index + 1}`,
    wall: 'left',
    offset: rounded(depth * position),
    width: rounded(depth * 0.16),
    sill: 1.15,
    height: 1.15,
  }));
}
function defaultDoors(width, depth) {
  return [
    ...[0.25, 0.75].map((position, index) => ({
      id: `front-${index === 0 ? 'left' : 'right'}`,
      label: `Front ${index === 0 ? 'left' : 'right'} double doors`,
      wall: 'front',
      offset: rounded(width * position - 0.85),
      width: 1.7,
      height: 2.3,
      leaves: 2,
      swing: 'outward',
      approachDepth: 1.5,
      approachPadding: 0.3,
    })),
    {
      id: 'entrance',
      label: 'Glazed entrance',
      wall: 'right',
      offset: rounded(depth * 0.34),
      width: 2.15,
      height: 2.3,
      leaves: 2,
      approachDepth: 1.5,
      approachPadding: 0.3,
    },
    {
      id: 'rear-exit',
      label: 'Glazed exit',
      wall: 'right',
      offset: rounded(depth * 0.76),
      width: 1.7,
      height: 2.3,
      leaves: 2,
      approachDepth: 1.5,
      approachPadding: 0.3,
    },
  ];
}
function uniqueId(raw, fallback, seen) {
  const candidate =
    typeof raw === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(raw) ? raw : fallback;
  let id = candidate;
  let counter = 2;
  while (seen.has(id)) {
    id = `${candidate.slice(0, 34)}-${counter}`;
    counter += 1;
  }
  seen.add(id);
  return id;
}

/** Accept stored JSON or an object and return bounded, finite renderable geometry. */
export function normalisePrayerLayoutOptions(raw = {}) {
  const source = readRaw(raw);
  const result = { ...DEFAULT_LAYOUT_OPTIONS };
  for (const [key, [min, max]] of Object.entries(PRAYER_LAYOUT_LIMITS)) {
    const legacySide =
      key === 'leftClearance' || key === 'rightClearance' ? source.sideClearance : undefined;
    result[key] = finite(source[key] ?? legacySide, DEFAULT_LAYOUT_OPTIONS[key], min, max);
  }
  result.rowPitch = Math.max(result.spaceDepth, result.rowPitch);
  result.aislePosition = finite(
    source.aislePosition,
    rounded(result.width * 0.61),
    result.aisleWidth / 2,
    result.width - result.aisleWidth / 2,
  );
  result.measured = source.measured === true;
  // A newly introduced corner must be checked before an older saved plan can
  // continue to describe itself as measured.
  if (
    source.measured === true &&
    (source.frontRightChamferWidth === undefined || source.frontRightChamferDepth === undefined)
  )
    result.measured = false;
  const seen = new Set();
  const pillars = Array.isArray(source.pillars)
    ? source.pillars
    : defaultPillars(result.width, result.depth);
  result.pillars = pillars.slice(0, PRAYER_LAYOUT_OBJECT_LIMITS.pillars).map((rawPillar, index) => {
    const item = object(rawPillar);
    const width = finite(item.width, 0.44, 0.1, 2);
    const depth = finite(item.depth, 0.44, 0.1, 2);
    return {
      id: uniqueId(item.id, `P${index + 1}`, seen),
      x: finite(item.x, 0, 0, result.width - width),
      z: finite(item.z, 0, 0, result.depth - depth),
      width,
      depth,
    };
  });
  for (const kind of ['windows', 'doors']) {
    const sourceItems = Array.isArray(source[kind])
      ? source[kind]
      : kind === 'windows'
        ? defaultWindows(result.depth)
        : defaultDoors(result.width, result.depth);
    result[kind] = sourceItems.slice(0, PRAYER_LAYOUT_OBJECT_LIMITS[kind]).map((rawItem, index) => {
      const item = object(rawItem);
      const isDoor = kind === 'doors';
      const wall = WALLS.includes(item.wall) ? item.wall : isDoor ? 'right' : 'left';
      const range = wallRange(wall, result);
      const width = finite(
        item.width,
        isDoor ? 1.7 : 2,
        isDoor ? 0.6 : 0.25,
        Math.min(6, range.end - range.start),
      );
      const offset = finite(
        openingOffset({ ...item, wall }),
        range.start,
        range.start,
        range.end - width,
      );
      const sill = isDoor ? 0 : finite(item.sill, 1.15, 0, result.height - 0.2);
      const height = finite(
        item.height,
        Math.min(isDoor ? 2.3 : 1.15, result.height - sill),
        isDoor ? 1.8 : 0.2,
        result.height - sill,
      );
      const opening = {
        id: uniqueId(item.id, `${isDoor ? 'D' : 'W'}${index + 1}`, seen),
        wall,
        offset,
        width,
        height,
      };
      if (!isDoor) return { ...opening, sill };
      return {
        ...opening,
        label: typeof item.label === 'string' ? item.label.trim().slice(0, 80) : 'Entrance',
        leaves: Number(item.leaves) === 1 ? 1 : 2,
        swing: item.swing === 'outward' ? 'outward' : 'inward',
        approachDepth: finite(
          item.approachDepth,
          1.5,
          0.6,
          Math.min(4, wall === 'left' || wall === 'right' ? result.width : result.depth),
        ),
        approachPadding: finite(item.approachPadding, 0.3, 0, 1.5),
      };
    });
  }
  return result;
}

function doorApproach(door, options) {
  const length = wallLength(door.wall, options);
  // Invalid drafts still reserve the modelled leaf sweep in the preview;
  // validation separately asks the editor to correct the approach depth.
  const approachDepth = Math.max(door.approachDepth, door.width / door.leaves);
  const start = Math.max(0, door.offset - door.approachPadding);
  const end = Math.min(length, door.offset + door.width + door.approachPadding);
  const base = {
    id: `${door.id}-approach`,
    label: `${door.label} approach`,
    kind: 'door-approach',
  };
  if (door.wall === 'left')
    return { ...base, x: 0, z: start, width: approachDepth, depth: end - start };
  if (door.wall === 'right')
    return {
      ...base,
      x: options.width - approachDepth,
      z: start,
      width: approachDepth,
      depth: end - start,
    };
  if (door.wall === 'front')
    return { ...base, x: start, z: 0, width: end - start, depth: approachDepth };
  return {
    ...base,
    x: start,
    z: options.depth - approachDepth,
    width: end - start,
    depth: approachDepth,
  };
}

/** Validate admin edits without silently moving measured structure or openings. */
export function validatePrayerLayoutOptions(raw = {}) {
  const source = readRaw(raw);
  const value = normalisePrayerLayoutOptions(source);
  const errors = {};
  const checkNumber = (rawValue, key, min, max) => {
    if (!numeric(rawValue) || Number(rawValue) < min || Number(rawValue) > max)
      errors[key] = `Enter a number from ${min} to ${max}.`;
  };
  if (typeof raw === 'string') {
    try {
      JSON.parse(raw);
    } catch {
      errors.layout = 'Enter valid layout JSON.';
    }
  }
  for (const [key, [min, max]] of Object.entries(PRAYER_LAYOUT_LIMITS)) {
    if (source[key] !== undefined) checkNumber(source[key], key, min, max);
  }
  if (source.measured !== undefined && typeof source.measured !== 'boolean')
    errors.measured = 'Choose whether these dimensions have been measured.';
  if (value.frontRightChamferWidth > 0 !== value.frontRightChamferDepth > 0)
    errors.frontRightChamferDepth =
      'Enter both corner measurements, or set both to zero for a square corner.';
  if (numeric(source.rowPitch) && Number(source.rowPitch) < value.spaceDepth)
    errors.rowPitch = 'Row pitch must be at least the prayer-space depth.';
  if (value.leftClearance + value.rightClearance + value.spaceWidth > value.width)
    errors.leftClearance = 'Perimeter clearances leave no complete prayer space.';
  if (value.frontClearance + value.rearClearance + value.spaceDepth > value.depth)
    errors.frontClearance = 'Front and rear clearances leave no complete prayer row.';
  if (
    value.aisleWidth > 0 &&
    numeric(source.aislePosition) &&
    (Number(source.aislePosition) < value.aisleWidth / 2 ||
      Number(source.aislePosition) + value.aisleWidth / 2 > value.width)
  )
    errors.aislePosition = 'Keep the full aisle inside the hall.';
  const allIds = new Set();
  for (const kind of ['pillars', 'windows', 'doors']) {
    if (source[kind] === undefined) continue;
    if (!Array.isArray(source[kind])) {
      errors[kind] = 'Enter a list of objects.';
      continue;
    }
    if (source[kind].length > PRAYER_LAYOUT_OBJECT_LIMITS[kind])
      errors[kind] = `Use at most ${PRAYER_LAYOUT_OBJECT_LIMITS[kind]} objects.`;
    source[kind].slice(0, PRAYER_LAYOUT_OBJECT_LIMITS[kind]).forEach((rawItem, index) => {
      const item = object(rawItem);
      const prefix = `${kind}.${index}`;
      if (
        !item.id ||
        typeof item.id !== 'string' ||
        !/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(item.id) ||
        allIds.has(item.id)
      )
        errors[`${prefix}.id`] =
          'Use a unique ID of up to 40 letters, numbers, hyphens or underscores.';
      allIds.add(item.id);
      if (kind === 'pillars') {
        checkNumber(item.width, `${prefix}.width`, 0.1, 2);
        checkNumber(item.depth, `${prefix}.depth`, 0.1, 2);
        checkNumber(item.x, `${prefix}.x`, 0, rounded(value.width - value.pillars[index].width));
        checkNumber(item.z, `${prefix}.z`, 0, rounded(value.depth - value.pillars[index].depth));
      } else {
        const opening = value[kind][index];
        if (item.wall !== undefined && !WALLS.includes(item.wall))
          errors[`${prefix}.wall`] = 'Choose left, right, front or rear.';
        const range = wallRange(opening.wall, value);
        const length = range.end - range.start;
        checkNumber(
          openingOffset(item),
          `${prefix}.offset`,
          range.start,
          rounded(range.end - opening.width),
        );
        checkNumber(
          item.width,
          `${prefix}.width`,
          kind === 'doors' ? 0.6 : 0.25,
          Math.min(6, length),
        );
        checkNumber(
          item.height,
          `${prefix}.height`,
          kind === 'doors' ? 1.8 : 0.2,
          rounded(value.height - (opening.sill || 0)),
        );
        if (kind === 'windows')
          checkNumber(item.sill, `${prefix}.sill`, 0, rounded(value.height - 0.2));
        else {
          if (![1, 2].includes(Number(item.leaves)))
            errors[`${prefix}.leaves`] = 'Choose one or two door leaves.';
          if (item.swing !== undefined && !['inward', 'outward'].includes(item.swing))
            errors[`${prefix}.swing`] = 'Choose whether the door opens inward or outward.';
          if (item.approachDepth !== undefined)
            checkNumber(item.approachDepth, `${prefix}.approachDepth`, 0.6, 4);
          if (item.approachPadding !== undefined)
            checkNumber(item.approachPadding, `${prefix}.approachPadding`, 0, 1.5);
          if (opening.width / opening.leaves > opening.approachDepth)
            errors[`${prefix}.approachDepth`] = 'The approach must contain the modelled door leaf.';
        }
      }
    });
  }
  value.pillars.forEach((pillar, index) => {
    if (!rectangleInsidePrayerHall(pillar, value))
      errors[`pillars.${index}.x`] ||=
        'Keep the full pillar inside the hall, clear of the angled corner.';
    if (
      value.pillars.some(
        (other, otherIndex) => otherIndex < index && rectanglesOverlap(pillar, other),
      )
    )
      errors[`pillars.${index}.x`] ||= 'Pillar footprints must not overlap.';
    if (
      value.aisleWidth > 0 &&
      rectanglesOverlap(pillar, {
        x: value.aislePosition - value.aisleWidth / 2,
        z: value.frontClearance,
        width: value.aisleWidth,
        depth: Math.max(0, value.depth - value.frontClearance - value.rearClearance),
      })
    )
      errors.aislePosition ||= 'The aisle crosses a pillar. Move it or set its width to zero.';
    if (value.doors.some((door) => rectanglesOverlap(pillar, doorApproach(door, value))))
      errors[`pillars.${index}.x`] ||= 'This pillar intersects a reserved door approach.';
  });
  const openings = [
    ...value.windows.map((item, index) => ({ ...item, key: `windows.${index}` })),
    ...value.doors.map((item, index) => ({ ...item, sill: 0, key: `doors.${index}` })),
  ];
  openings.forEach((item, index) => {
    if (
      openings.some(
        (other, otherIndex) =>
          otherIndex < index &&
          item.wall === other.wall &&
          rectanglesOverlap(
            { x: item.offset, z: item.sill, width: item.width, depth: item.height },
            { x: other.offset, z: other.sill, width: other.width, depth: other.height },
          ),
      )
    )
      errors[`${item.key}.offset`] ||= 'Wall openings must not overlap.';
  });
  if (
    value.conservatoryDepth > 0 &&
    value.doors.some(
      (door) =>
        door.wall === 'front' &&
        door.swing === 'outward' &&
        door.width / door.leaves > value.conservatoryDepth,
    )
  )
    errors.conservatoryDepth =
      'The glazed space must be deep enough for the front door leaves to open.';
  return { valid: Object.keys(errors).length === 0, errors, value };
}

/** The angled front-right wall removes a triangular corner from the hall. */
export function pointInsidePrayerHall(x, z, layout) {
  const epsilon = 0.00001;
  if (x < -epsilon || z < -epsilon || x > layout.width + epsilon || z > layout.depth + epsilon)
    return false;
  const cw = layout.frontRightChamferWidth || 0;
  const cd = layout.frontRightChamferDepth || 0;
  return !(cw > 0 && cd > 0) || cw * z - cd * (x - layout.width + cw) >= -epsilon;
}

export function rectangleInsidePrayerHall(rectangle, layout) {
  return rectanglePoints(rectangle).every(([x, , z]) => pointInsidePrayerHall(x, z, layout));
}

/** Clip a horizontal polygon to the diagonal wall; retained y coordinates stay exact. */
export function clipPrayerHallPolygon(vertices, layout, inset = 0) {
  const cw = layout.frontRightChamferWidth || 0;
  const cd = layout.frontRightChamferDepth || 0;
  if (!(cw > 0 && cd > 0)) return vertices;
  const distance = ([x, , z]) => cw * z - cd * (x - layout.width + cw) - inset * Math.hypot(cw, cd);
  const output = [];
  for (let index = 0; index < vertices.length; index += 1) {
    const current = vertices[index];
    const previous = vertices[(index + vertices.length - 1) % vertices.length];
    const dc = distance(current),
      dp = distance(previous);
    if (dc >= 0 !== dp >= 0) {
      const fraction = dp / (dp - dc);
      output.push(previous.map((value, axis) => value + fraction * (current[axis] - value)));
    }
    if (dc >= 0) output.push(current);
  }
  return output;
}

export function prayerHallFootprint(layout, y = 0, inset = 0) {
  return clipPrayerHallPolygon(
    rectanglePoints(
      { x: inset, z: inset, width: layout.width - inset * 2, depth: layout.depth - inset * 2 },
      y,
    ),
    layout,
    inset,
  );
}

export function createPrayerLayout(options = {}) {
  const value = normalisePrayerLayoutOptions(options);
  const {
    width,
    depth,
    height,
    spaceWidth,
    spaceDepth,
    rowPitch,
    leftClearance,
    rightClearance,
    frontClearance,
    rearClearance,
    aisleWidth,
    aislePosition,
    pillarClearance,
    pillars,
    windows,
    doors,
  } = value;
  const interiorDepth = Math.max(0, depth - frontClearance - rearClearance);
  const aisles = [
    { id: 'front', label: 'Front access', x: 0, z: 0, width, depth: frontClearance },
    {
      id: 'rear',
      label: 'Rear access',
      x: 0,
      z: depth - rearClearance,
      width,
      depth: rearClearance,
    },
    {
      id: 'left',
      label: 'Left-side access',
      x: 0,
      z: frontClearance,
      width: leftClearance,
      depth: interiorDepth,
    },
    {
      id: 'right',
      label: 'Right-side access',
      x: width - rightClearance,
      z: frontClearance,
      width: rightClearance,
      depth: interiorDepth,
    },
  ].filter((area) => area.width > 0 && area.depth > 0);
  if (aisleWidth > 0)
    aisles.push({
      id: 'central',
      label: 'Clear access',
      x: aislePosition - aisleWidth / 2,
      z: frontClearance,
      width: aisleWidth,
      depth: interiorDepth,
    });
  aisles.push(...doors.map((door) => doorApproach(door, value)));
  const interiorWidth = Math.max(0, width - leftClearance - rightClearance);
  const columns = Math.floor(interiorWidth / spaceWidth);
  const rows = Math.max(
    0,
    Math.floor((depth - frontClearance - rearClearance - spaceDepth) / rowPitch + 1),
  );
  const gridStart = leftClearance + (interiorWidth - columns * spaceWidth) / 2;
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
      const outsideWall = !rectangleInsidePrayerHall(cell, value);
      if (aisle || pillar || outsideWall)
        exclusions.push({
          ...cell,
          reason: outsideWall ? 'wall' : aisle ? 'access' : 'column',
          obstacleId: outsideWall ? 'front-right-corner' : (aisle || pillar).id,
        });
      else slots.push(cell);
    }
  }
  return { ...value, rows, columns, slots, aisles, exclusions };
}

/** Orthographic camera shared by the hall and individual-space diagrams. */
export function createProjection(
  { width, depth, height, conservatoryDepth = 0 },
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
    const dz = z - (depth - conservatoryDepth) / 2;
    const rx = dx * Math.cos(a) - dz * Math.sin(a);
    const rz = dx * Math.sin(a) + dz * Math.cos(a);
    return [rx, rz * Math.sin(p) - y * Math.cos(p), rz * Math.cos(p) + y * Math.sin(p)];
  };
  const corners = [0, width].flatMap((x) =>
    [0, height].flatMap((y) => [-conservatoryDepth, depth].map((z) => transform([x, y, z]))),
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
