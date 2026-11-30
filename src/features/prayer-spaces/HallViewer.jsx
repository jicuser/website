import React, { useId, useMemo, useRef, useState } from 'react';
import { Eye, Layers, Minus, Plus, RotateCcw, RotateCw } from 'lucide-react';
import {
  createProjection,
  rectanglePoints,
  clipPrayerHallPolygon,
  prayerHallFootprint,
} from './layout';
import './hall-viewer.css';

const palette = {
  unallocated: { fill: '#214e5a', stroke: '#82b5bd' },
  available: { fill: '#214e5a', stroke: '#82b5bd' },
  partial: { fill: '#977032', stroke: '#f4d18a' },
  funded: { fill: '#317565', stroke: '#a8dfb3' },
};
const statusLabel = {
  unallocated: 'Prayer space',
  available: 'Available',
  partial: 'Part funded',
  funded: 'Funded',
};
const statusFor = (map, id) => (Object.hasOwn(palette, map?.[id]) ? map[id] : 'unallocated');
const pointAtWall = (layout, wall, offset, y = 0, inset = 0.04) => {
  if (wall === 'left') return [inset, y, offset];
  if (wall === 'right') return [layout.width - inset, y, offset];
  if (wall === 'front') return [offset, y, inset];
  return [offset, y, layout.depth - inset];
};
const toPoints = (vertices, project) =>
  vertices.map((point) => project(point).slice(0, 2).join(',')).join(' ');
const meanDepth = (vertices, project) =>
  vertices.reduce((sum, point) => sum + project(point)[2], 0) / vertices.length;
const pathFor = (vertices, project, close = false) =>
  vertices
    .map((point, index) => `${index ? 'L' : 'M'}${project(point).slice(0, 2).join(' ')}`)
    .join(' ') + (close ? 'Z' : '');
const eightPoint = (radius, transform) =>
  Array.from({ length: 16 }, (_, index) => {
    const angle = (index * Math.PI) / 8;
    const length = radius * (index % 2 ? 0.75 : 1);
    return transform(Math.cos(angle) * length, Math.sin(angle) * length);
  });

function cubeFaces(x, y, z, width, height, depth, colors) {
  return [
    {
      points: [
        [x, y, z],
        [x + width, y, z],
        [x + width, y + height, z],
        [x, y + height, z],
      ],
      fill: colors[0],
    },
    {
      points: [
        [x, y, z + depth],
        [x + width, y, z + depth],
        [x + width, y + height, z + depth],
        [x, y + height, z + depth],
      ],
      fill: colors[1],
    },
    {
      points: [
        [x, y, z],
        [x, y, z + depth],
        [x, y + height, z + depth],
        [x, y + height, z],
      ],
      fill: colors[2],
    },
    {
      points: [
        [x + width, y, z],
        [x + width, y, z + depth],
        [x + width, y + height, z + depth],
        [x + width, y + height, z],
      ],
      fill: colors[0],
    },
    {
      points: [
        [x, y + height, z],
        [x + width, y + height, z],
        [x + width, y + height, z + depth],
        [x, y + height, z + depth],
      ],
      fill: colors[3],
    },
  ];
}

