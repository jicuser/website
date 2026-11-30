import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Field } from '@/features/operations/shared';
import { createPrayerLayout, validatePrayerLayoutOptions } from './layout';
import HallViewer from './HallViewer';

const DIMENSIONS = [
  ['width', 'Hall width', 10, 28],
  ['depth', 'Hall depth', 8, 24],
  ['height', 'Ceiling height', 2.4, 4.5],
  ['spaceWidth', 'Space width', 0.65, 1],
  ['spaceDepth', 'Space depth', 1.1, 1.6],
  ['rowPitch', 'Distance between row starts', 1.1, 1.8],
];
const CLEARANCES = [
  ['leftClearance', 'Left side', 0, 3.5],
  ['rightClearance', 'Right side', 0, 3.5],
  ['frontClearance', 'Front', 0, 4],
  ['rearClearance', 'Rear', 0, 4],
  ['pillarClearance', 'Around each pillar', 0, 1],
];
const WALLS = [
  ['left', 'Left / window side'],
  ['right', 'Right / entrance side'],
  ['front', 'Front / qibla wall'],
  ['rear', 'Rear wall'],
];

function Measurement({ label, value, min = 0, max, onChange, error, step = 'any' }) {
  return (
    <Field label={`${label} (m)`}>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        max={max}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
      />
      {error && <small className="ps-editor-field-error">{error}</small>}
    </Field>
  );
}

