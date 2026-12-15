import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Field } from '@/features/operations/shared';
import { createPrayerLayout, validatePrayerLayoutOptions } from './layout';
import HallViewer from './HallViewer';
import ReferenceHall from './ReferenceHall';
import LayoutEditCanvas from './LayoutEditCanvas';
import { tenPillarPrayerLayoutProposal } from './layoutEditorModel';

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
  const [selection, setSelection] = useState({ kind: 'pillars', id: value.pillars[0]?.id || '' });
  const [presetReview, setPresetReview] = useState(false);
  const [previousPillars, setPreviousPillars] = useState(null);
  const layout = useMemo(() => createPrayerLayout(value), [value]);
  const validation = useMemo(() => validatePrayerLayoutOptions(value), [value]);
  const errors = validation.errors;
  const selectedIndex = value[selection.kind]?.findIndex((item) => item.id === selection.id) ?? -1;
  const selected = selectedIndex >= 0 ? value[selection.kind][selectedIndex] : null;
  const proposal = useMemo(() => tenPillarPrayerLayoutProposal(value), [value]);
  const change = (key, next) => onChange({ ...value, [key]: next, measured: false });
  const updateItem = (key, next) =>
    change(
      selection.kind,
      value[selection.kind].map((item, index) =>
        index === selectedIndex ? { ...item, [key]: next } : item,
      ),
    );
  const removeItem = () => {
    change(
      selection.kind,
      value[selection.kind].filter((_, index) => index !== selectedIndex),
    );
    setSelection({ kind: selection.kind, id: '' });
  };
  function addFeature(kind) {
    const prefix = { pillars: 'P', windows: 'W', doors: 'D' }[kind];
    const ids = new Set(
      ['pillars', 'windows', 'doors'].flatMap((group) => value[group].map((item) => item.id)),
    );
    let number = 1;
    while (ids.has(`${prefix}${number}`)) number += 1;
    const id = `${prefix}${number}`;
    const item =
      kind === 'pillars'
        ? { id, x: 1.8, z: layout.depth / 2, width: 0.44, depth: 0.44 }
        : kind === 'windows'
          ? { id, wall: 'left', offset: 1, width: 1.5, sill: 1.1, height: 1.1 }
          : {
              id,
              label: 'Entrance',
              wall: 'right',
              offset: Math.max(1, layout.frontRightChamferDepth),
              width: 1.6,
              height: Math.min(2.3, layout.height),
              leaves: 2,
              swing: 'inward',
              approachDepth: 1.5,
              approachPadding: 0.3,
            };
    change(kind, [...value[kind], item]);
    setSelection({ kind, id });
    setView('plan');
  }
  const wallLength = (wall) => (['left', 'right'].includes(wall) ? layout.depth : layout.width);
  const fields = !selected
    ? []
    : selection.kind === 'pillars'
      ? [
          ['x', 'From left wall', 0, layout.width],
          ['z', 'From front wall', 0, layout.depth],
          ['width', 'Width', 0.1, 2],
          ['depth', 'Depth', 0.1, 2],
        ]
      : [
          ['offset', 'Start along wall', 0, wallLength(selected.wall)],
          ['width', 'Width', selection.kind === 'doors' ? 0.6 : 0.25, wallLength(selected.wall)],
          ['height', 'Height', selection.kind === 'doors' ? 1.8 : 0.2, layout.height],
          ...(selection.kind === 'windows'
            ? [['sill', 'Sill above floor', 0, layout.height]]
            : [
                ['approachDepth', 'Clear approach depth', 0.6, 4],
                ['approachPadding', 'Approach at each side', 0, 1.5],
              ]),
        ];
  return (
    <div className="ps-layout-editor">
      <p className="ops-help">
        Match the hall in metres. Select a pillar, door or window to edit it, or drag it in the
        plan. Save the page when the layout is ready.
      </p>
      <details className="ps-reference-review">
        <summary>Compare with the architectural hall outline</summary>
        <ReferenceHall />
        <p className="ops-help">Use this reference to review the angled boundary and Qibla orientation. The editable sponsorship grid below retains its saved coordinates until a measured replacement is approved.</p>
      </details>
      <div className="ps-editor-preview">
        <div className="ps-editor-preview-heading">
          <div>
            <strong>Hall layout</strong>
            <p>
              {layout.slots.length} spaces · {layout.pillars.length} pillars ·{' '}
              {layout.measured ? 'Measured' : 'Proposed'}
            </p>
          </div>
          <div className="ps-editor-view-switch" aria-label="Editor preview view">
            <button type="button" aria-pressed={view === 'plan'} onClick={() => setView('plan')}>
              Edit floor plan
            </button>
            <button type="button" aria-pressed={view === '3d'} onClick={() => setView('3d')}>
              3D hall
            </button>
          </div>
        </div>
        <div className="ps-layout-workspace">
          {view === 'plan' ? (
            <LayoutEditCanvas
              value={value}
              layout={layout}
              selection={selection}
              onSelect={setSelection}
              onChange={onChange}
            />
          ) : (
            <HallViewer
              layout={layout}
              selectedId={selectedId}
              onSelect={setSelectedId}
              view="3d"
              showDimensions
            />
          )}
          <div className="ps-layout-inspector">
            <Field label="Selected layout feature">
              <select
                value={selected ? `${selection.kind}:${selection.id}` : ''}
                onChange={(event) => {
                  const [kind, id] = event.target.value.split(':');
                  setSelection({ kind, id });
                }}
              >
                <option value="">Choose a feature</option>
                {['pillars', 'windows', 'doors'].map((kind) => (
                  <optgroup
                    key={kind}
                    label={{ pillars: 'Pillars', windows: 'Windows', doors: 'Doors' }[kind]}
                  >
                    {value[kind].map((item) => (
                      <option key={item.id} value={`${kind}:${item.id}`}>
                        {item.id}
                        {item.label ? ` · ${item.label}` : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>
            {selected ? (
              <>
                <div className="ps-layout-inspector-title">
                  <strong>
                    {{ pillars: 'Pillar', windows: 'Window', doors: 'Door' }[selection.kind]}{' '}
                    {selected.id}
                  </strong>
                  <button
                    type="button"
                    className="ps-editor-remove"
                    onClick={removeItem}
                    aria-label={`Remove ${selection.kind === 'pillars' ? 'pillar' : selection.kind === 'windows' ? 'window' : 'door'} ${selected.id}`}
                  >
                    <Trash2 size={16} /> Remove
                  </button>
                </div>
                {selection.kind !== 'pillars' && (
                  <Field label="Wall">
                    <select
                      value={selected.wall}
                      onChange={(event) => updateItem('wall', event.target.value)}
                    >
                      {WALLS.map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                {selection.kind === 'doors' && (
                  <Field label="Entrance name">
                    <input
                      value={selected.label}
                      maxLength={80}
                      onChange={(event) => updateItem('label', event.target.value)}
                    />
                  </Field>
                )}
                <div className="ps-editor-grid ps-inspector-measurements">
                  {fields.map(([key, label, min, max]) => (
                    <Measurement
                      key={key}
                      label={label}
                      value={selected[key]}
                      min={min}
                      max={max}
                      error={errors[`${selection.kind}.${selectedIndex}.${key}`]}
                      onChange={(next) => updateItem(key, next)}
                    />
                  ))}
                  {selection.kind === 'doors' && (
                    <>
                      <Field label="Door leaves">
                        <select
                          value={selected.leaves}
                          onChange={(event) => updateItem('leaves', Number(event.target.value))}
                        >
                          <option value="1">Single door</option>
                          <option value="2">Double doors</option>
                        </select>
                      </Field>
                      <Field label="Opens towards">
                        <select
                          value={selected.swing || 'inward'}
                          onChange={(event) => updateItem('swing', event.target.value)}
                        >
                          <option value="inward">Into the hall</option>
                          <option value="outward">
                            {selected.wall === 'front'
                              ? 'Into the conservatory'
                              : 'Out of the hall'}
                          </option>
                        </select>
                      </Field>
                    </>
                  )}
                </div>
              </>
            ) : (
              <p className="ops-help">
                Select a feature on the plan or choose it above. Exact dimensions appear here.
              </p>
            )}
            <div className="ps-layout-add-tools" aria-label="Add a hall feature">
              {['pillars', 'windows', 'doors'].map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className="ops-secondary"
                  onClick={() => addFeature(kind)}
                  disabled={value[kind].length >= { pillars: 32, windows: 24, doors: 16 }[kind]}
                >
                  <Plus size={16} />
                  {{ pillars: 'Pillar', windows: 'Window', doors: 'Door' }[kind]}
                </button>
              ))}
            </div>
          </div>
        </div>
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
            <p>Choose the other affected features to review their fields.</p>
          )}
        </div>
      )}
      <details className="ps-editor-disclosure">
        <summary>Room size and prayer-space dimensions</summary>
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
      </details>
      <details className="ps-editor-disclosure">
        <summary>Front wall and conservatory</summary>
        <p className="ops-help">
          Set the angled front-right edge by measuring the cut along each wall. Keep both at zero
          for a square corner. The scan will help confirm the exact shape.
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
            label="Conservatory depth · 0 hides it"
            value={value.conservatoryDepth}
            max={6}
            error={errors.conservatoryDepth}
            onChange={(next) => change('conservatoryDepth', next)}
          />
        </div>
        <p className="ops-help">
          The conservatory sits beyond the front double doors and is separate from the numbered
          prayer spaces.
        </p>
      </details>
      <details className="ps-editor-disclosure">
        <summary>Clear access and row spacing</summary>
        <p className="ops-help">
          Keep the actual access routes clear. Leave the centre aisle at 0 if there is no aisle
          through the rows.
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
              label="Aisle centre from left wall"
              value={value.aislePosition}
              max={layout.width}
              error={errors.aislePosition}
              onChange={(next) => change('aislePosition', next)}
            />
          )}
        </div>
      </details>
      <details className="ps-editor-disclosure">
        <summary>Start a ten-pillar proposal</summary>
        <p className="ops-help">
          Use ten pillars as an editable starting point. Their positions still need to be checked
          against the hall or scan. Your saved layout stays in place until you save the page.
        </p>
        {!presetReview ? (
          <button type="button" className="ops-secondary" onClick={() => setPresetReview(true)}>
            Review ten-pillar proposal
          </button>
        ) : (
          <div className="ps-editor-inset">
            <p>
              This replaces the {value.pillars.length} pillars in this draft with ten proposed
              positions. The plan would show {createPrayerLayout(proposal).slots.length} prayer
              spaces.
            </p>
            <p className="ops-help">
              Donation records keep their existing space IDs. Review the space catalogue after
              saving any geometry changes.
            </p>
            <div className="ops-actions">
              <button
                type="button"
                className="ops-button"
                onClick={() => {
                  setPreviousPillars(value.pillars);
                  onChange(proposal);
                  setSelection({ kind: 'pillars', id: proposal.pillars[0].id });
                  setView('plan');
                  setPresetReview(false);
                }}
              >
                Use ten pillars in this draft
              </button>
              <button
                type="button"
                className="ops-secondary"
                onClick={() => setPresetReview(false)}
              >
                Keep current pillars
              </button>
            </div>
          </div>
        )}
        {previousPillars && (
          <button
            type="button"
            className="ops-secondary"
            onClick={() => {
              change('pillars', previousPillars);
              setPreviousPillars(null);
              setSelection({ kind: 'pillars', id: previousPillars[0]?.id || '' });
            }}
          >
            Undo proposed pillars
          </button>
        )}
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
            Confirm after checking dimensions, pillars, openings and clear routes. Later layout
            edits clear this confirmation.
          </small>
        </span>
      </label>
    </div>
  );
}
