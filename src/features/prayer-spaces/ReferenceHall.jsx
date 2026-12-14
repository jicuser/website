import React, { useState } from 'react';
import { REFERENCE_HALL, referenceHallOutline, referenceHallPath, referenceHallWireframe } from './referenceHall';
import './reference-hall.css';

export default function ReferenceHall() {
  const [mode, setMode] = useState('plan');
  const [angle, setAngle] = useState(-26);
  const wireframe = referenceHallWireframe(angle);
  const points = (vertices) => vertices.map((point) => point.join(',')).join(' ');
  return (
    <figure className="ps-reference-hall" aria-label="Architectural hall reference">
      <div className="ps-reference-heading">
        <div><strong>Architectural hall outline</strong><small>{REFERENCE_HALL.source}</small></div>
        <div className="ps-reference-switch" aria-label="Architectural view">
          <button type="button" aria-pressed={mode === 'plan'} onClick={() => setMode('plan')}>2D</button>
          <button type="button" aria-pressed={mode === 'wireframe'} onClick={() => setMode('wireframe')}>3D</button>
        </div>
      </div>
      {mode === 'plan' ? (
        <svg viewBox="-95 -150 885 1125" role="img" aria-label="Traced prayer hall outline with curved Qibla, stepped left wall and long angled right wall">
          <path d={referenceHallPath(referenceHallOutline())} fill="#d4e8de" stroke="#286356" strokeWidth="6" strokeLinejoin="round" />
          <text x="307" y="-101" textAnchor="middle" fontSize="32" fill="#254e46">Qibla</text>
          <path d="M307 -87 V-70" stroke="#254e46" strokeWidth="3" />
          <text x="348" y="570" fontSize="31" textAnchor="middle" fill="#254e46">Main prayer hall</text>
          <path d="M555 199 L695 418" stroke="#9d793b" strokeWidth="9" strokeLinecap="round" />
          <path d="M0 175 H49" stroke="#9d793b" strokeWidth="9" strokeLinecap="round" />
        </svg>
      ) : (
        <>
          <svg viewBox="0 0 640 480" role="img" aria-label="Three dimensional wireframe of the same traced hall outline">
            <polygon points={points(wireframe.floor)} fill="#d4e8de" stroke="#286356" strokeWidth="2" />
            {wireframe.walls.map((wall, i) => (
              <polygon key={i} points={points(wall)} fill="#d4e8de" fillOpacity=".25" stroke="#286356" strokeWidth="1" />
            ))}
            <polygon points={points(wireframe.ceiling)} fill="none" stroke="#286356" strokeWidth="2" />
          </svg>
          <label className="ps-reference-rotation">Rotate hall
            <input type="range" min="-180" max="180" step="5" value={angle}
              onChange={(event) => setAngle(Number(event.target.value))} />
          </label>
        </>
      )}
      <figcaption>Outline traced from the original drawing. Physical dimensions, ceiling height and pillar positions still need verification. This view does not change numbered sponsorship spaces.</figcaption>
    </figure>
  );
}
