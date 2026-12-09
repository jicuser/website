import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canViewAccountFeature,
  canViewAccountSection,
  readAccountExperience,
  accountUpdatePending,
} from '../src/features/access/accountExperience.js';
import { emptyPortalData, portalAreas, portalArea } from '../src/features/portal/model.js';
import { learningAreas } from '../src/features/learning/model.js';
import { hasPermission } from '../supabase/functions/_shared/access.js';

const account = (features = {}) => ({
  user: { id: 'member' },
  profile: { id: 'member', is_active: true, permissions: [], staff_kinds: [] },
  isOwner: false,
  accountAccess: { ready: true, loading: false, error: '', features, version: 0, links: [] },
});

test('pending rollout is recognised only for the explicitly missing account RPC', () => {
  assert.equal(
    accountUpdatePending(
      {
        code: 'PGRST202',
        message:
          'Could not find the function public.get_my_account_access without parameters in the schema cache',
      },
      'get_my_account_access',
    ),
    true,
  );
  for (const error of [
    null,
    { code: 'PGRST202', message: 'Could not find public.unrelated_rpc' },
    { code: '42501', message: 'permission denied for public.get_my_account_access' },
    { code: '503', message: 'public.get_my_account_access unavailable' },
    { message: 'Network failed' },
  ]) {
    assert.equal(accountUpdatePending(error, 'get_my_account_access'), false);
  }
});

test('account snapshots reject malformed or unexpected access settings instead of opening all sections', () => {
  for (const value of [
    null,
    [],
    {},
    { version: 0, features: null },
    { version: -1, features: {} },
    { version: 0, features: { is_owner: true } },
    { version: 0, features: { learning: 'false' } },
  ]) {
    assert.throws(() => readAccountExperience(value), /could not be loaded/);
  }
  assert.deepEqual(readAccountExperience({ version: 0, features: { learning: false } }), {
    version: 0,
    features: { learning: false },
    links: [],
    student_links: [],
  });
});

test('missing, inactive, loading and failed account sessions never expose a member section', () => {
  const ready = account();
  assert.equal(canViewAccountFeature(ready, 'personal.quran'), true);
  for (const auth of [
    null,
    { ...ready, user: null },
    { ...ready, profile: { is_active: false } },
    { ...ready, accountAccess: { ...ready.accountAccess, ready: false } },
    { ...ready, accountAccess: { ...ready.accountAccess, loading: true } },
    { ...ready, accountAccess: { ...ready.accountAccess, error: 'Unavailable' } },
  ]) {
    assert.equal(canViewAccountFeature(auth, 'personal.quran'), false);
    assert.equal(canViewAccountSection(auth, 'learning'), false);
  }
});

test('disabled personal areas disappear from navigation and forged deep links fall back safely', () => {
  const auth = account({ learning: false, forms: false, finance: false, work: false });
  const data = {
    ...emptyPortalData(),
    learning_students: [{ id: 'child', guardian_id: 'member' }],
  };
  const areas = portalAreas(data, auth);
  assert.deepEqual(areas, [['home', 'Home']]);
  for (const route of [
    'tab=family',
    'tab=forms',
    'tab=fees',
    'tab=learning',
    'form=hidden-task',
    'tab=manage',
  ]) {
    assert.equal(portalArea(new URLSearchParams(route), areas), 'home');
  }
  assert.deepEqual(learningAreas(data, auth), []);
});

test('one remaining learning leaf keeps a personal area usable without granting staff permissions', () => {
  const auth = account({
    'learning.classes': false,
    'learning.attendance': false,
    'learning.records': false,
    'learning.meetings': false,
    'learning.resources': true,
    'finance.invoices': false,
  });
  assert.equal(canViewAccountSection(auth, 'learning'), true);
  assert.equal(canViewAccountFeature(auth, 'learning.attendance'), false);
  assert.deepEqual(learningAreas(emptyPortalData(), auth), [['learning', 'My learning']]);
  assert.equal(hasPermission(auth.profile, 'users'), false);
  assert.equal(hasPermission(auth.profile, 'finance'), false);
  assert.equal(canViewAccountFeature(auth, 'users'), false);
});

test('independent teacher and finance duties survive personal visibility changes', () => {
  const auth = account({ learning: false, finance: false, forms: false, work: false });
  const data = {
    ...emptyPortalData(),
    learning_staff: [{ user_id: 'member', course_id: 'assigned' }],
  };
  assert.deepEqual(learningAreas(data, auth), [['learning', 'Learning & teaching']]);
  assert.ok(portalAreas(data, auth).some(([key]) => key === 'learning'));
  assert.ok(!portalAreas(data, auth).some(([key]) => key === 'family'));
  assert.ok(
    learningAreas(data, { ...auth, can: (permission) => permission === 'finance' }).some(
      ([key]) => key === 'fees',
    ),
  );
  assert.ok(!learningAreas(data, auth).some(([key]) => key === 'manage'));
});
