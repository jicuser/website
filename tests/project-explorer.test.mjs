import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STAGES,
  parseStages,
  publishedWalkthrough,
  selectProjectArea,
  validateStages,
} from '../src/features/projects/model.js';

test('area selection resolves current and legacy links without exposing hidden areas', () => {
  const stages = DEFAULT_STAGES.map((stage, index) => ({ ...stage, visible: index !== 3 }));
  assert.equal(selectProjectArea(stages, { area: 'wudu-area' }).id, 'wudu-area');
  assert.equal(
    selectProjectArea(stages, { pathname: '/projects/community-hall/' }).id,
    'community-hall',
  );
  assert.equal(selectProjectArea(stages, { hash: '#stage-wudu-area' }).id, 'wudu-area');
  assert.equal(selectProjectArea(stages, { area: 'madrassah-floor' }).id, 'main-prayer-hall');
  assert.equal(selectProjectArea(stages, { area: 'missing' }).id, 'main-prayer-hall');
  assert.equal(selectProjectArea([]), undefined);
});

test('walkthrough publishing is independent of construction completion and explicit for new scans', () => {
  const scan = 'https://poly.cam/capture/jic-fixture';
  const stage = { ...DEFAULT_STAGES[1], polycam: scan, status: 'in_progress' };
  assert.equal(publishedWalkthrough(validateStages([stage])[0]), '');
  const published = validateStages([{ ...stage, show_walkthrough: true }])[0];
  assert.equal(published.status, 'in_progress');
  assert.equal(publishedWalkthrough(published), `${scan}/embed`);
  assert.equal(publishedWalkthrough({ ...published, visible: false }), '');
  assert.equal(publishedWalkthrough({ ...published, show_walkthrough: false }), '');
  assert.throws(
    () => validateStages([{ ...stage, polycam: '', show_walkthrough: true }]),
    /valid 3D capture/,
  );
});

test('legacy completed scans remain visible while unpublished scans stay unpublished', () => {
  const { show_walkthrough, ...legacy } = DEFAULT_STAGES[0];
  const scan = 'https://poly.cam/capture/old-capture/embed';
  assert.equal(show_walkthrough, false);
  const existing = parseStages(
    JSON.stringify([{ ...legacy, status: 'completed', polycam: scan }]),
  )[0];
  assert.equal(existing.show_walkthrough, true);
  assert.equal(publishedWalkthrough(existing), scan);
  const pending = parseStages(JSON.stringify([{ ...legacy, status: 'planned', polycam: scan }]))[0];
  assert.equal(pending.show_walkthrough, false);
  assert.equal(publishedWalkthrough(pending), '');
});
