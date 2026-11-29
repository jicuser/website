import React, { useMemo, useState } from 'react';
import { Layers, RotateCcw, RotateCw } from 'lucide-react';
import { createProjection, rectanglePoints } from './layout';
import './hall-viewer.css';

const points = (vertices, project) =>
  vertices.map((point) => project(point).slice(0, 2).join(',')).join(' ');
const path = (vertices, project, close = false) =>
  vertices
    .map((point, index) => `${index ? 'L' : 'M'}${project(point).slice(0, 2).join(' ')}`)
    .join(' ') + (close ? 'Z' : '');

function slab({ x = 0, z = 0, width, depth, y, thickness, color, edge }, project) {
  return (
    <g>
      <polygon
        points={points(
          [
            [x, y, z + depth],
            [x + width, y, z + depth],
            [x + width, y - thickness, z + depth],
            [x, y - thickness, z + depth],
          ],
          project,
        )}
        fill={edge}
        stroke="#d7c8a5"
        strokeWidth=".7"
      />
      <polygon
        points={points(
          [
            [x + width, y, z],
            [x + width, y, z + depth],
            [x + width, y - thickness, z + depth],
            [x + width, y - thickness, z],
          ],
          project,
        )}
        fill={edge}
        stroke="#d7c8a5"
        strokeWidth=".7"
      />
      <polygon
        points={points(rectanglePoints({ x, z, width, depth }, y), project)}
        fill={color}
        stroke="#dfd1ad"
        strokeWidth="1"
      />
    </g>
  );
}