export default function PrayerSpaceLayoutEditor({ value, onChange }) {
  const [view, setView] = useState('plan');
  const [selectedId, setSelectedId] = useState('');
  const layout = useMemo(() => createPrayerLayout(value), [value]);
  const validation = useMemo(() => validatePrayerLayoutOptions(value), [value]);
  const errors = validation.errors;
  const change = (key, next) => onChange({ ...value, [key]: next, measured: false });
  const updateItem = (kind, index, key, next) =>
    change(
      kind,
      value[kind].map((item, itemIndex) => (itemIndex === index ? { ...item, [key]: next } : item)),
    );
  const removeItem = (kind, index) =>
    change(
      kind,
      value[kind].filter((_, itemIndex) => itemIndex !== index),
    );
  const newId = (kind, prefix) => {
    const ids = new Set(value[kind].map((item) => item.id));
    let index = 1;
    while (ids.has(`${prefix}${index}`)) index += 1;
    return `${prefix}${index}`;
  };
  const addPillar = () =>
    change('pillars', [
      ...value.pillars,
      {
        id: newId('pillars', 'P'),
        x: 1.5,
        z: layout.depth / 2,
        width: 0.44,
        depth: 0.44,
      },
    ]);
  const addWindow = () =>
    change('windows', [
      ...value.windows,
      {
        id: newId('windows', 'W'),
        wall: 'left',
        offset: 1,
        width: 1.5,
        sill: 1.1,
        height: 1.1,
      },
    ]);
  const addDoor = () =>
    change('doors', [
      ...value.doors,
      {
        id: newId('doors', 'D'),
        label: 'Entrance',
        wall: 'right',
        offset: 1,
        width: 1.6,
        height: Math.min(2.3, layout.height),
        leaves: 2,
        swing: 'inward',
        approachDepth: 1.5,
        approachPadding: 0.3,
      },
    ]);
  const wallLength = (wall) => (['left', 'right'].includes(wall) ? layout.depth : layout.width);
  const errorFor = (kind, index, key) => errors[`${kind}.${index}.${key}`];
  return (
    <div className="ps-layout-editor">
      <p className="ops-help">
        Enter measurements in metres. Face the qibla wall: left to right is the hall width, and
        front to rear is the depth. Changes update the plan below before you save.
      </p>
      <div className="ps-editor-grid ps-editor-grid--three">
        {DIMENSIONS.map(([key, label, min, max]) => (
          <Measurement
            key={key}
            label={label}
            value={value[key]}
            min={min}
            max={max}
            error={errors[key]}
            onChange={(next) => change(key, next)}
          />
        ))}
      </div>
      <div className="ps-editor-preview">
        <div className="ps-editor-preview-heading">
          <div>
            <strong>Layout preview</strong>
            <p>
              {layout.slots.length} spaces · {layout.pillars.length} pillars
            </p>
          </div>
          <div className="ps-editor-view-switch" aria-label="Editor preview view">
            <button type="button" aria-pressed={view === 'plan'} onClick={() => setView('plan')}>
              Floor plan
            </button>
            <button type="button" aria-pressed={view === '3d'} onClick={() => setView('3d')}>
              3D hall
            </button>
          </div>
        </div>
        <HallViewer
          layout={layout}
          selectedId={selectedId}
          onSelect={setSelectedId}
          view={view}
          showDimensions
        />
      </div>
      {!validation.valid && (
        <div className="ops-notice ops-error" role="status">
          <strong>Check these measurements before saving</strong>
          <ul>
            {Object.values(errors)
              .slice(0, 6)
              .map((error, index) => (
                <li key={index}>{error}</li>
              ))}
          </ul>
          {Object.keys(errors).length > 6 && (
            <p>There are also errors beside the remaining fields.</p>
          )}
        </div>
      )}
      <details className="ps-editor-disclosure" open>
        <summary>Clear access and spacing</summary>
        <p className="ops-help">
          Keep the actual access routes clear. A centre aisle is optional; leave its width at 0 if
          there is no aisle through the prayer rows.
        </p>
        <div className="ps-editor-grid ps-editor-grid--three">
          {CLEARANCES.map(([key, label, min, max]) => (
            <Measurement
              key={key}
              label={label}
              value={value[key]}
              min={min}
              max={max}
              error={errors[key]}
              onChange={(next) => change(key, next)}
            />
          ))}
          <Measurement
            label="Centre aisle width · 0 means off"
            value={value.aisleWidth}
            max={3}
            error={errors.aisleWidth}
            onChange={(next) => change('aisleWidth', next)}
          />
          {Number(value.aisleWidth) > 0 && (
            <Measurement
              label="Centre of aisle from left wall"
              value={value.aislePosition}
              max={layout.width}
              error={errors.aislePosition}
              onChange={(next) => change('aislePosition', next)}
            />
          )}
        </div>
      </details>
      <details className="ps-editor-disclosure">
        <summary>Front wall & glazed lobby</summary>
        <p className="ops-help">
          Match the short angled corner at the front right. Measure how far the diagonal cuts along
          the front and right walls. Set both to zero for a square corner.
        </p>
        <div className="ps-editor-grid ps-editor-grid--three">
          <Measurement
            label="Corner cut along front wall"
            value={value.frontRightChamferWidth}
            max={3}
            error={errors.frontRightChamferWidth}
            onChange={(next) => change('frontRightChamferWidth', next)}
          />
          <Measurement
            label="Corner cut along right wall"
            value={value.frontRightChamferDepth}
            max={3}
            error={errors.frontRightChamferDepth}
            onChange={(next) => change('frontRightChamferDepth', next)}
          />
          <Measurement
            label="Glazed lobby depth · 0 hides it"
            value={value.conservatoryDepth}
            max={6}
            error={errors.conservatoryDepth}
            onChange={(next) => change('conservatoryDepth', next)}
          />
        </div>
        <p className="ops-help">
          The glazed lobby is shown beyond the front double doors. It is separate from the numbered
          prayer spaces.
        </p>
      </details>
      <details className="ps-editor-disclosure">
        <summary>Pillars · {value.pillars.length}</summary>
        <p className="ops-help">
          Measure to the nearest left and front edges of each pillar, including its finished
          cladding.
        </p>
        <div className="ps-editor-object-list">
          {value.pillars.map((pillar, index) => (
            <section className="ps-editor-object" key={pillar.id}>
              <header>
                <strong>Pillar {pillar.id}</strong>
                <button
                  type="button"
                  className="ps-editor-remove"
                  onClick={() => removeItem('pillars', index)}
                  aria-label={`Remove pillar ${pillar.id}`}
                >
                  <Trash2 size={16} /> Remove
                </button>
              </header>
              <div className="ps-editor-grid">
                {[
                  ['x', 'From left wall', layout.width],
                  ['z', 'From front wall', layout.depth],
                  ['width', 'Width', 2],
                  ['depth', 'Depth', 2],
                ].map(([key, label, max]) => (
                  <Measurement
                    key={key}
                    label={label}
                    value={pillar[key]}
                    max={max}
                    min={['width', 'depth'].includes(key) ? 0.1 : 0}
                    error={errorFor('pillars', index, key)}
                    onChange={(next) => updateItem('pillars', index, key, next)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
        <button
          type="button"
          className="ops-secondary"
          onClick={addPillar}
          disabled={value.pillars.length >= 32}
        >
          <Plus size={16} /> Add pillar
        </button>
      </details>
      <details className="ps-editor-disclosure">
        <summary>Windows · {value.windows.length}</summary>
        <p className="ops-help">
          For side walls, measure along the wall from the front. For the front or rear wall, measure
          from the left.
        </p>
        <div className="ps-editor-object-list">
          {value.windows.map((window, index) => (
            <section className="ps-editor-object" key={window.id}>
              <header>
                <strong>Window {window.id}</strong>
                <button
                  type="button"
                  className="ps-editor-remove"
                  onClick={() => removeItem('windows', index)}
                  aria-label={`Remove window ${window.id}`}
                >
                  <Trash2 size={16} /> Remove
                </button>
              </header>
              <div className="ps-editor-grid">
                <Field label="Wall">
                  <select
                    value={window.wall}
                    onChange={(event) => updateItem('windows', index, 'wall', event.target.value)}
                  >
                    {WALLS.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
                {[
                  ['offset', 'Start along wall', wallLength(window.wall)],
                  ['width', 'Width', wallLength(window.wall)],
                  ['sill', 'Sill above floor', layout.height],
                  ['height', 'Height', layout.height],
                ].map(([key, label, max]) => (
                  <Measurement
                    key={key}
                    label={label}
                    value={window[key]}
                    max={max}
                    min={key === 'width' ? 0.25 : key === 'height' ? 0.2 : 0}
                    error={errorFor('windows', index, key)}
                    onChange={(next) => updateItem('windows', index, key, next)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
        <button
          type="button"
          className="ops-secondary"
          onClick={addWindow}
          disabled={value.windows.length >= 24}
        >
          <Plus size={16} /> Add window
        </button>
      </details>
      <details className="ps-editor-disclosure">
        <summary>Doors and entrances · {value.doors.length}</summary>
        <p className="ops-help">
          Set each opening and the clear approach in front of it. Door approaches are excluded from
          the selectable prayer spaces.
        </p>
        <div className="ps-editor-object-list">
          {value.doors.map((door, index) => (
            <section className="ps-editor-object" key={door.id}>
              <header>
                <strong>{door.label || `Door ${door.id}`}</strong>
                <button
                  type="button"
                  className="ps-editor-remove"
                  onClick={() => removeItem('doors', index)}
                  aria-label={`Remove door ${door.id}`}
                >
                  <Trash2 size={16} /> Remove
                </button>
              </header>
              <div className="ps-editor-grid">
                <Field label="Name">
                  <input
                    value={door.label}
                    maxLength={80}
                    onChange={(event) => updateItem('doors', index, 'label', event.target.value)}
                  />
                </Field>
                <Field label="Wall">
                  <select
                    value={door.wall}
                    onChange={(event) => updateItem('doors', index, 'wall', event.target.value)}
                  >
                    {WALLS.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
                {[
                  ['offset', 'Start along wall', wallLength(door.wall)],
                  ['width', 'Opening width', Math.min(6, wallLength(door.wall))],
                  ['height', 'Height', layout.height],
                  ['approachDepth', 'Clear approach depth', 4],
                  ['approachPadding', 'Clear space each side', 1.5],
                ].map(([key, label, max]) => (
                  <Measurement
                    key={key}
                    label={label}
                    value={door[key]}
                    max={max}
                    min={
                      key === 'height' ? 1.8 : ['width', 'approachDepth'].includes(key) ? 0.6 : 0
                    }
                    error={errorFor('doors', index, key)}
                    onChange={(next) => updateItem('doors', index, key, next)}
                  />
                ))}
                <Field label="Door leaves">
                  <select
                    value={door.leaves}
                    onChange={(event) =>
                      updateItem('doors', index, 'leaves', Number(event.target.value))
                    }
                  >
                    <option value="1">Single door</option>
                    <option value="2">Double door</option>
                  </select>
                </Field>
                <Field label="Opens towards">
                  <select
                    value={door.swing || 'inward'}
                    onChange={(event) => updateItem('doors', index, 'swing', event.target.value)}
                  >
                    <option value="inward">Into the prayer hall</option>
                    <option value="outward">
                      {door.wall === 'front' ? 'Into the glazed lobby' : 'Out of the prayer hall'}
                    </option>
                  </select>
                </Field>
              </div>
            </section>
          ))}
        </div>
        <button
          type="button"
          className="ops-secondary"
          onClick={addDoor}
          disabled={value.doors.length >= 16}
        >
          <Plus size={16} /> Add entrance
        </button>
      </details>
      <label className="ops-check ps-editor-confirm">
        <input
          type="checkbox"
          checked={value.measured === true}
          disabled={!validation.valid}
          onChange={(event) => onChange({ ...value, measured: event.target.checked })}
        />
        <span>
          <strong>Layout checked against a measured plan</strong>
          <small>
            Confirm only after the dimensions, pillars, openings and clear routes have been checked.
            Any later layout edit clears this confirmation.
          </small>
        </span>
      </label>
    </div>
  );
}
