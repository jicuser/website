import test from 'node:test';
import assert from 'node:assert/strict';
import {
  accountRequestPayload,
  genericAccountRequestPayload,
  accountIntakePayload,
  accountRequestPage,
} from '../supabase/functions/_shared/account-request.mjs';

const basic = {
  display_name: ' Member Name ',
  email: ' MEMBER@Example.test ',
  requested_role: 'member',
  requested_features: [],
  consent: true,
};

test('public account requests carry needs but never authority or an account identity', () => {
  const body = accountRequestPayload({
    ...basic,
    status: 'approved',
    permissions: ['users'],
    is_owner: true,
    auth_user_id: 'someone-else',
    role: 'admin',
    security: { bypass: true },
  });
  assert.deepEqual(body, {
    display_name: 'Member Name',
    email: 'member@example.test',
    requested_role: 'member',
    requested_features: [],
    message: '',
    consent: true,
    website: '',
  });
  const staff = accountRequestPayload({
    ...basic,
    requested_role: 'teacher',
    requested_features: ['staff', 'learning', 'staff'],
  });
  assert.deepEqual(staff.requested_features, ['staff', 'learning']);
  assert.equal(staff.permissions, undefined);
});

test('the website submits a generic request regardless of role-shaped input', () => {
  const body = genericAccountRequestPayload({
    ...basic,
    requested_role: 'treasurer',
    requested_features: ['finance', 'staff'],
    permissions: ['users'],
    is_owner: true,
  });
  assert.equal(body.requested_role, 'member');
  assert.deepEqual(body.requested_features, []);
  assert.equal(body.permissions, undefined);
  assert.equal(body.is_owner, undefined);
});

test('requests reject invalid types, missing consent, unrecognised roles and permission-shaped features', () => {
  for (const value of [null, [], 'request']) assert.throws(() => accountRequestPayload(value));
  for (const patch of [
    { consent: false },
    { consent: 'true' },
    { display_name: 'A' },
    { display_name: [] },
    { email: 'not-an-email' },
    { email: ['member@example.test'] },
    { requested_role: 'owner' },
    { requested_features: ['users'] },
    { requested_features: {} },
    { message: {} },
    { message: 'x'.repeat(2001) },
  ])
    assert.throws(() => accountRequestPayload({ ...basic, ...patch }));
});

test('request pagination is bounded, deterministic and cannot accept SQL fragments', () => {
  assert.deepEqual(accountRequestPage(), { offset: 0, limit: 50 });
  assert.deepEqual(accountRequestPage({ offset: 25, limit: 25 }), { offset: 25, limit: 25 });
  for (const patch of [
    { offset: -1 },
    { offset: '0;drop table profiles' },
    { offset: 1.5 },
    { offset: 100001 },
    { limit: 0 },
    { limit: 101 },
    { limit: '25' },
  ])
    assert.throws(() => accountRequestPage(patch));
});

test('profile details and multiple associations are advisory and never confer authority', () => {
  const result = accountIntakePayload({
    ...basic, purpose: 'family', age_band: 'teen', gender: 'prefer_not',
    associations: ['student', 'volunteer'], requested_features: ['family_updates', 'learning'],
    requested_role: 'trustee', permissions: ['users'], is_owner: true,
  });
  assert.equal(result.requested_role, 'member');
  assert.deepEqual(result.requested_features, ['family_updates', 'learning']);
  assert.match(result.message, /family connection \(requires verification\)/);
  assert.match(result.message, /13–17/);
  assert.match(result.message, /Student, Volunteer/);
  assert.equal(result.permissions, undefined);
  assert.equal(result.is_owner, undefined);
  assert.throws(() => accountIntakePayload({...basic, associations: ['owner']}));
  assert.throws(() => accountIntakePayload({...basic, gender: 'invalid'}));
  assert.throws(() => accountIntakePayload({...basic, age_band: 'invalid'}));
  assert.throws(() => accountIntakePayload({...basic, requested_features: ['users']}));
});