export default function SpaceDetail({ space, layout }) {
  const [angle, setAngle] = useState(-30);
  const [exploded, setExploded] = useState(true);
  const [services, setServices] = useState(true);
  const width = space?.width || layout.spaceWidth;
  const depth = space?.depth || layout.spaceDepth;
  const ceiling = layout.height;
  const carpetY = exploded ? 0.25 : 0.035;
  const ceilingY = ceiling;
  const servicesY = ceiling + (exploded ? 0.45 : 0.2);
  const lightFrame = (y) =>
    Array.from({ length: 16 }, (_, index) => {
      const angle = (index * Math.PI) / 8;
      const radius = Math.min(width, depth) * (index % 2 ? 0.26 : 0.35);
      return [width / 2 + Math.cos(angle) * radius, y, depth / 2 + Math.sin(angle) * radius];
    });
  const project = useMemo(
    () =>
      createProjection(
        { width, depth, height: ceiling + 0.55 },
        {
          yaw: angle,
          pitch: 27,
          viewportWidth: 330,
          viewportHeight: 440,
          centreX: 184,
          centreY: 220,
        },
      ),
    [width, depth, ceiling, angle],
  );
  const floor = rectanglePoints({ x: 0, z: 0, width, depth }, 0);
  const roof = rectanglePoints({ x: 0, z: 0, width, depth }, ceiling);
  const labels = [
    {
      y: servicesY,
      title: 'Shared building services',
      description: 'Ventilation, power & data',
      color: '#b9cbc6',
      visible: services,
    },
    {
      y: ceilingY,
      title: 'Ceiling & light',
      description: 'Slim geometric LED lighting',
      color: '#f4e2b3',
      visible: true,
    },
    {
      y: carpetY,
      title: 'Prayer carpet',
      description: `${width.toFixed(2)} × ${depth.toFixed(2)} m example`,
      color: '#80b5bc',
      visible: true,
    },
    {
      y: -0.14,
      title: 'Floor & structure',
      description: 'The shared hall beneath your feet',
      color: '#c9c7bc',
      visible: true,
    },
  ];
  // Keep the two lower leader labels apart even when the layers are assembled.
  let previousLabelY = -Infinity;
  const labelPositions = labels.map((label, index) => {
    const anchor = project([width, label.y, depth * 0.55]);
    const baseY =
      index === 2 ? Math.min(anchor[1], 337) : index === 3 ? Math.max(anchor[1], 390) : anchor[1];
    const y = index === 1 ? Math.max(baseY, previousLabelY + 56) : baseY;
    previousLabelY = y;
    return { ...label, anchor, y };
  });
  return (
    <div className="jic-space-detail">
      <div className="jic-space-detail-heading">
        <div>
          <span className="jic-space-eyebrow">FLOOR TO CEILING</span>
          <h3>A whole space for prayer</h3>
        </div>
        <span className="jic-space-detail-id">{space?.id || 'Your space'}</span>
      </div>
      <svg
        viewBox="0 0 680 460"
        className="jic-space-detail-svg"
        role="img"
        aria-label={`An ${exploded ? 'exploded' : 'assembled'} three-dimensional section of ${space?.id || 'one prayer space'}, showing floor structure, carpet, ceiling, lighting and shared building services. Illustrative dimensions ${width} by ${depth} metres.`}
      >
        <ellipse cx="184" cy="421" rx="118" ry="20" fill="#001c29" opacity=".55" />
        <polygon
          points={points(roof, project)}
          fill="#95d1d0"
          fillOpacity=".04"
          stroke="#6e9ea2"
          strokeWidth=".9"
        />
        {floor.map((point, index) => (
          <path
            key={index}
            d={path([point, roof[index]], project)}
            fill="none"
            stroke="#7da6ac"
            strokeDasharray="4 5"
            strokeWidth="1"
          />
        ))}
        {slab({ width, depth, y: 0, thickness: 0.12, color: '#c5c4b8', edge: '#8e948e' }, project)}
        {slab(
          { width, depth, y: carpetY, thickness: 0.025, color: '#1d5360', edge: '#183d48' },
          project,
        )}
        <path
          d={path(
            [
              [0.05, carpetY + 0.004, 0.07],
              [width / 2, carpetY + 0.004, 0.025],
              [width - 0.05, carpetY + 0.004, 0.07],
              [width - 0.05, carpetY + 0.004, depth - 0.07],
              [0.05, carpetY + 0.004, depth - 0.07],
            ],
            project,
            true,
          )}
          fill="none"
          stroke="#c8b678"
          strokeWidth="1.4"
        />
        <path
          d={path(
            [
              [0.12, carpetY + 0.007, 0.26],
              [width / 2, carpetY + 0.007, 0.12],
              [width - 0.12, carpetY + 0.007, 0.26],
            ],
            project,
          )}
          fill="none"
          stroke="#cab77b"
          strokeWidth="1"
        />
        {slab(
          { width, depth, y: ceilingY, thickness: 0.055, color: '#e7e4d5', edge: '#bcbdb2' },
          project,
        )}
        <path
          d={path(lightFrame(ceilingY - 0.06), project, true)}
          fill="none"
          stroke="#95784b"
          strokeWidth="4"
        />
        <path
          d={path(lightFrame(ceilingY - 0.063), project, true)}
          fill="none"
          stroke="#ffe5ad"
          strokeWidth="1.8"
        />
        <polygon
          points={points(lightFrame(ceilingY - 0.17), project)}
          fill="#ffedaf"
          opacity=".08"
        />
        {services && (
          <g>
            {slab(
              {
                x: width * 0.15,
                z: 0,
                width: width * 0.32,
                depth,
                y: servicesY,
                thickness: 0.15,
                color: '#9ab0ad',
                edge: '#617d81',
              },
              project,
            )}
            {[0.68, 0.8].map((x) => (
              <path
                key={x}
                d={path(
                  [
                    [width * x, servicesY + 0.04, 0],
                    [width * x, servicesY + 0.04, depth],
                  ],
                  project,
                )}
                fill="none"
                stroke={x < 0.7 ? '#c19c68' : '#657c84'}
                strokeWidth="4"
              />
            ))}
            {[0.2, 0.8].map((z) => (
              <path
                key={z}
                d={path(
                  [
                    [width * 0.28, servicesY, depth * z],
                    [width * 0.28, ceilingY + 0.02, depth * z],
                  ],
                  project,
                )}
                fill="none"
                stroke="#a4afaa"
                strokeWidth="1.2"
              />
            ))}
          </g>
        )}
        {labelPositions
          .filter((label) => label.visible)
          .map((label) => (
            <g key={label.title} className="jic-space-detail-annotation">
              <path
                d={`M${label.anchor[0]} ${label.anchor[1]} L350 ${label.y} L372 ${label.y}`}
                fill="none"
                stroke={label.color}
                strokeWidth=".8"
                opacity=".8"
              />
              <circle cx={label.anchor[0]} cy={label.anchor[1]} r="2.4" fill={label.color} />
              <text x="385" y={label.y - 4} fill="#f1f4ee" fontSize="16" fontWeight="600">
                {label.title}
              </text>
              <text x="385" y={label.y + 16} fill="#b0c3c5" fontSize="14">
                {label.description}
              </text>
            </g>
          ))}
      </svg>
      <div className="jic-space-detail-mobile-labels">
        {labels
          .filter((label) => label.visible)
          .map((label) => (
            <div key={label.title}>
              <strong>{label.title}</strong>
              <span>{label.description}</span>
            </div>
          ))}
      </div>
      <div className="jic-space-detail-controls">
        <button
          type="button"
          onClick={() => setAngle((value) => value - 30)}
          aria-label="Rotate individual prayer space left"
        >
          <RotateCcw size={16} />
        </button>
        <button
          type="button"
          onClick={() => setAngle((value) => value + 30)}
          aria-label="Rotate individual prayer space right"
        >
          <RotateCw size={16} />
          <span>Rotate space</span>
        </button>
        <button
          type="button"
          aria-pressed={exploded}
          onClick={() => setExploded((value) => !value)}
        >
          <Layers size={16} />
          {exploded ? 'Bring layers together' : 'Separate layers'}
        </button>
        <label>
          <input
            type="checkbox"
            checked={services}
            onChange={(event) => setServices(event.target.checked)}
          />
          Show services
        </label>
      </div>
      <p className="jic-space-detail-note">
        Sponsorship supports the shared masjid and its finishes. The section illustrates the whole
        building space; it does not reserve a personal place to pray.
      </p>
    </div>
  );
}
