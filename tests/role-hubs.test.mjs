import test from 'node:test';
import assert from 'node:assert/strict';
import { roleHubs } from '../src/features/portal/roleHubs.js';

const account = ({
  staff_kinds = [],
  permissions = [],
  features = {},
  can_teach = false,
  student_links = [],
  active = true,
  ready = true,
} = {}) => ({
  user: { id: 'fixture' },
  profile: { is_active: active, staff_kinds, permissions },
  accountAccess: { ready, features, can_teach, student_links },
  isAdmin: permissions.length > 0,
  can: (key) => permissions.includes(key),
});
const ids = (hubs) => hubs.map(({ id }) => id);

test('the member home stays standard; inactive, anonymous and pending accounts lack hubs', () => {
  assert.deepEqual(ids(roleHubs(account())), ['member']);
  assert.deepEqual(roleHubs({}), []);
  assert.deepEqual(roleHubs(account({ active: false })), []);
  assert.deepEqual(roleHubs(account({ ready: false })), []);
});

test('overlapping labels narrow and organise existing skills without granting admin destinations', () => {
  const input = account({ staff_kinds: ['volunteer', 'treasurer', 'teacher'], can_teach: true });
  const hubs = roleHubs(input, { learningEnabled: true, workspaceEnabled: true });
  assert.deepEqual(ids(hubs), ['member', 'staff', 'volunteer', 'committee', 'madrasah']);
  assert.match(hubs.find(({ id }) => id === 'committee').description, /Treasurer/);
  assert.equal(
    hubs.some(({ tools }) => tools.some(({ href }) => href.startsWith('/admin'))),
    false,
  );
  assert.equal(hubs.find(({ id }) => id === 'staff').tools[0].title, 'My classes & teaching');
});

test('existing finance permission and hub visibility are independent', () => {
  const options = { staff_kinds: ['treasurer', 'volunteer'], permissions: ['finance'] };
  const committee = roleHubs(account(options)).find(({ id }) => id === 'committee');
  assert.deepEqual(
    committee.tools.map(({ href }) => href),
    ['/admin?section=finance'],
  );
  assert.deepEqual(ids(roleHubs(account({ ...options, features: { 'hubs.committee': false } }))), [
    'member',
    'staff',
    'volunteer',
    'website_admin',
  ]);
  assert.deepEqual(ids(roleHubs(account({ ...options, features: { hubs: false } }))), ['member']);
  assert.deepEqual(ids(roleHubs(account({ features: { 'hubs.committee': true } }))), ['member']);
});

test('a role label is not access to a class; the verified link, release switch and section matter', () => {
  const teacher = account({ staff_kinds: ['teacher'] });
  assert.deepEqual(ids(roleHubs(teacher, { learningEnabled: true })), [
    'member',
    'staff',
    'madrasah',
  ]);
  const teacherTools = roleHubs(teacher, { learningEnabled: true })[2].tools;
  assert.equal(teacherTools.some(({href}) => href === '/portal?tab=learning'), false);
  assert.equal(teacherTools.some(({href}) => href === '/portal?tab=family'), false);
  assert.equal(teacherTools.some(({href}) => href === '/account/request?mode=access'), true);
  const parent = account({ student_links: [{ student_id: 'linked-fixture' }] });
  assert.equal(
    roleHubs(parent, { learningEnabled: true })[1].tools[0].href,
    '/portal?tab=learning',
  );
  assert.equal(roleHubs(parent, { learningEnabled: true })[1].tools.some(
    ({href}) => href === '/portal?tab=family'), true);
  assert.deepEqual(ids(roleHubs(parent)), ['member']);
  assert.deepEqual(
    ids(
      roleHubs(
        account({
          student_links: [{ student_id: 'linked-fixture' }],
          features: { learning: false },
        }),
        { learningEnabled: true },
      ),
    ),
    ['member'],
  );
});