function HallScene({
  layout,
  project,
  selectedId,
  hoveredId,
  setHoveredId,
  onSelect,
  statusById,
  ceiling,
  showDimensions,
  idPrefix,
}) {
  const { width: w, depth: d, height: h } = layout;
  const hasChamfer = layout.frontRightChamferWidth > 0 && layout.frontRightChamferDepth > 0;
  const frontEnd = w - (hasChamfer ? layout.frontRightChamferWidth : 0);
  const rightStart = hasChamfer ? layout.frontRightChamferDepth : 0;
  const conservatoryDepth = layout.conservatoryDepth || 0;
  const surfaces = [];
  const face = (key, vertices, fill, stroke = 'none', extra = {}) =>
    surfaces.push({ key, vertices, fill, stroke, ...extra });
  const addBox = (key, box, colors) =>
    cubeFaces(...box, colors).forEach((part, index) =>
      face(`${key}-${index}`, part.points, part.fill, 'rgba(255,255,255,.1)'),
    );
  // Openings are real gaps in the front wall, so the glazed space beyond
  // remains visible through the two double doors.
  const frontOpenings = [
    ...layout.windows.map((opening) => ({ ...opening, sill: opening.sill || 0 })),
    ...layout.doors.map((opening) => ({ ...opening, sill: 0 })),
  ].filter((opening) => opening.wall === 'front');
  const frontXs = [
    ...new Set([
      0,
      frontEnd,
      ...frontOpenings.flatMap((opening) => [opening.offset, opening.offset + opening.width]),
    ]),
  ].sort((a, b) => a - b);
  const frontYs = [
    ...new Set([
      0,
      1.02,
      h,
      ...frontOpenings.flatMap((opening) => [opening.sill, opening.sill + opening.height]),
    ]),
  ].sort((a, b) => a - b);
  for (let xi = 0; xi < frontXs.length - 1; xi += 1) {
    for (let yi = 0; yi < frontYs.length - 1; yi += 1) {
      const x0 = frontXs[xi],
        x1 = frontXs[xi + 1],
        y0 = frontYs[yi],
        y1 = frontYs[yi + 1];
      const x = (x0 + x1) / 2,
        y = (y0 + y1) / 2;
      if (
        frontOpenings.some(
          (opening) =>
            x > opening.offset &&
            x < opening.offset + opening.width &&
            y > opening.sill &&
            y < opening.sill + opening.height,
        )
      )
        continue;
      face(
        `front-wall-${xi}-${yi}`,
        [
          [x0, y0, 0],
          [x1, y0, 0],
          [x1, y1, 0],
          [x0, y1, 0],
        ],
        y1 <= 1.02 ? '#aba89b' : '#b6b4a9',
      );
    }
  }
  if (hasChamfer) {
    face(
      'front-right-angled-wall',
      [
        [frontEnd, 0, 0],
        [w, 0, rightStart],
        [w, h, rightStart],
        [frontEnd, h, 0],
      ],
      '#b9b8ab',
      '#d9d4c6',
    );
    face(
      'front-right-angled-plinth',
      [
        [frontEnd, 0, 0.02],
        [w - 0.02, 0, rightStart],
        [w - 0.02, 1.02, rightStart],
        [frontEnd, 1.02, 0.02],
      ],
      '#b4ae9d',
    );
  }
  if (conservatoryDepth > 0) {
    face(
      'glazed-lobby-floor',
      rectanglePoints(
        { x: 0, z: -conservatoryDepth, width: frontEnd, depth: conservatoryDepth },
        -0.02,
      ),
      '#82918b',
      '#b9cec8',
      { opacity: 0.7 },
    );
    face(
      'glazed-lobby-front',
      [
        [0, 0, -conservatoryDepth],
        [frontEnd, 0, -conservatoryDepth],
        [frontEnd, h, -conservatoryDepth],
        [0, h, -conservatoryDepth],
      ],
      '#b3d8d4',
      '#8fafad',
      { opacity: 0.16 },
    );
    [0, frontEnd].forEach((x) =>
      face(
        `glazed-lobby-side-${x}`,
        [
          [x, 0, -conservatoryDepth],
          [x, 0, 0],
          [x, h, 0],
          [x, h, -conservatoryDepth],
        ],
        '#b3d8d4',
        '#8fafad',
        { opacity: 0.15 },
      ),
    );
    face(
      'glazed-lobby-roof',
      rectanglePoints(
        { x: 0, z: -conservatoryDepth, width: frontEnd, depth: conservatoryDepth },
        h,
      ),
      '#a5d5ce',
      '#b5dad3',
      { opacity: 0.1 },
    );
    const panels = Math.ceil(frontEnd / 1.7);
    for (let index = 0; index <= panels; index += 1) {
      const x = (frontEnd * index) / panels;
      face(
        `glazed-lobby-frame-${index}`,
        [
          [x, 0, -conservatoryDepth],
          [x, h, -conservatoryDepth],
        ],
        'none',
        '#7b9c9c',
        { strokeWidth: 0.9, opacity: 0.8 },
      );
      face(
        `glazed-lobby-roof-frame-${index}`,
        [
          [x, h, -conservatoryDepth],
          [x, h, 0],
        ],
        'none',
        '#7b9c9c',
        { strokeWidth: 0.9, opacity: 0.8 },
      );
    }
  }
  face(
    'left-wall',
    [
      [0, 0, 0],
      [0, 0, d],
      [0, h, d],
      [0, h, 0],
    ],
    '#a9aaa1',
    '#d5d2c8',
  );
  face(
    'right-wall',
    [
      [w, 0, rightStart],
      [w, 0, d],
      [w, h, d],
      [w, h, rightStart],
    ],
    '#bfc0b7',
    '#d5d2c8',
    { opacity: 0.93 },
  );
  face(
    'left-stone-plinth',
    [
      [0.025, 0, 0],
      [0.025, 0, d],
      [0.025, 1.02, d],
      [0.025, 1.02, 0],
    ],
    '#b0ad9f',
  );
  face(
    'right-stone-plinth',
    [
      [w - 0.025, 0, rightStart],
      [w - 0.025, 0, d],
      [w - 0.025, 1.02, d],
      [w - 0.025, 1.02, rightStart],
    ],
    '#b9b5a7',
  );
  layout.windows.forEach((window) => {
    const at = (offset, y, inset = 0.045) => pointAtWall(layout, window.wall, offset, y, inset);
    const end = window.offset + window.width;
    face(
      window.id,
      [
        at(window.offset, window.sill),
        at(end, window.sill),
        at(end, window.sill + window.height),
        at(window.offset, window.sill + window.height),
      ],
      `url(#${idPrefix}-glass)`,
      '#293d3e',
      { strokeWidth: 3 },
    );
    for (let part = 1; part <= 3; part += 1) {
      const offset = window.offset + (window.width * part) / 4;
      face(
        `${window.id}-m${part}`,
        [at(offset, window.sill, 0.05), at(offset, window.sill + window.height, 0.05)],
        'none',
        '#30484b',
        { strokeWidth: 2.3 },
      );
    }
  });
  layout.doors.forEach((door) => {
    const at = (offset, y, inset = 0.05) => pointAtWall(layout, door.wall, offset, y, inset);
    const end = door.offset + door.width;
    face(
      door.id,
      [at(door.offset, 0), at(end, 0), at(end, door.height), at(door.offset, door.height)],
      `url(#${idPrefix}-glass)`,
      '#263e42',
      { strokeWidth: 3, opacity: door.wall === 'front' ? 0.57 : 0.92 },
    );
    if (door.leaves === 2)
      face(
        `${door.id}-middle`,
        [
          at(door.offset + door.width / 2, 0, 0.06),
          at(door.offset + door.width / 2, door.height, 0.06),
        ],
        'none',
        '#243d42',
        { strokeWidth: 2.4 },
      );
    const handle = door.offset + (door.leaves === 2 ? door.width / 2 : door.width) - 0.12;
    face(`${door.id}-handle`, [at(handle, 1, 0.07), at(handle, 1.35, 0.07)], 'none', '#f0dcb1', {
      strokeWidth: 2,
    });
  });
  // Smooth stone with restrained joints; no ribbed or acoustic wall panels.
  [0.9, 1.8].forEach((y) => {
    for (let index = 0; index < frontXs.length - 1; index += 1) {
      const x0 = frontXs[index],
        x1 = frontXs[index + 1],
        x = (x0 + x1) / 2;
      if (
        frontOpenings.some(
          (opening) =>
            x > opening.offset &&
            x < opening.offset + opening.width &&
            y > opening.sill &&
            y < opening.sill + opening.height,
        )
      )
        continue;
      face(
        `tile-joint-${y}-${index}`,
        [
          [x0, y, 0.035],
          [x1, y, 0.035],
        ],
        'none',
        '#e5e1d6',
        { opacity: 0.28 },
      );
    }
  });
  const arch = [
    [w / 2 - 0.95, 0, 0.07],
    [w / 2 - 0.95, 1.5, 0.07],
    [w / 2 - 0.65, 1.95, 0.07],
    [w / 2, 2.45, 0.07],
    [w / 2 + 0.65, 1.95, 0.07],
    [w / 2 + 0.95, 1.5, 0.07],
    [w / 2 + 0.95, 0, 0.07],
  ];
  face('mihrab', arch, '#a19a85', '#ffe4a7', { strokeWidth: 3.2 });
  [w / 2 - 3.1, w / 2 + 2.1].forEach((x, i) =>
    face(
      `screen-${i}`,
      [
        [x, 1.45, 0.06],
        [x + 1, 1.45, 0.06],
        [x + 1, 2.02, 0.06],
        [x, 2.02, 0.06],
      ],
      '#162c32',
      '#283c40',
    ),
  );

  layout.aisles.forEach((area) =>
    face(
      `aisle-${area.id}`,
      clipPrayerHallPolygon(rectanglePoints(area, 0.014), layout),
      '#87928b',
      '#b4c2b4',
      {
        opacity: 0.64,
        strokeDasharray: '6 5',
        strokeWidth: 0.65,
      },
    ),
  );
  layout.pillars.forEach((pillar) => {
    const { x, z, width, depth } = pillar;
    addBox(
      `${pillar.id}-stone`,
      [x, 0, z, width, h, depth],
      ['#a19e91', '#c9c5b7', '#b5b1a2', '#ded9c9'],
    );
    // A thin bronze edge and small geometric luminaire match the ceiling motif.
    [0.02, width - 0.02].forEach((offset) =>
      face(
        `${pillar.id}-bronze-${offset}`,
        [
          [x + offset, 0.04, z + depth + 0.008],
          [x + offset, h - 0.03, z + depth + 0.008],
        ],
        'none',
        '#ae8d58',
        { strokeWidth: 0.65 },
      ),
    );
    face(
      `${pillar.id}-geometric-light-edge`,
      eightPoint(Math.min(0.15, width * 0.34), (dx, dy) => [
        x + width / 2 + dx,
        1.8 + dy,
        z + depth + 0.014,
      ]),
      '#7c6a4c',
      '#967647',
      { strokeWidth: 1.4 },
    );
    face(
      `${pillar.id}-geometric-light`,
      eightPoint(Math.min(0.125, width * 0.28), (dx, dy) => [
        x + width / 2 + dx,
        1.8 + dy,
        z + depth + 0.018,
      ]),
      '#ffeac0',
      '#ffe2a3',
      { strokeWidth: 0.9 },
    );
  });
  layout.slots.forEach((space) => {
    const status = statusFor(statusById, space.id);
    const color = palette[status];
    const selected = space.id === selectedId;
    face(
      space.id,
      rectanglePoints(
        {
          ...space,
          x: space.x + 0.025,
          z: space.z + 0.025,
          width: space.width - 0.05,
          depth: space.depth - 0.05,
        },
        0.035,
      ),
      selected ? '#dbb657' : color.fill,
      selected ? '#ffe7a7' : color.stroke,
      {
        space,
        strokeWidth: selected ? 2.4 : 0.7,
        opacity: hoveredId && hoveredId !== space.id && !selected ? 0.72 : 0.94,
      },
    );
  });
  surfaces.sort((a, b) => meanDepth(a.vertices, project) - meanDepth(b.vertices, project));
  const selected = layout.slots.find((space) => space.id === selectedId);
  const focusId = selected?.id || layout.slots[0]?.id;
  const selectedBottom = selected && rectanglePoints(selected, 0.07);
  const selectedTop = selected && rectanglePoints(selected, h);
  const labelPoint =
    selected &&
    project([selected.x + selected.width / 2, h + 0.24, selected.z + selected.depth / 2]);
  const aislePoint = project([w / 2, 0.05, d - Math.max(layout.rearClearance / 2, 0.25)]);
  const frontPoint = project([w / 2, h + 0.35, 0]);
  const lobbyPoint = project([frontEnd / 2, 0.05, -conservatoryDepth / 2]);
  function handleKey(event, space) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(space.id);
      return;
    }
    const moves = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
    if (!moves[event.key]) return;
    event.preventDefault();
    const [rowDirection, columnDirection] = moves[event.key];
    const candidates = layout.slots.filter((item) =>
      rowDirection
        ? (item.row - space.row) * rowDirection > 0
        : item.row === space.row && (item.column - space.column) * columnDirection > 0,
    );
    candidates.sort((a, b) => {
      const score = (item) =>
        Math.abs(item.row - space.row) * (rowDirection ? 10 : 1) +
        Math.abs(item.column - space.column);
      return score(a) - score(b);
    });
    if (candidates[0]) {
      onSelect(candidates[0].id);
      event.currentTarget.ownerSVGElement
        ?.querySelector(`[data-space-id="${candidates[0].id}"]`)
        ?.focus();
    }
  }
  return (
    <>
      <defs>
        <linearGradient id={`${idPrefix}-glass`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#adc7c1" />
          <stop offset="1" stopColor="#47706e" />
        </linearGradient>
        <filter id={`${idPrefix}-shadow`} x="-30%" y="-30%" width="160%" height="180%">
          <feDropShadow dx="0" dy="13" stdDeviation="15" floodColor="#00151e" floodOpacity=".28" />
        </filter>
      </defs>
      <polygon
        points={toPoints(prayerHallFootprint(layout, -0.09), project)}
        fill="#102d3a"
        stroke="#bcb394"
        strokeWidth="2"
        filter={`url(#${idPrefix}-shadow)`}
      />
      {surfaces.map((surface) =>
        surface.space ? (
          <g
            key={surface.key}
            data-space-id={surface.space.id}
            role="button"
            tabIndex={surface.space.id === focusId ? 0 : -1}
            aria-label={`${surface.space.id}. ${statusLabel[statusFor(statusById, surface.space.id)]}. Select prayer space.`}
            aria-pressed={surface.space.id === selectedId}
            onKeyDown={(event) => handleKey(event, surface.space)}
            onClick={(event) => {
              if (event.detail === 0) onSelect(surface.space.id);
            }}
            onPointerEnter={() => setHoveredId(surface.space.id)}
            onPointerLeave={() => setHoveredId(null)}
            className="jic-hall-space"
          >
            <title>
              {surface.space.id} · {statusLabel[statusFor(statusById, surface.space.id)]}
            </title>
            <polygon
              points={toPoints(surface.vertices, project)}
              fill={surface.fill}
              stroke={surface.stroke}
              strokeWidth={surface.strokeWidth}
              opacity={surface.opacity}
            />
            <path
              d={pathFor(
                [
                  [surface.space.x + 0.13, 0.04, surface.space.z + 0.28],
                  [surface.space.x + surface.space.width / 2, 0.04, surface.space.z + 0.1],
                  [surface.space.x + surface.space.width - 0.13, 0.04, surface.space.z + 0.28],
                ],
                project,
              )}
              fill="none"
              stroke={surface.space.id === selectedId ? '#6e501c' : '#d7d3ac'}
              strokeWidth=".7"
              opacity=".6"
              pointerEvents="none"
            />
          </g>
        ) : (
          <polygon
            key={surface.key}
            points={toPoints(surface.vertices, project)}
            fill={surface.fill}
            stroke={surface.stroke}
            strokeWidth={surface.strokeWidth || 0.7}
            strokeDasharray={surface.strokeDasharray}
            opacity={surface.opacity ?? 1}
            pointerEvents="none"
          />
        ),
      )}
      {[0.25, 0.47].map((inset) => (
        <path
          key={inset}
          d={pathFor(prayerHallFootprint(layout, h, inset), project, true)}
          fill="none"
          stroke="#fff1c5"
          strokeWidth={ceiling ? 2.3 : 0.8}
          opacity={ceiling ? 0.95 : 0.45}
          pointerEvents="none"
        />
      ))}
      {ceiling && (
        <g pointerEvents="none">
          <polygon
            points={toPoints(prayerHallFootprint(layout, h), project)}
            fill="#f4f0dc"
            fillOpacity=".08"
            stroke="#e0cc9d"
            strokeDasharray="6 7"
          />
          {[0.24, 0.5, 0.76].flatMap((x) =>
            [0.23, 0.54, 0.85].map((z) => (
              <g key={`ceiling-light-${x}-${z}`}>
                <path
                  d={pathFor(
                    eightPoint(Math.min(w * 0.045, 0.85), (dx, dz) => [
                      w * x + dx,
                      h - 0.01,
                      d * z + dz,
                    ]),
                    project,
                    true,
                  )}
                  fill="none"
                  stroke="#a7864f"
                  strokeWidth="3.3"
                />
                <path
                  d={pathFor(
                    eightPoint(Math.min(w * 0.045, 0.85), (dx, dz) => [
                      w * x + dx,
                      h - 0.012,
                      d * z + dz,
                    ]),
                    project,
                    true,
                  )}
                  fill="none"
                  stroke="#ffe7b4"
                  strokeWidth="1.6"
                />
              </g>
            )),
          )}
        </g>
      )}
      {selected && (
        <g pointerEvents="none">
          <polygon
            points={toPoints(selectedTop, project)}
            fill="#efcc77"
            fillOpacity=".16"
            stroke="#ffdf8b"
            strokeWidth="1.3"
          />
          {selectedBottom.map((point, index) => (
            <path
              key={index}
              d={pathFor([point, selectedTop[index]], project)}
              stroke="#ffe2a1"
              strokeWidth="1.2"
              strokeDasharray="5 4"
            />
          ))}
          <rect
            x={labelPoint[0] - 42}
            y={labelPoint[1] - 14}
            width="84"
            height="27"
            rx="7"
            fill="#f0d394"
          />
          <text
            x={labelPoint[0]}
            y={labelPoint[1] + 4}
            textAnchor="middle"
            fill="#142f3d"
            fontSize="14"
            fontWeight="700"
          >
            {selected.id}
          </text>
        </g>
      )}
      <text
        x={frontPoint[0]}
        y={frontPoint[1]}
        textAnchor="middle"
        fill="#c8d7d7"
        fontSize="14"
        letterSpacing="1.5"
      >
        FRONT / QIBLA WALL
      </text>
      {conservatoryDepth > 0 && (
        <text x={lobbyPoint[0]} y={lobbyPoint[1]} textAnchor="middle" fill="#c9dfdc" fontSize="13">
          Glazed lobby
        </text>
      )}
      {layout.rearClearance > 0 && (
        <text
          x={aislePoint[0]}
          y={aislePoint[1] + 26}
          textAnchor="middle"
          fill="#c8d7d7"
          fontSize="13"
        >
          Clear access
        </text>
      )}
      {showDimensions && (
        <text x="500" y="570" textAnchor="middle" fill="#f0dbad" fontSize="15">
          {w.toFixed(1)} × {d.toFixed(1)} m · ceiling {h.toFixed(1)} m
        </text>
      )}
    </>
  );
}

