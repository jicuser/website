import test from 'node:test';
import assert from 'node:assert/strict';
import { findAdminTasks } from '../src/features/admin/taskNavigation.js';
const sections = [
  { id: 'dashboard', permission: 'dashboard', name: 'Home' },
  { id: 'prayer', permission: 'prayer_times', name: 'Prayer times', group: 'Prayer times' },
  { id: 'tv', permission: 'tv', name: 'TV screens', group: 'TV screens' },
  { id: 'forms', permission: 'forms', name: 'Forms', group: 'Forms & requests' },
  { id: 'users', permission: 'users', name: 'People & access', group: 'Staff & records' },
  {
    id: 'prayer_space',
    permission: 'content',
    name: 'Prayer-space appeal',
    group: 'Website content',
  },
];
test('change Asr Jamaat opens the prayer editor', () =>
  assert.deepEqual(
    findAdminTasks(sections, () => true, 'change Asr Jamaat').map((x) => x.id),
    ['prayer'],
  ));
test('change TV layout opens TV screens', () =>
  assert.deepEqual(
    findAdminTasks(sections, () => true, 'change TV layout').map((x) => x.id),
    ['tv'],
  ));
test('create a form opens forms', () =>
  assert.deepEqual(
    findAdminTasks(sections, () => true, 'create a form').map((x) => x.id),
    ['forms'],
  ));
test('add staff member opens people and access', () =>
  assert.deepEqual(
    findAdminTasks(sections, () => true, 'add staff member').map((x) => x.id),
    ['users'],
  ));
test('staff cannot search for tools without permission', () =>
  assert.deepEqual(
    findAdminTasks(sections, (p) => p === 'forms', 'change Asr Jamaat'),
    [],
  ));
test('prayer-space layout and landing tasks open the dedicated appeal editor', () => {
  for (const query of ['change prayer space layout', 'edit the appeal', 'change landing page'])
    assert.deepEqual(
      findAdminTasks(sections, () => true, query).map((item) => item.id),
      ['prayer_space'],
    );
  assert.deepEqual(
    findAdminTasks(sections, (permission) => permission === 'fundraising', 'edit prayer spaces'),
    [],
  );
});
