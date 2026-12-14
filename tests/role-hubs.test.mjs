import test from 'node:test';
import assert from 'node:assert/strict';
import { previewAccountHubs, roleHubs } from '../src/features/portal/roleHubs.js';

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
  assert.deepEqual(ids(hubs), ['member', 'staff', 'volunteer', 'committee', 'madrasah', 'teacher']);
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
  assert.equal(roleHubs(teacher, { learningEnabled: true })[2].tools.length, 1);
  const parent = account({ student_links: [{ student_id: 'linked-fixture' }] });
  assert.equal(
    roleHubs(parent, { learningEnabled: true })[1].tools[0].href,
    '/portal?tab=learning',
  );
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

test('Staff teaching follows verified class permission rather than personal learning visibility', () => {
  const teacher = account({
    staff_kinds: ['teacher'],
    can_teach: true,
    features: { learning: false },
  });
  const teaching = (auth, learningEnabled) =>
    roleHubs(auth, { learningEnabled })
      .find(({ id }) => id === 'staff')
      ?.tools.some(({ title }) => title === 'My classes & teaching') ?? false;
  assert.equal(teaching(teacher, true), true);
  assert.equal(teaching(teacher, false), false);
  assert.equal(teaching(account({ staff_kinds: ['teacher'] }), true), false);
  assert.equal(
    teaching(account({ can_teach: true, features: { 'hubs.staff': false } }), true),
    false,
  );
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

test('independent learning links and overlapping verified roles expose separate hubs', () => {
  const input = account({ can_teach: true, student_links: [
    { student_id: 'own', kind: 'student' },
    { student_id: 'child', kind: 'guardian' },
  ] });
  const hubs = roleHubs(input, { learningEnabled: true });
  for (const key of ['member', 'teacher', 'student', 'parent'])
    assert.ok(ids(hubs).includes(key));
  assert.equal(hubs.find(({ id }) => id === 'parent').tools[0].href, '/portal?tab=family');
  assert.ok(!ids(roleHubs(input)).includes('teacher'));
  assert.ok(!ids(roleHubs(account({ staff_kinds: ['teacher'] }), { learningEnabled: true })).includes('teacher'));
  assert.ok(!ids(roleHubs(account({ student_links: [{ kind: 'student' }], features: { 'hubs.madrasah': false } }), { learningEnabled: true })).includes('student'));
});

test('website, prayer time and TV tools are separated by existing permissions', () => {
  const hubs = roleHubs(account({ permissions: ['tv'] }));
  assert.deepEqual(hubs.find(({ id }) => id === 'staff').tools.map(({ href }) => href), ['/admin?section=tv']);
  assert.ok(!ids(hubs).includes('website'));
  const prayer = roleHubs(account({ permissions: ['prayer_times'] }));
  assert.deepEqual(prayer.find(({ id }) => id === 'staff').tools.map(({ href }) => href), ['/admin?section=prayer']);
  assert.ok(!ids(prayer).includes('website'));
  const website = roleHubs(account({ permissions: ['content', 'prayer_times', 'tv'] })).find(({ id }) => id === 'website');
  assert.ok(website.tools.length > 0);
  assert.ok(website.tools.every(({ href }) => !/section=(prayer|tv)$/.test(href)));
  assert.ok(!ids(roleHubs(account({ staff_kinds: ['office'] }))).includes('website'));
  assert.ok(!ids(roleHubs(account({ permissions: ['tv'], features: { 'hubs.staff': false } }))).includes('website'));
});

test('owner account preview returns navigation labels only and honours unsaved visibility', () => {
  const actor = { id: 'owner', is_active: true, is_owner: true };
  const target = { id: 'member', is_active: true, permissions: ['tv'], staff_kinds: [] };
  const preview = previewAccountHubs(actor, target, { features: {} });
  assert.ok(preview.some(({ id, tools }) => id === 'staff' && tools.includes('TV displays')));
  assert.ok(!preview.some(({ id }) => id === 'website'));
  assert.ok(!JSON.stringify(preview).includes('/admin'));
  assert.deepEqual(previewAccountHubs(actor, target, { features: { hubs: false } }).map(({ id }) => id), ['member']);
  assert.deepEqual(previewAccountHubs({ id: 'delegate', is_active: true, permissions: ['users','tv'] }, target, { features: {} }), []);
});

test('only verified department scope exposes management and class QR shortcuts', () => {
  const teacher = account({staff_kinds:['teacher'],can_teach:true});
  const ops = {departments:['madrassah'],teacher_qr:true,student_qr:false};
  const hubs=roleHubs(teacher,{learningEnabled:true,learningOperations:ops});
  assert.equal(hubs.find(h=>h.id==='department-management').title,'Madrasah Management');
  assert.ok(hubs.find(h=>h.id==='teacher').tools.some(t=>t.href==='/portal?tab=class-checkin'));
  assert.ok(!roleHubs(teacher,{learningEnabled:true}).some(h=>h.id==='department-management'));
  assert.ok(!roleHubs(account({can_teach:true,features:{'hubs.learning_management':false}}),{learningEnabled:true,learningOperations:ops}).some(h=>h.id==='department-management'));
});
