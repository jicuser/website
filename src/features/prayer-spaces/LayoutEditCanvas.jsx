import React, { useId, useRef } from 'react';
import { prayerHallFootprint } from './layout';
import { movePrayerLayoutObject } from './layoutEditorModel';

const title = (kind) => ({ pillars: 'Pillar', windows: 'Window', doors: 'Door' })[kind];
function openingRect(item, layout) {
  const thickness = 0.2;
  if (item.wall === 'left')
    return { x: -0.1, y: item.offset, width: thickness, height: item.width };
  if (item.wall === 'right')
    return { x: layout.width - 0.1, y: item.offset, width: thickness, height: item.width };
  return {
    x: item.offset,
    y: item.wall === 'front' ? -0.1 : layout.depth - 0.1,
    width: item.width,
    height: thickness,
  };
}

export default function LayoutEditCanvas({ value, layout, selection, onSelect, onChange }) {
  const svgRef = useRef(null);
  const clipId = `prayer-plan-${useId().replace(/:/g, '')}`;
  const drag = useRef(null);
  const margin = 0.65;
  const lobby = layout.conservatoryDepth || 0;
  const footprint = prayerHallFootprint(layout)
    .map(([x, , z]) => `${x},${z}`)
    .join(' ');
  const point = (event) => {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!matrix) return null;
    const p = svg.createSVGPoint();
    p.x = event.clientX;
    p.y = event.clientY;
    return p.matrixTransform(matrix.inverse());
  };
  function start(event, next) {
    if (event.button !== 0) return;
    const at = point(event);
    if (!at) return;
    event.preventDefault();
    onSelect(next);
    drag.current = { point: at, value, selection: next, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }
  function move(event) {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    const at = point(event);
    if (!at) return;
    onChange(
      movePrayerLayoutObject(
        drag.current.value,
        drag.current.selection,
        at.x - drag.current.point.x,
        at.y - drag.current.point.y,
      ),
    );
  }
  function end(event) {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  }
  function keyboard(event, next) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(next);
      return;
    }
    const step = event.shiftKey ? 0.25 : 0.05;
    const delta = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[event.key];
    if (!delta) return;
    event.preventDefault();
    onSelect(next);
    onChange(movePrayerLayoutObject(value, next, ...delta));
  }
  const handlers = (kind, item) => {
    const next = { kind, id: item.id };
    return {
      role: 'button',
      tabIndex: 0,
      'aria-label': `${title(kind)} ${item.id}. Select or drag to move.`,
      'aria-pressed': selection?.kind === kind && selection?.id === item.id,
      onPointerDown: (event) => start(event, next),
      onPointerMove: move,
      onPointerUp: end,
      onPointerCancel: end,
      onLostPointerCapture: end,
      onKeyDown: (event) => keyboard(event, next),
      onClick: () => onSelect(next),
    };
  };
  return (
    <div className="ps-edit-canvas-wrap">
      <p className="ps-edit-canvas-label">Front / qibla wall · conservatory beyond</p>
      <svg
        ref={svgRef}
        className="ps-edit-canvas"
        viewBox={`${-margin} ${-lobby - margin} ${layout.width + margin * 2} ${layout.depth + lobby + margin * 2}`}
        aria-label="Editable prayer-hall floor plan"
        role="group"
      >
        <defs>
          <clipPath id={clipId}>
            <polygon points={footprint} />
          </clipPath>
        </defs>
        {lobby > 0 && (
          <rect
            x="0"
            y={-lobby}
            width={layout.width - layout.frontRightChamferWidth}
            height={lobby}
            fill="#294d57"
            stroke="#79a0a4"
            strokeDasharray=".16 .13"
            strokeWidth=".04"
          />
        )}
        <polygon points={footprint} fill="#123442" stroke="#e0cf9f" strokeWidth=".07" />
        <g clipPath={`url(#${clipId})`}>
          {layout.aisles.map((area) => (
            <rect
              key={area.id}
              x={area.x}
              y={area.z}
              width={area.width}
              height={area.depth}
              fill="#b2c5b1"
              opacity=".18"
            />
          ))}
          {layout.slots.map((space) => (
            <rect
              key={space.id}
              x={space.x}
              y={space.z}
              width={space.width - 0.04}
              height={space.depth - 0.04}
              rx=".05"
              fill="#2c5660"
              stroke="#74999d"
              strokeWidth=".02"
            />
          ))}
        </g>
        {['windows', 'doors'].flatMap((kind) =>
          layout[kind].map((item) => {
            const rect = openingRect(item, layout);
            const active = selection?.kind === kind && selection.id === item.id;
            return (
              <g
                key={item.id}
                {...handlers(kind, item)}
                className={`ps-edit-feature ps-edit-feature--${kind}${active ? ' is-selected' : ''}`}
              >
                <rect
                  x={rect.x - 0.18}
                  y={rect.y - 0.18}
                  width={rect.width + 0.36}
                  height={rect.height + 0.36}
                  fill="transparent"
                />
                <rect
                  {...rect}
                  fill={active ? '#ffdc87' : kind === 'doors' ? '#d5bb7f' : '#8dc8d6'}
                  stroke={active ? '#fff5c9' : 'none'}
                  strokeWidth=".12"
                />
              </g>
            );
          }),
        )}
        {layout.pillars.map((item) => {
          const active = selection?.kind === 'pillars' && selection.id === item.id;
          return (
            <g
              key={item.id}
              {...handlers('pillars', item)}
              className={`ps-edit-feature ps-edit-feature--pillar${active ? ' is-selected' : ''}`}
            >
              <rect
                x={item.x - layout.pillarClearance}
                y={item.z - layout.pillarClearance}
                width={item.width + layout.pillarClearance * 2}
                height={item.depth + layout.pillarClearance * 2}
                fill="#b8a36e30"
                stroke="#c9bd89"
                strokeDasharray=".1 .08"
                strokeWidth=".03"
              />
              <rect
                x={item.x - 0.2}
                y={item.z - 0.2}
                width={item.width + 0.4}
                height={item.depth + 0.4}
                fill="transparent"
              />
              <rect
                x={item.x}
                y={item.z}
                width={item.width}
                height={item.depth}
                fill={active ? '#ffdc87' : '#d8c8a0'}
                stroke={active ? '#fff7d8' : '#ecddb5'}
                strokeWidth={active ? '.13' : '.04'}
              />
              <text
                x={item.x + item.width / 2}
                y={item.z - 0.3}
                textAnchor="middle"
                fill={active ? '#ffdf95' : '#eff3e9'}
                fontSize=".42"
                fontWeight="600"
                paintOrder="stroke"
                stroke="#123442"
                strokeWidth=".12"
              >
                {item.id}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="ps-edit-canvas-help">
        Drag a feature to move it. Arrow keys move 5 cm; Shift + arrows move 25 cm. Use the fields
        for exact measurements.
      </p>
    </div>
  );
}