function FloorPlan({ layout, selectedId, statusById, onSelect, showDimensions, noteId }) {
  const conservatoryDepth = layout.conservatoryDepth || 0;
  const scale = Math.min(850 / layout.width, 480 / (layout.depth + conservatoryDepth));
  const left = (1000 - layout.width * scale) / 2;
  const top = 46 + conservatoryDepth * scale;
  const toPlan = (vertices) => vertices.map(([x, , z]) => [left + x * scale, top + z * scale]);
  const frontEnd =
    layout.width -
    (layout.frontRightChamferWidth > 0 && layout.frontRightChamferDepth > 0
      ? layout.frontRightChamferWidth
      : 0);
  const wallPoint = (wall, offset, inset = 0) => {
    const [x, , z] = pointAtWall(layout, wall, offset, 0, inset);
    return [left + x * scale, top + z * scale];
  };
  const planPath = (vertices) =>
    vertices.map((point, index) => `${index ? 'L' : 'M'}${point.join(' ')}`).join(' ');
  return (
    <svg
      className="jic-hall-svg jic-hall-plan"
      viewBox="0 0 1000 610"
      role="group"
      aria-label="Prayer-space floor plan"
      aria-describedby={!layout.measured ? noteId : undefined}
    >
      {conservatoryDepth > 0 && (
        <g aria-label="Glazed lobby beyond the front doors">
          <rect
            x={left}
            y="46"
            width={frontEnd * scale}
            height={conservatoryDepth * scale}
            fill="#789a9729"
            stroke="#8aaba5"
            strokeDasharray="6 4"
          />
          <text
            x={left + (frontEnd * scale) / 2}
            y={46 + (conservatoryDepth * scale) / 2 + 4}
            textAnchor="middle"
            fill="#bcd2cd"
            fontSize="14"
          >
            Glazed lobby
          </text>
        </g>
      )}
      <path
        d={`${planPath(toPlan(prayerHallFootprint(layout)))} Z`}
        fill="#123443"
        stroke="#d2c4a0"
        strokeWidth="2"
      />
      {layout.aisles.map((area) => (
        <path
          key={area.id}
          d={`${planPath(toPlan(clipPrayerHallPolygon(rectanglePoints(area), layout)))} Z`}
          fill="#7f9187"
          opacity=".4"
          stroke="#afc5b7"
          strokeDasharray="5 4"
        />
      ))}
      {layout.windows.map((window) => (
        <path
          key={window.id}
          d={planPath([
            wallPoint(window.wall, window.offset),
            wallPoint(window.wall, window.offset + window.width),
          ])}
          stroke="#90c9d1"
          strokeWidth="7"
        />
      ))}
      {layout.doors.map((door) => {
        const leaf = door.width / door.leaves;
        const hinges =
          door.leaves === 2
            ? [
                [door.offset, 1],
                [door.offset + door.width, -1],
              ]
            : [[door.offset, 1]];
        return (
          <g key={door.id}>
            <title>{door.label}</title>
            <path
              d={planPath([
                wallPoint(door.wall, door.offset),
                wallPoint(door.wall, door.offset + door.width),
              ])}
              stroke="#efcf8d"
              strokeWidth="7"
            />
            {hinges.map(([offset, direction]) => {
              const swing = Array.from({ length: 9 }, (_, index) => {
                const angle = (index * Math.PI) / 16;
                return wallPoint(
                  door.wall,
                  offset + direction * leaf * Math.cos(angle),
                  leaf * Math.sin(angle) * (door.swing === 'outward' ? -1 : 1),
                );
              });
              return (
                <g key={offset}>
                  <path
                    d={planPath([wallPoint(door.wall, offset), swing[swing.length - 1]])}
                    stroke="#efcf8d"
                    strokeWidth="1.5"
                    fill="none"
                  />
                  <path
                    d={planPath(swing)}
                    stroke="#efcf8d"
                    strokeWidth="1"
                    strokeDasharray="4 4"
                    fill="none"
                  />
                </g>
              );
            })}
          </g>
        );
      })}
      {layout.slots.map((space) => {
        const color = palette[statusFor(statusById, space.id)];
        const selected = selectedId === space.id;
        return (
          <g
            key={space.id}
            role="button"
            tabIndex={0}
            aria-label={`${space.id}. ${statusLabel[statusFor(statusById, space.id)]}. Select prayer space.`}
            aria-pressed={selected}
            onClick={() => onSelect(space.id)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelect(space.id);
              }
            }}
            className="jic-hall-space"
          >
            <title>
              {space.id} · {space.width.toFixed(2)} × {space.depth.toFixed(2)} m
            </title>
            <rect
              x={left + space.x * scale + 1.5}
              y={top + space.z * scale + 1.5}
              width={space.width * scale - 3}
              height={space.depth * scale - 3}
              rx="3"
              fill={selected ? '#d6b466' : color.fill}
              stroke={selected ? '#fff1c5' : color.stroke}
              strokeWidth={selected ? 2.4 : 0.7}
            />
            <text
              x={left + (space.x + space.width / 2) * scale}
              y={top + (space.z + space.depth / 2) * scale + 4}
              textAnchor="middle"
              fill={selected ? '#142f3d' : '#e1e9e7'}
              fontSize="12"
              fontWeight={selected ? 700 : 400}
              pointerEvents="none"
            >
              {String.fromCharCode(65 + space.row)}
              {space.column + 1}
            </text>
          </g>
        );
      })}
      {layout.pillars.map((pillar) => (
        <g key={pillar.id}>
          <rect
            x={left + (pillar.x - layout.pillarClearance) * scale}
            y={top + (pillar.z - layout.pillarClearance) * scale}
            width={(pillar.width + layout.pillarClearance * 2) * scale}
            height={(pillar.depth + layout.pillarClearance * 2) * scale}
            fill="#eee0b8"
            fillOpacity=".14"
            stroke="#d4bd8d"
            strokeDasharray="3 3"
          />
          <rect
            x={left + pillar.x * scale}
            y={top + pillar.z * scale}
            width={pillar.width * scale}
            height={pillar.depth * scale}
            fill="#d1be97"
            stroke="#fff0ce"
          />
          <title>{pillar.id}: column and clear buffer</title>
        </g>
      ))}
      <text x="500" y="27" textAnchor="middle" fill="#d6deda" fontSize="15" letterSpacing="1.5">
        FRONT / QIBLA WALL
      </text>
      <text
        x={left - 24}
        y={top + (layout.depth * scale) / 2}
        fill="#93c6ce"
        fontSize="14"
        textAnchor="middle"
        transform={`rotate(-90 ${left - 24} ${top + (layout.depth * scale) / 2})`}
      >
        Left wall
      </text>
      <text
        x={left + layout.width * scale + 24}
        y={top + (layout.depth * scale) / 2}
        fill="#e7cc96"
        fontSize="14"
        textAnchor="middle"
        transform={`rotate(90 ${left + layout.width * scale + 24} ${top + (layout.depth * scale) / 2})`}
      >
        Right wall
      </text>
      <text
        x="500"
        y={top + layout.depth * scale + 27}
        textAnchor="middle"
        fill="#c9d9d6"
        fontSize="14"
      >
        {showDimensions ? `${layout.width.toFixed(1)} × ${layout.depth.toFixed(1)} m · ` : ''}
        {layout.slots.length} prayer spaces
      </text>
    </svg>
  );
}

