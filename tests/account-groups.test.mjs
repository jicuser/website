import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACCOUNT_GROUPS,
  accountGroup,
  accountGroupCounts,
  accountInGroup,
  withAccountRoles,
} from '../src/features/access/accountGroups.js';

const accounts = [
  { id: 'owner', is_owner: true, member_kind: 'member', permissions: [], staff_kinds: [] },
  {
    id: 'office',
    is_owner: false,
    member_kind: 'member',
    permissions: ['users'],
    staff_kinds: ['office'],
  },
  { id: 'teacher', member_kind: 'member', permissions: [], staff_kinds: ['teacher'] },
  { id: 'student', member_kind: 'student', permissions: [], staff_kinds: [] },
  { id: 'parent', member_kind: 'parent_guardian', permissions: [], staff_kinds: [] },
  { id: 'helper', member_kind: 'volunteer', permissions: [], staff_kinds: [] },
  {
    id: 'committee',
    member_kind: 'member',
    permissions: [],
    staff_kinds: ['trustee', 'volunteer'],
  },
  { id: 'member', member_kind: 'member', permissions: [], staff_kinds: [], is_active: false },
];

test('account groups include the requested work areas and only accept known group IDs', () => {
  assert.deepEqual(
    ACCOUNT_GROUPS.map(({ id }) => id),
    ['all', 'staff', 'volunteers', 'madrasah', 'committee', 'members'],
  );
  for (const value of [undefined, null, '__proto__', '<script>', 'finance'])
    assert.equal(accountGroup(value).id, 'all');
  assert.equal(accountGroup('madrasah').label, 'Madrasah');
  assert.equal(accountInGroup(accounts[0], '__proto__'), false);
  assert.equal(accountInGroup(null, 'all'), false);
});

test('counts use existing records, permit overlapping groups and include disabled accounts', () => {
  assert.deepEqual(accountGroupCounts(accounts), {
    all: 8,
    staff: 4,
    volunteers: 2,
    madrasah: 3,
    committee: 1,
    members: 5,
  });
  assert.deepEqual(accountGroupCounts(), {
    all: 0,
    staff: 0,
    volunteers: 0,
    madrasah: 0,
    committee: 0,
    members: 0,
  });
  for (const role of ['trustee', 'secretary', 'treasurer'])
    assert.equal(accountInGroup({ staff_kinds: [role] }, 'committee'), true);
  assert.equal(accountInGroup({ staff_kinds: ['volunteer'], permissions: [] }, 'staff'), false);
  assert.equal(accountInGroup({ staff_kinds: ['volunteer'], permissions: ['tv'] }, 'staff'), true);
});

test('directory grouping does not turn role labels into permission grants', () => {
  const teacher = Object.freeze({
    id: 'teacher',
    staff_kinds: Object.freeze(['teacher']),
    permissions: Object.freeze([]),
    member_kind: 'student',
    is_owner: false,
  });
  assert.equal(accountInGroup(teacher, 'staff'), true);
  assert.equal(accountInGroup(teacher, 'madrasah'), true);
  accountGroupCounts([teacher]);
  assert.deepEqual(teacher.permissions, []);
  assert.equal(teacher.is_owner, false);
});

test('private roster keeps its authoritative details while matching role metadata by account ID', () => {
  const roster = [
    {
      id: 'teacher',
      display_name: 'Saved name',
      member_kind: 'student',
      email: 'private@example.test',
      roster_version: 7,
      is_active: true,
      is_owner: false,
    },
    { id: 'missing', member_kind: 'member' },
  ];
  const original = structuredClone(roster);
  const joined = withAccountRoles(roster, [
    {
      id: 'teacher',
      display_name: 'Stale name',
      email: 'wrong@example.test',
      member_kind: 'member',
      roster_version: 1,
      is_active: false,
      is_owner: true,
      permissions: ['prayer_times'],
      staff_kinds: ['teacher'],
    },
    { id: 'unrelated', permissions: ['users'], staff_kinds: ['trustee'] },
  ]);
  assert.deepEqual(joined[0], {
    ...roster[0],
    permissions: ['prayer_times'],
    staff_kinds: ['teacher'],
  });
  assert.deepEqual(joined[1], { ...roster[1], permissions: [], staff_kinds: [] });
  assert.equal(joined.length, 2);
  assert.deepEqual(roster, original);
  assert.deepEqual(
    joined.filter((account) => accountInGroup(account, 'madrasah')).map(({ id }) => id),
    ['teacher'],
  );
});
