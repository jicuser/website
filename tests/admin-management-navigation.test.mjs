import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_SECTIONS, canUseAdminSection } from '../src/content/adminNavigation.js';
import { adminTaskParams, findAdminTasks, getAdminWorkspaceTools } from '../src/features/admin/taskNavigation.js';
import { availableManagementShortcuts } from '../src/lib/adminQuickActions.js';
import { hasPermission } from '../supabase/functions/_shared/access.js';

test('Fajr attendance staff can open their club workspace without gaining content tools', () => {
  const section = ADMIN_SECTIONS.find(({ id }) => id === 'fajr_club');
  const canFor =
    (permissions, is_active = true) =>
    (permission) =>
      hasPermission({ is_active, is_owner: false, permissions }, permission);
  assert.equal(canUseAdminSection(section, canFor(['forms_madrassah'])), true);
  assert.equal(canUseAdminSection(section, canFor(['content'])), true);
  assert.equal(canUseAdminSection(section, canFor(['forms_madrassah'], false)), false);
  assert.equal(canUseAdminSection(section, canFor(['finance'])), false);
  assert.equal(
    canUseAdminSection(
      ADMIN_SECTIONS.find(({ id }) => id === 'content'),
      canFor(['forms_madrassah']),
    ),
    false,
  );
  assert.ok(
    findAdminTasks(ADMIN_SECTIONS, canFor(['forms_madrassah']), 'attendance').some(
      ({ id }) => id === 'fajr_club',
    ),
  );
});

test('legacy direct management links retain valid account and Ramadan destinations', () => {
  const shortcuts = availableManagementShortcuts(() => true);
  assert.deepEqual(
    shortcuts.map(({ section }) => section),
    ['users', 'ramadan'],
  );
  assert.deepEqual(
    shortcuts[0].links.map(({ title }) => title),
    ['Pending requests', 'Staff', 'Volunteers', 'Madrasah', 'Committee', 'Members'],
  );
  for (const item of shortcuts) {
    assert.ok(ADMIN_SECTIONS.some(({ id }) => id === item.section));
    for (const link of item.links)
      assert.deepEqual(adminTaskParams(item.section, link.options), {
        section: item.section,
        ...link.options,
      });
  }
});

test('direct management shortcuts retain the existing owner and delegated permissions', () => {
  for (const [profile, expected] of [
    [{ is_owner: true, permissions: [] }, ['users', 'ramadan']],
    [{ permissions: ['users'] }, ['users']],
    [{ permissions: ['finance'] }, ['ramadan']],
    [{ permissions: ['fundraising'] }, ['ramadan']],
    [{ permissions: ['tv'] }, []],
    [{ permissions: [], has_assigned_forms: true }, []],
    [{ is_owner: true, is_active: false }, []],
  ]) {
    const can = (permission) => hasPermission({ is_active: true, ...profile }, permission);
    assert.deepEqual(
      availableManagementShortcuts(can).map(({ section }) => section),
      expected,
    );
  }
  assert.deepEqual(availableManagementShortcuts(null), []);
});

test('account directory searches preserve group destinations and distinguish public profiles', () => {
  for (const [query, group] of [
    ['staff accounts', 'staff'],
    ['volunteer accounts', 'volunteers'],
    ['madrasah', 'madrasah'],
    ['Madrassah accounts', 'madrasah'],
    ['student accounts', 'madrasah'],
    ['committee accounts', 'committee'],
    ['manage committee accounts', 'committee'],
    ['member directory', 'members'],
  ]) {
    const tasks = findAdminTasks(ADMIN_SECTIONS, () => true, query);
    assert.equal(tasks.length, 1, query);
    assert.deepEqual(
      adminTaskParams(tasks[0].id, tasks[0]),
      {
        section: 'users',
        view: 'accounts',
        group,
      },
      query,
    );
    assert.deepEqual(
      findAdminTasks(ADMIN_SECTIONS, (permission) => permission === 'team', query),
      [],
    );
  }
  for (const query of ['edit committee profile', 'edit staff profile', 'manage founder biography'])
    assert.deepEqual(
      findAdminTasks(ADMIN_SECTIONS, () => true, query).map(({ id }) => id),
      ['team'],
    );
});

test('Ramadan bookings live beside other bookings and keep the programme reachable', () => {
  const section = ADMIN_SECTIONS.find(({ id }) => id === 'ramadan');
  assert.equal(section.name, 'Ramadan bookings');
  assert.equal(section.group, 'Bookings & requests');
  for (const permission of ['finance', 'fundraising'])
    assert.equal(
      canUseAdminSection(section, (key) =>
        hasPermission({ is_active: true, permissions: [permission] }, key),
      ),
      true,
    );
  for (const [query, view] of [
    ['Ramadan bookings', 'bookings'],
    ['Iftar', 'bookings'],
    ['Ramadan programme', 'programme'],
  ]) {
    const [task] = findAdminTasks(ADMIN_SECTIONS, () => true, query);
    assert.deepEqual(adminTaskParams(task.id, task), { section: 'ramadan', view });
  }
});

test('unknown account views and groups cannot become editor destinations', () => {
  assert.deepEqual(
    adminTaskParams('users', { view: 'delete', group: 'owner', url: 'https://example.invalid' }),
    { section: 'users' },
  );
  assert.deepEqual(adminTaskParams('ramadan', { view: 'bookings', group: 'staff' }), {
    section: 'ramadan',
    view: 'bookings',
  });
  assert.deepEqual(adminTaskParams('users', { view: 'access', group: 'volunteers' }), {
    section: 'users',
    view: 'access',
    group: 'volunteers',
  });
});

test('prayer time editors, TV displays and website livestream stay in distinct workspaces', () => {
  const sections = Object.fromEntries(ADMIN_SECTIONS.map(s=>[s.id,s]));
  assert.equal(sections.prayer.group, 'Prayer times');
  assert.equal(sections.tv.group, 'TV displays');
  assert.equal(sections.livestream.group, 'Website & content');
  assert.equal(sections.prayer_displays, undefined);
  for (const [permission, section] of [['prayer_times','prayer'],['tv','tv'],['livestream','livestream']]) {
    assert.deepEqual(findAdminTasks(ADMIN_SECTIONS,key=>key===permission).map(s=>s.id), [section]);
    assert.ok(getAdminWorkspaceTools(ADMIN_SECTIONS,()=>true,section).every(s=>s.group===sections[section].group));
  }
  for (const [query,id] of [['Prayer times','prayer'],['TV displays','tv'],['Website livestream','livestream'],['Ramadan timetable','prayer']])
    assert.deepEqual(findAdminTasks(ADMIN_SECTIONS,()=>true,query).map(s=>s.id), [id]);
});
