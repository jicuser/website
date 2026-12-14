import test from 'node:test';
import assert from 'node:assert/strict';
import {
  accountRequestDate,
  accountRequestFeatures,
  accountRequestLinkState,
  accountRequestRole,
  accountRequestSetup,
  matchesAccountRequest,
  privateAccountSetupResult,
} from '../src/features/access/accountRequests.js';
import { loadAdminOverview } from '../src/features/admin/overview.js';
import { findAdminTasks } from '../src/features/admin/taskNavigation.js';
import { ADMIN_SECTIONS } from '../src/content/adminNavigation.js';
import { availableQuickActions } from '../src/lib/adminQuickActions.js';

test('request roles and features use clear known labels without turning them into permissions', () => {
  assert.equal(accountRequestRole('member'), 'Member');
  assert.equal(accountRequestRole('parent_guardian'), 'Parent or guardian');
  assert.equal(accountRequestRole('__proto__'), 'Account access');
  assert.deepEqual(
    accountRequestFeatures(['teacher_tools', 'finance', 'teacher_tools', 'admin', '__proto__']),
    ['Teacher tools', 'Invoices and finance'],
  );
  assert.deepEqual(accountRequestFeatures(null), []);
});

test('pending requests search names, email and role without searching private free text', () => {
  const request = {
    display_name: 'Āmina Yusuf',
    email: 'amina@example.test',
    requested_role: 'parent_guardian',
    requested_features: ['learning'],
    message: 'Private circumstances',
  };
  assert.equal(matchesAccountRequest(request, ' AMINA parent '), true);
  assert.equal(matchesAccountRequest(request, 'example.test learning'), true);
  assert.equal(matchesAccountRequest(request, 'Private circumstances'), false);
  assert.equal(matchesAccountRequest(request, 'teacher'), false);
  assert.equal(matchesAccountRequest(null, 'teacher'), false);
});

test('request dates use the UK date and leave unavailable timestamps explicit', () => {
  assert.equal(accountRequestDate('2026-07-01T23:30:00Z'), '2 Jul 2026');
  assert.equal(accountRequestDate('2026-11-30T09:00:00Z'), '30 Nov 2026');
  for (const value of ['', null, undefined, 'not-a-date'])
    assert.equal(accountRequestDate(value), 'Date unavailable');
});

test('approved requests keep recorded access locked and only offer retry after the lease', () => {
  const now = Date.parse('2026-11-30T09:00:00Z');
  const request = {
    status: 'approving',
    processing_until: '2026-11-30T09:02:00Z',
    requested_permissions: ['prayer_times'],
    approved_staff_kinds: ['office'],
  };
  assert.equal(accountRequestSetup({ status: 'pending' }, now), null);
  assert.deepEqual(accountRequestSetup(request, now), {
    canResume: false,
    processingUntil: now + 120_000,
    access: { permissions: ['prayer_times'], staff_kinds: ['office'] },
  });
  assert.equal(accountRequestSetup(request, now + 120_000).canResume, true);
  assert.equal(accountRequestSetup({ ...request, processing_until: null }, now).canResume, true);
  for (const processing_until of [undefined, '', 'invalid']) {
    assert.equal(accountRequestSetup({ ...request, processing_until }, now).canResume, false);
  }
  assert.deepEqual(
    accountRequestSetup({ status: 'approving', processing_until: null }, now).access,
    {
      permissions: [],
      staff_kinds: [],
    },
  );
});

test('setup-link recovery is offered only for server-approved eligible accounts after the lease', () => {
  const now = Date.parse('2026-11-30T09:00:00Z');
  assert.equal(accountRequestLinkState({ status: 'approved' }, now), null);
  assert.equal(
    accountRequestLinkState({ can_issue_setup_link: false, processing_until: null }, now),
    null,
  );
  assert.deepEqual(
    accountRequestLinkState({ can_issue_setup_link: true, processing_until: null }, now),
    {
      canGenerate: true,
      processingUntil: null,
    },
  );
  assert.equal(
    accountRequestLinkState(
      { can_issue_setup_link: true, processing_until: '2026-11-30T09:02:00Z' },
      now,
    ).canGenerate,
    false,
  );
  assert.equal(
    accountRequestLinkState(
      { can_issue_setup_link: true, processing_until: '2026-11-30T09:00:00Z' },
      now,
    ).canGenerate,
    true,
  );
  assert.equal(
    accountRequestLinkState({ can_issue_setup_link: true, processing_until: 'invalid' }, now)
      .canGenerate,
    false,
  );
});

