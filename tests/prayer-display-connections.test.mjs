import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_SECTIONS, canUseAdminSection } from '../src/content/adminNavigation.js';
import { adminTaskParams, findAdminTasks } from '../src/features/admin/taskNavigation.js';
import { prayerDisplayTaskGroups } from '../src/features/admin/prayerDisplayTasks.js';
import { prayerSpaceTvSelection } from '../src/features/displays/prayerSpaceTvModel.js';
import {
  DEFAULT_TV_SETTINGS,
  publicSettings,
  validateSettings,
  tvAutomaticScene,
} from '../supabase/functions/_shared/tv.js';

test('fundraising can open space sponsorships without acquiring content editing or TV access', () => {
  const can = (permission) => permission === 'fundraising';
  assert.equal(
    canUseAdminSection(
      ADMIN_SECTIONS.find((section) => section.id === 'prayer_space'),
      can,
    ),
    true,
  );
  assert.deepEqual(
    prayerDisplayTaskGroups(can).flatMap((group) => group.tasks.map((task) => task.id)),
    ['sponsors'],
  );
  assert.deepEqual(
    findAdminTasks(ADMIN_SECTIONS, can, 'assign prayer spaces').map(({ id, tab }) => ({ id, tab })),
    [{ id: 'prayer_space', tab: 'sponsors' }],
  );
  assert.deepEqual(findAdminTasks(ADMIN_SECTIONS, can, 'change TV layout'), []);
});

test('staff task search links directly to existing timetable tasks', () => {
  const can = (permission) => permission === 'prayer_times';
  for (const [query, view] of [
    ['download timetable', 'design'],
    ['timetable colours', 'design'],
    ['Jummah', 'jummah'],
    ['Zawal', 'additional'],
    ['import CSV', 'csv'],
    ['Ramadan timetable', 'month'],
  ]) {
    const [task] = findAdminTasks(ADMIN_SECTIONS, can, query);
    assert.deepEqual(adminTaskParams(task.id, task), { section: 'prayer', view });
  }
  assert.deepEqual(
    adminTaskParams('prayer', { view: 'unknown', tab: 'sponsors', url: 'https://example.com' }),
    { section: 'prayer' },
  );
});

test('TV appeal selection shows only configured current spaces and treats missing data as unknown', () => {
  const slots = [{ id: 'A-001' }, { id: 'A-002' }];
  const byId = {
    'A-001': {
      targetPence: 100000,
      raisedPence: 35000,
      assignment: { displayName: 'Private name', anonymous: true },
      sponsors: [
        { displayName: 'Named family', anonymous: false },
        { displayName: 'Private donor' },
      ],
    },
    'Z-999': { targetPence: 100000, raisedPence: 100000 },
  };
  const selection = prayerSpaceTvSelection(slots, byId, true, new Date(0));
  assert.equal(selection.progress.percent, 35);
  assert.equal(selection.assignment, 'Anonymous');
  assert.deepEqual(selection.sponsors, ['Named family', 'Anonymous']);
  assert.equal(selection.configuredCount, 1);
  assert.equal(selection.fundedCount, 0);
  const unknown = prayerSpaceTvSelection(slots, byId, false, new Date(12000));
  assert.equal(unknown.slot.id, 'A-002');
  assert.equal(unknown.progress, null);
  assert.equal(unknown.assignment, '');
  assert.deepEqual(unknown.sponsors, []);
});

test('TV appeal survives public serialization, rotates as a fifth scene and cannot replace prayer presets', () => {
  for (const orientation of ['landscape', 'portrait']) {
    const input = structuredClone(DEFAULT_TV_SETTINGS);
    input.display_orientation = orientation;
    input.everyday_display.fixed_scene = 'prayer-space';
    const saved = publicSettings(validateSettings(input));
    const board = tvAutomaticScene(saved, new Date(0));
    assert.equal(board.kind, 'prayer-space');
    assert.ok(board.scene.layers.some((layer) => layer.type === 'prayer-space'));
    assert.deepEqual(
      saved.display_layouts[orientation].before,
      input.display_layouts[orientation].before,
    );
    input.everyday_display.mode = 'rotation';
    input.everyday_display.rotation = [
      'classic',
      'iftar',
      'suhoor',
      'daily-giving',
      'prayer-space',
    ].map((kind) => ({ kind, duration_seconds: 10 }));
    assert.equal(tvAutomaticScene(validateSettings(input), new Date(40000)).kind, 'prayer-space');
    input.display_layouts[orientation].before.layers[0].type = 'prayer-space';
    assert.throws(() => validateSettings(input));
  }
});

test('a fixed timetable remains visible beside rotating prayer-space funding', () => {
  const input = structuredClone(DEFAULT_TV_SETTINGS);
  input.display_layouts.landscape.standby.layers = [
    { id: 'fixed-times', type: 'times', layout: 'vertical', x: 0, y: 0, width: 30, height: 90 },
  ];
  input.everyday_display.fixed_scene = 'prayer-space';
  input.everyday_display.persistent_layer_ids.landscape = ['fixed-times'];
  const board = tvAutomaticScene(validateSettings(input), new Date(0));
  const appeal = board.scene.layers.find((layer) => layer.type === 'prayer-space');
  assert.ok(appeal.x >= 30);
  assert.deepEqual(
    board.scene.layers.find((layer) => layer.id === 'fixed-times'),
    input.display_layouts.landscape.standby.layers[0],
  );
});
