import React, { useId, useMemo } from 'react';
import { createProjection, rectanglePoints } from './layout';
import { glassFillLevels } from './funding-visual';

const polygonPoints = (vertices, project) =>
  vertices.map((point) => project(point).slice(0, 2).join(',')).join(' ');

function ring(width, depth, y, inset = 0) {
  return rectanglePoints(
    { x: inset, z: inset, width: width - inset * 2, depth: depth - inset * 2 },
    y,
  );
}

function sideFaces(width, depth, bottom, top, project, inset = 0) {
  const floor = ring(width, depth, bottom, inset);
  const roof = ring(width, depth, top, inset);
  return floor
    .map((corner, index) => {
      const next = (index + 1) % 4;
      const vertices = [corner, floor[next], roof[next], roof[index]];
      return {
        id: index,
        vertices,
        distance: vertices.reduce((total, point) => total + project(point)[2], 0) / 4,
      };
    })
    .sort((a, b) => a.distance - b.distance);
}

function Slab({ width, depth, y, thickness, color, edge, project, x = 0, z = 0 }) {
  const face = (vertices) =>
    polygonPoints(
      vertices.map(([a, b, c]) => [a + x, b, c + z]),
      project,
    );
  return (
    <g>
      {sideFaces(width, depth, y - thickness, y, project).map(({ id, vertices }) => (
        <polygon key={id} points={face(vertices)} fill={edge} stroke="#c7c6b4" strokeWidth="0.7" />
      ))}
      <polygon
        points={face(ring(width, depth, y))}
        fill={color}
        stroke="#ead9ad"
        strokeWidth="0.9"
      />
    </g>
  );
}