export default function HallViewer({
  layout,
  selectedId,
  onSelect,
  statusById = {},
  view = '3d',
  showDimensions = false,
}) {
  const idPrefix = useId().replaceAll(':', '');
  const noteId = `${idPrefix}-layout-note`;
  const [yaw, setYaw] = useState(-18);
  const [pitch, setPitch] = useState(38);
  const [zoom, setZoom] = useState(1);
  const [planZoom, setPlanZoom] = useState(1);
  const [ceiling, setCeiling] = useState(false);
  const [hoveredId, setHoveredId] = useState(null);
  const drag = useRef(null);
  const planStage = useRef(null);
  const project = useMemo(
    () => createProjection(layout, { yaw, pitch, zoom }),
    [layout, yaw, pitch, zoom],
  );
  const isPlan = view === 'plan' || view === 'floorplan';
  const activeZoom = isPlan ? planZoom : zoom;
  const changeZoom = (direction) => {
    if (isPlan) setPlanZoom((value) => Math.max(1, Math.min(3, value + direction * 0.25)));
    else setZoom((value) => Math.max(0.75, Math.min(1.65, value + direction * 0.1)));
  };
  const reset = () => {
    if (isPlan) {
      setPlanZoom(1);
      planStage.current?.scrollTo({ top: 0, left: 0 });
      return;
    }
    setYaw(-18);
    setPitch(38);
    setZoom(1);
    setCeiling(false);
  };
  const onPointerDown = (event) => {
    if (event.button !== 0) return;
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      yaw,
      pitch,
      moved: false,
      spaceId: event.target.closest('[data-space-id]')?.getAttribute('data-space-id'),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event) => {
    if (!drag.current) return;
    const dx = event.clientX - drag.current.x;
    const dy = event.clientY - drag.current.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) drag.current.moved = true;
    if (drag.current.moved) {
      setYaw(Math.max(-165, Math.min(165, drag.current.yaw + dx * 0.24)));
      setPitch(Math.max(22, Math.min(72, drag.current.pitch + dy * 0.16)));
    }
  };
  const onPointerUp = (event) => {
    if (drag.current && !drag.current.moved && drag.current.spaceId) onSelect(drag.current.spaceId);
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  };
  return (
    <div className="jic-hall-viewer">
      <div className="jic-hall-caption">
        <span>
          <span className="jic-hall-caption-dot" />
          {isPlan ? 'Floor plan' : 'Prayer hall'}
        </span>
        <span>Select a space</span>
      </div>
      <div
        className={`jic-hall-stage${isPlan ? ' jic-hall-plan-stage' : ''}`}
        ref={planStage}
        tabIndex={isPlan ? 0 : undefined}
        role={isPlan ? 'region' : undefined}
        aria-label={
          isPlan
            ? 'Scrollable floor plan. Zoom in for larger spaces, then scroll or swipe to pan.'
            : undefined
        }
      >
        {isPlan ? (
          <div
            className="jic-hall-plan-canvas"
            style={{ width: `${planZoom * 100}%`, minWidth: `${650 * planZoom}px` }}
          >
            <FloorPlan {...{ layout, selectedId, statusById, onSelect, showDimensions, noteId }} />
          </div>
        ) : (
          <svg
            className="jic-hall-svg jic-hall-orbit"
            viewBox="0 0 1000 590"
            role="group"
            aria-label="Prayer hall. Drag to rotate, or select a prayer space."
            aria-describedby={!layout.measured ? noteId : undefined}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              drag.current = null;
            }}
          >
            <HallScene
              {...{
                layout,
                project,
                selectedId,
                hoveredId,
                setHoveredId,
                onSelect,
                statusById,
                ceiling,
                showDimensions,
                idPrefix,
              }}
            />
          </svg>
        )}
      </div>
      <div
        className="jic-hall-controls"
        aria-label={isPlan ? 'Floor plan controls' : '3D view controls'}
      >
        {!isPlan && (
          <>
            <button
              type="button"
              onClick={() => setYaw((value) => Math.max(-165, value - 15))}
              aria-label="Rotate hall left"
            >
              <RotateCcw size={16} />
              <span>Rotate</span>
            </button>
            <button
              type="button"
              onClick={() => setYaw((value) => Math.min(165, value + 15))}
              aria-label="Rotate hall right"
            >
              <RotateCw size={16} />
            </button>
            <span className="jic-hall-controls-separator" />
          </>
        )}
        <button
          type="button"
          onClick={() => changeZoom(-1)}
          aria-label="Zoom out"
          disabled={activeZoom <= (isPlan ? 1 : 0.75)}
        >
          <Minus size={17} />
        </button>
        <output aria-label="Zoom level">{Math.round(activeZoom * 100)}%</output>
        <button
          type="button"
          onClick={() => changeZoom(1)}
          aria-label="Zoom in"
          disabled={activeZoom >= (isPlan ? 3 : 1.65)}
        >
          <Plus size={17} />
        </button>
        {!isPlan && (
          <button
            type="button"
            aria-pressed={ceiling}
            onClick={() => setCeiling((value) => !value)}
          >
            <Layers size={16} />
            <span>Ceiling</span>
          </button>
        )}
        <button type="button" onClick={reset}>
          <Eye size={16} />
          <span>Reset view</span>
        </button>
      </div>
      <div className="jic-hall-key">
        <span>
          <i className="jic-hall-key-column" />
          Column + clearance
        </span>
        <span>
          <i className="jic-hall-key-access" />
          Clear access
        </span>
        <span>
          {isPlan
            ? 'Zoom for larger spaces · scroll or swipe to pan · tap to select'
            : 'Drag to orbit · tap a space to select'}
        </span>
      </div>
      {!layout.measured && (
        <p id={noteId} className="jic-hall-layout-note">
          Dimensions and positions will be confirmed from a measured plan.
        </p>
      )}
    </div>
  );
}