test('private setup results never expose a credential for an existing account or a different person', () => {
  const request = { display_name: 'Amina Yusuf', email: 'amina@example.test' };
  const result = {
    ok: true,
    created: true,
    delivery: 'manual_link',
    setup_link: 'https://jicmasjid.org/admin/setup#invite_token=private-test-token',
    recipient: { name: 'Amina Yusuf', email: 'AMINA@example.test' },
  };
  assert.deepEqual(privateAccountSetupResult(result, request), {
    url: result.setup_link,
    recipient: { name: 'Amina Yusuf', email: 'amina@example.test' },
  });
  assert.equal(privateAccountSetupResult({ ...result, created: false }, request), null);
  assert.equal(
    privateAccountSetupResult(
      { ...result, already_activated: true, setup_link: undefined },
      request,
    ),
    null,
  );
  assert.equal(privateAccountSetupResult({ ...result, delivery: 'email' }, request), null);
  assert.equal(
    privateAccountSetupResult({ ...result, needs_setup: true, setup_link: undefined }, request),
    null,
  );
  for (const invalid of [
    { ...result, recipient: { name: 'Someone else', email: 'someone@example.test' } },
    { ...result, setup_link: 'javascript:private-test-token' },
    { ...result, setup_link: 'http://auth.example.test/private-test-token' },
    { ...result, setup_link: 'https://private-test-token@auth.example.test/' },
    {
      ...result,
      setup_link: 'https://auth.example.test/auth/v1/verify?token=private-test-token&type=invite',
    },
    { ...result, setup_link: 'https://jicmasjid.org/portal#invite_token=private-test-token' },
    {
      ...result,
      setup_link: 'https://outside.invalid/admin/setup#invite_token=private-test-token',
    },
    {
      ...result,
      setup_link: 'https://jicmasjid.org/admin/setup?mode=change#invite_token=private-test-token',
    },
    {
      ...result,
      setup_link: 'https://jicmasjid.org/admin/setup#invite_token=private-test-token&type=invite',
    },
    {
      ...result,
      setup_link:
        'https://jicmasjid.org/admin/setup#invite_token=private-test-token&invite_token=another-private-test-token',
    },
    { ...result, setup_link: 'https://jicmasjid.org/admin/setup#invite_token=short' },
    { ...result, setup_link: '' },
  ]) {
    assert.throws(
      () => privateAccountSetupResult(invalid, request),
      (error) => {
        assert.equal(
          error.message,
          'The setup link could not be displayed. Open Needs setup to try again.',
        );
        assert.equal(error.message.includes('private-test-token'), false);
        return true;
      },
    );
  }
});

test('only an authorised account manager reads the pending count through the protected action', async () => {
  const calls = [];
  const signal = new AbortController().signal;
  const client = {
    functions: {
      invoke: async (name, options) => {
        calls.push({ name, ...options });
        return { data: { ok: true, requests: [{}], count: 38, has_more: true } };
      },
    },
  };
  assert.deepEqual(await loadAdminOverview(client, { can: () => false, signal }), {});
  assert.deepEqual(calls, []);
  const result = await loadAdminOverview(client, {
    can: (permission) => permission === 'users',
    signal,
  });
  assert.deepEqual(result, { accounts: { value: 38, error: false } });
  assert.deepEqual(calls, [
    { name: 'manage-user', body: { action: 'list_access_requests', offset: 0, limit: 1 }, signal },
  ]);
});

test('an unavailable account queue is never presented as an empty one', async () => {
  for (const response of [
    { error: { message: 'Denied' } },
    { data: { ok: false, count: 0 } },
    { data: { ok: true, requests: [], count: null } },
    { data: { ok: true, count: -1 } },
  ]) {
    const client = { functions: { invoke: async () => response } };
    assert.deepEqual(
      await loadAdminOverview(client, { can: (permission) => permission === 'users' }),
      { accounts: { value: null, error: true } },
    );
  }
  const client = { functions: { invoke: async () => ({ data: { ok: true, count: 0 } }) } };
  assert.deepEqual(
    await loadAdminOverview(client, { can: (permission) => permission === 'users' }),
    { accounts: { value: 0, error: false } },
  );
});

test('pending sign-up searches reach Accounts only when the manager is allowed', () => {
  for (const query of [
    'pending accounts',
    'approve signup requests',
    'review account requests',
    'invite staff',
  ]) {
    assert.deepEqual(
      findAdminTasks(ADMIN_SECTIONS, () => true, query).map((item) => item.id),
      ['users'],
      query,
    );
    assert.deepEqual(
      findAdminTasks(ADMIN_SECTIONS, (permission) => permission === 'tv', query),
      [],
      query,
    );
  }
});

test('account shortcuts lead to the request queue before new accounts are created', () => {
  const actions = availableQuickActions((permission) => permission === 'users');
  assert.deepEqual(actions, [
    {
      id: 'people',
      permission: 'users',
      title: 'Pending account requests',
      detail: 'Review sign-ups before creating accounts.',
      href: '/admin?section=users&view=requests',
    },
  ]);
  assert.deepEqual(
    availableQuickActions(() => false),
    [],
  );
});