/** Confirmed funding and an optional unpaid preview share a full-height volume. */
export default function FundingGlass({
  spaceId = 'Prayer space',
  width = 0.75,
  depth = 1.2,
  height = 2.7,
  progress = null,
  previewProgress = null,
  angle = -30,
  exploded = false,
  services = true,
  showScale = true,
  className = '',
}) {
  const id = `space-glass-${useId().replace(/:/g, '')}`;
  const levels = glassFillLevels({ height, progress });
  const previewLevels = glassFillLevels({ height, progress: previewProgress });
  const hasPreview =
    levels.fraction !== null &&
    previewLevels.fraction !== null &&
    previewLevels.fraction > levels.fraction;
  const maxHeight = height + (services ? 0.46 : 0.2) + (exploded ? 0.28 : 0);
  const project = useMemo(
    () =>
      createProjection(
        { width, depth, height: maxHeight },
        {
          yaw: angle,
          pitch: 25,
          viewportWidth: 360,
          viewportHeight: 440,
          centreX: 170,
          centreY: 218,
        },
      ),
    [width, depth, maxHeight, angle],
  );
  const full = levels.fraction === 1;
  const color = full ? '#84d2b4' : '#e9c779';
  const previewColor = '#99dff2';
  const scaleFraction = hasPreview ? previewLevels.fraction : levels.fraction;
  const glassFaces = sideFaces(width, depth, levels.base, levels.ceiling, project);
  const floor = ring(width, depth, levels.base);
  const roof = ring(width, depth, levels.ceiling);
  const carpetY = exploded ? 0.28 : 0.036;
  const ceilingY = height + (exploded ? 0.16 : 0);
  const serviceY = ceilingY + (exploded ? 0.4 : 0.21);
  const frontEdge = glassFaces[glassFaces.length - 1];
  const surfaceLabel = project([width, levels.surface, depth]);
  const amountLabel =
    levels.fraction === null
      ? 'Funding not set.'
      : `${Math.round(levels.fraction * 10000) / 100}% funded.`;
  const previewLabel = hasPreview
    ? ` ${Math.round(previewLevels.fraction * 10000) / 100}% with your contribution preview. This contribution has not been received.`
    : '';
  const star = (y) =>
    Array.from({ length: 16 }, (_, index) => {
      const a = (index * Math.PI) / 8;
      const radius = Math.min(width, depth) * (index % 2 ? 0.25 : 0.34);
      return [width / 2 + Math.cos(a) * radius, y, depth / 2 + Math.sin(a) * radius];
    });
  return (
    <svg
      viewBox="0 0 360 440"
      className={`jic-funding-glass ${className}`.trim()}
      role="img"
      aria-label={`${spaceId}. Full floor-to-ceiling prayer space, ${width.toFixed(2)} by ${depth.toFixed(2)} metres, ${height.toFixed(2)} metres high. ${amountLabel}${previewLabel}`}
      data-funding-known={levels.fraction !== null}
      data-funding-full={full}
      data-preview-progress={hasPreview ? previewLevels.fraction : undefined}
      data-preview-full={hasPreview ? previewLevels.fraction === 1 : undefined}
    >
      <defs>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e5fcf8" stopOpacity="0.22" />
          <stop offset="0.45" stopColor="#b4e5e4" stopOpacity="0.025" />
          <stop offset="1" stopColor="#d7f6e8" stopOpacity="0.1" />
        </linearGradient>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.56" />
          <stop offset="0.55" stopColor={full ? '#3b9e89' : '#b3904f'} stopOpacity="0.35" />
          <stop offset="1" stopColor={full ? '#1d736c' : '#725c37'} stopOpacity="0.58" />
        </linearGradient>
        <linearGradient id={`${id}-preview`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={previewColor} stopOpacity="0.55" />
          <stop offset="1" stopColor="#458ca6" stopOpacity="0.25" />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor={color} stopOpacity="0.2" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-edge`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#eaf9ef" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="#9fcac8" stopOpacity="0.65" />
          <stop offset="1" stopColor="#d8e5cf" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <ellipse cx="170" cy="402" rx="116" ry="23" fill="#001d28" opacity="0.65" />
      <ellipse
        cx="169"
        cy="227"
        rx="130"
        ry="190"
        fill={`url(#${id}-glow)`}
        opacity={levels.fraction ? 1 : 0.2}
      />
      <Slab
        width={width + 0.03}
        depth={depth + 0.03}
        x={-0.015}
        z={-0.015}
        y={0}
        thickness={0.11}
        color="#c9c7bb"
        edge="#969f98"
        project={project}
      />
      <Slab
        width={width}
        depth={depth}
        y={carpetY}
        thickness={0.025}
        color="#154451"
        edge="#0e303b"
        project={project}
      />
      <polygon
        points={polygonPoints(ring(width, depth, carpetY + 0.003, 0.045), project)}
        fill="none"
        stroke="#d9bd77"
        strokeWidth="1.2"
      />
      <polyline
        points={polygonPoints(
          [
            [0.12, carpetY + 0.006, 0.26],
            [width / 2, carpetY + 0.006, 0.1],
            [width - 0.12, carpetY + 0.006, 0.26],
          ],
          project,
        )}
        fill="none"
        stroke="#d9bd77"
        strokeWidth="1.2"
      />
      <g className="jic-funding-glass-body">
        {glassFaces.map(({ id: faceId, vertices }, index) => (
          <polygon
            key={faceId}
            points={polygonPoints(vertices, project)}
            fill={`url(#${id}-glass)`}
            opacity={index < 2 ? 0.35 : 0.65}
          />
        ))}
        {levels.fraction > 0 && (
          <g
            className="jic-funding-glass-liquid"
            data-fill-bottom={levels.base}
            data-fill-top={levels.surface}
          >
            {sideFaces(width, depth, levels.base, levels.surface, project).map(
              ({ id: faceId, vertices }, index) => (
                <polygon
                  key={faceId}
                  points={polygonPoints(vertices, project)}
                  fill={`url(#${id}-fill)`}
                  opacity={index < 2 ? 0.36 : 0.78}
                />
              ),
            )}
            <polygon
              points={polygonPoints(ring(width, depth, levels.surface), project)}
              fill={color}
              fillOpacity="0.5"
              stroke={color}
              strokeOpacity="0.95"
              strokeWidth="1.2"
            />
            <polygon
              points={polygonPoints(ring(width, depth, levels.surface + 0.009, 0.045), project)}
              fill="none"
              stroke="#fff2c5"
              strokeOpacity="0.36"
              strokeWidth="0.8"
            />
          </g>
        )}
        {hasPreview && (
          <g
            className="jic-funding-glass-preview"
            data-preview-bottom={levels.surface}
            data-preview-top={previewLevels.surface}
          >
            {sideFaces(width, depth, levels.surface, previewLevels.surface, project).map(
              ({ id: faceId, vertices }, index) => (
                <polygon
                  key={faceId}
                  points={polygonPoints(vertices, project)}
                  fill={`url(#${id}-preview)`}
                  opacity={index < 2 ? 0.4 : 0.85}
                />
              ),
            )}
            <polygon
              points={polygonPoints(ring(width, depth, previewLevels.surface), project)}
              fill={previewColor}
              fillOpacity="0.3"
              stroke={previewColor}
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
          </g>
        )}
        {floor.map((point, index) => (
          <line
            key={index}
            x1={project(point)[0]}
            y1={project(point)[1]}
            x2={project(roof[index])[0]}
            y2={project(roof[index])[1]}
            stroke={`url(#${id}-edge)`}
            strokeWidth="1.3"
            opacity={index === frontEdge.id ? 1 : 0.7}
          />
        ))}
        <polygon
          points={polygonPoints(roof, project)}
          fill="none"
          stroke="#dbebda"
          strokeOpacity="0.8"
          strokeWidth="1.1"
        />
        <polygon
          points={polygonPoints(floor, project)}
          fill="none"
          stroke="#d9c486"
          strokeOpacity="0.8"
          strokeWidth="1.3"
        />
        <polyline
          points={polygonPoints(
            [
              [width * 0.09, levels.base + 0.18, depth],
              [width * 0.09, levels.ceiling - 0.19, depth],
            ],
            project,
          )}
          fill="none"
          stroke="#f1fff3"
          strokeWidth="3.6"
          strokeOpacity="0.13"
        />
      </g>
      <Slab
        width={width}
        depth={depth}
        y={ceilingY}
        thickness={0.055}
        color="#e7e4d6"
        edge="#afb5aa"
        project={project}
      />
      <polygon
        points={polygonPoints(star(ceilingY + 0.006), project)}
        fill="none"
        stroke="#927548"
        strokeWidth="4.2"
      />
      <polygon
        points={polygonPoints(star(ceilingY + 0.008), project)}
        fill="none"
        stroke="#ffe6b1"
        strokeWidth="1.8"
      />
      {services && (
        <g className="jic-funding-glass-services">
          <Slab
            x={width * 0.13}
            z={0}
            width={width * 0.3}
            depth={depth}
            y={serviceY}
            thickness={0.12}
            color="#a1b4ad"
            edge="#627b7e"
            project={project}
          />
          {[0.67, 0.8].map((x) => (
            <polyline
              key={x}
              points={polygonPoints(
                [
                  [width * x, serviceY + 0.03, 0],
                  [width * x, serviceY + 0.03, depth],
                ],
                project,
              )}
              fill="none"
              stroke={x < 0.7 ? '#c8a26e' : '#74939a'}
              strokeWidth="3.2"
            />
          ))}
          {[0.18, 0.82].map((z) => (
            <polyline
              key={z}
              points={polygonPoints(
                [
                  [width * 0.27, serviceY, depth * z],
                  [width * 0.27, ceilingY + 0.02, depth * z],
                ],
                project,
              )}
              fill="none"
              stroke="#adbdb6"
              strokeWidth="1"
            />
          ))}
        </g>
      )}
      {showScale && (
        <g className="jic-funding-glass-scale" aria-hidden="true">
          <text x="304" y="98" fill="#a6c4c7" fontSize="10" textAnchor="middle">
            FULL
          </text>
          <line
            x1="304"
            y1="111"
            x2="304"
            y2="363"
            stroke="#688e96"
            strokeOpacity="0.5"
            strokeWidth="1"
          />
          {[0, 0.25, 0.5, 0.75, 1].map((fraction) => (
            <line
              key={fraction}
              x1={fraction % 0.5 === 0 ? 298 : 301}
              y1={363 - fraction * 252}
              x2="310"
              y2={363 - fraction * 252}
              stroke="#8cb0b2"
              strokeOpacity="0.7"
            />
          ))}
          <text x="304" y="381" fill="#a6c4c7" fontSize="10" textAnchor="middle">
            0
          </text>
          {levels.fraction !== null && (
            <g>
              <circle cx="304" cy={363 - levels.fraction * 252} r="4.5" fill={color} />
              {hasPreview && (
                <circle
                  cx="304"
                  cy={363 - previewLevels.fraction * 252}
                  r="5"
                  fill="#123847"
                  stroke={previewColor}
                  strokeWidth="2"
                />
              )}
              <text
                x="290"
                y={368 - scaleFraction * 252}
                fill={hasPreview ? previewColor : color}
                fontSize="12"
                fontWeight="600"
                textAnchor="end"
              >
                {scaleFraction > 0 && scaleFraction < 0.01
                  ? '<1'
                  : Math.floor(Number((scaleFraction * 100).toFixed(8)))}
                %
              </text>
            </g>
          )}
        </g>
      )}
      {levels.fraction > 0 && levels.fraction < 1 && (
        <circle cx={surfaceLabel[0]} cy={surfaceLabel[1]} r="2" fill={color} />
      )}
    </svg>
  );
}
