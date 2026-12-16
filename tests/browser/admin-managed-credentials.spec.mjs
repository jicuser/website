import { test, expect } from '@playwright/test';

const id = (value) => `72000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
const person = (value, name, extra = {}) => ({
  id: id(value),
  display_name: name,
  is_owner: false,
  is_active: true,
  permissions: [],
  staff_kinds: [],
  member_kind: 'member',
  roster_version: 1,
  ...extra,
});
const owner = person(1, 'Centre owner', { is_owner: true });
const member = person(2, 'Amina Yusuf');
const manager = person(3, 'Account manager', { permissions: ['users'] });
const senior = person(4, 'Finance manager', { permissions: ['users', 'finance'] });
const pending = {
  id: id(10),
  display_name: 'Bilal Ahmed',
  email: 'bilal@example.invalid',
  status: 'pending',
  created_at: '2026-12-15T08:00:00Z',
  requested_permissions: [],
  approved_staff_kinds: [],
  requested_role: 'member',
  requested_features: [],
  account_exists: false,
};
const testPassword = 'Synthetic-passphrase-2030';

function sessionFor(actor) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return {
    access_token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: actor.id, exp })}.test`,
    refresh_token: 'credentials-fixture',
    expires_at: exp,
    expires_in: 3600,
    token_type: 'bearer',
    user: { id: actor.id, email: 'manager@example.invalid', role: 'authenticated' },
  };
}

async function fixture(page, { actor = owner, requests = [pending], enabled = true } = {}) {
  const people = structuredClone([owner, member, manager, senior]);
  const identities = new Map(
    people.map((account) => [
      account.id,
      {
        account_id: account.id,
        username: `person.${account.id.slice(-1)}`,
        bio: '',
        affiliations: [],
        version: 1,
      },
    ]),
  );
  const state = {
    writes: [],
    errors: [],
    requests: structuredClone(requests),
    people,
    identities,
    failPending: 0,
    rejectNext: false,
    denyDelete: false,
  };
  page.on('pageerror', (error) => state.errors.push(error.message));
  await page.addInitScript((session) => {
    sessionStorage.setItem('jic-salawat-shown', '1');
    sessionStorage.setItem('sb-127-auth-token', JSON.stringify(session));
  }, sessionFor(actor));
  await page.route('**/*', (route) =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );
  await page.route('**/preview-api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const rpc = path.split('/rpc/')[1];
    const body = request.method() === 'POST' ? request.postDataJSON() || {} : {};
    let data = [];
    if (path.includes('/auth/v1/token')) data = sessionFor(actor);
    else if (path.endsWith('/auth/v1/user')) data = sessionFor(actor).user;
    else if (rpc === 'get_my_profile') data = actor;
    else if (rpc === 'get_my_account_access')
      data = {
        features: {},
        version: 0,
        links: [],
        identity_supported: true,
        admin_credentials_supported: enabled,
      };
    else if (rpc === 'get_account_access')
      data = {
        features: {},
        version: 0,
        links: [],
        student_links: [],
        can_manage_learning_links: actor.is_owner,
      };
    else if (rpc === 'get_account_identity') data = identities.get(body.p_account || actor.id);
    else if (rpc === 'list_account_identities')
      data = body.p_accounts.map((accountId) => identities.get(accountId));
    else if (rpc === 'owner_account_roster')
      data = people.map((account) => ({ ...account, email: 'person@example.invalid' }));
    else if (path.endsWith('/profiles')) data = people;
    else if (path.endsWith('/functions/v1/manage-user')) {
      if (body.action === 'list_access_requests') {
        const queue = state.requests.filter(
          (item) =>
            !item.archived_at &&
            (body.scope === 'needs_setup'
              ? item.status === 'approved'
              : ['pending', 'held', 'approving'].includes(item.status)),
        );
        data = {
          ok: true,
          requests: queue,
          count: queue.length,
          offset: 0,
          limit: 25,
          has_more: false,
        };
      } else {
        state.writes.push({ endpoint: 'manage-user', ...body });
        state.requests = state.requests.filter((item) => item.id !== body.request_id);
        data = {
          ok: true,
          created: false,
          account_id: member.id,
          recipient: { email: pending.email },
        };
      }
    } else if (path.endsWith('/functions/v1/admin-account-credentials')) {
      state.writes.push({ endpoint: 'admin-account-credentials', ...body });
      if (state.rejectNext) {
        state.rejectNext = false;
        return route.fulfill({
          status: 409,
          json: {
            error: 'That username is already in use.',
            operation_status: 'failed',
            retryable: false,
          },
        });
      }
      if (state.failPending-- > 0)
        return route.fulfill({
          status: 503,
          json: {
            error: 'Account setup is still being confirmed.',
            operation_id: body.operation_id,
            requested_operation_id: body.operation_id,
            operation_status: 'pending',
            retryable: true,
          },
        });
      if (['hold_request', 'resume_request'].includes(body.action)) {
        state.requests = state.requests.map((item) =>
          item.id === body.request_id
            ? { ...item, status: body.action === 'hold_request' ? 'held' : 'pending' }
            : item,
        );
        data = { ok: true };
      } else if (body.action === 'delete_request') {
        if (state.denyDelete)
          return route.fulfill({
            status: 409,
            json: {
              error: 'This request is being approved. Refresh before continuing.',
              operation_status: 'failed',
              retryable: false,
            },
          });
        state.requests = state.requests.map((item) =>
          item.id === body.request_id
            ? {
                ...item,
                status: 'rejected',
                archived_at: new Date().toISOString(),
                archived_by: actor.id,
              }
            : item,
        );
        data = { ok: true };
      } else {
        const accountId = body.action === 'create_account' ? id(20) : body.account_id;
        if (body.action === 'create_account') {
          people.push(
            person(20, body.display_name, {
              permissions: body.permissions,
              staff_kinds: body.staff_kinds,
            }),
          );
          state.requests = state.requests.filter((item) => item.id !== body.request_id);
        } else if (state.requests.some((item) => item.auth_user_id === accountId)) {
          state.requests = state.requests.filter((item) => item.auth_user_id !== accountId);
        }
        identities.set(accountId, {
          account_id: accountId,
          username: body.username,
          bio: '',
          affiliations: [],
          version: 2,
        });
        data = {
          ok: true,
          account_id: accountId,
          username: body.username,
          operation_id: body.operation_id,
          requested_operation_id: body.operation_id,
          operation_status: 'done',
        };
      }
    } else if (rpc === 'get_learning_access') data = false;
    else if (rpc === 'my_member_home')
      data = {
        membership_kind: 'member',
        family: [],
        activities: [],
        courses: [],
        fundraisers: [],
        invoices: { count: 0 },
      };
    else if (rpc === 'read_member_journey') data = { data: {}, version: 0, updated_at: null };
    await route.fulfill({ json: data });
  });
  await page.goto('/admin?section=users');
  return state;
}

async function requestReview(page) {
  await page.getByRole('button', { name: /^Pending requests/ }).click();
  await page.getByRole('button', { name: `Review request from ${pending.display_name}` }).click();
  return page.getByRole('article', { name: pending.display_name });
}

async function enterCredentials(form, username, passwordLabel = 'Password') {
  await form.getByLabel('Username', { exact: true }).fill(username);
  await form.getByLabel(passwordLabel, { exact: true }).fill(testPassword);
}

test('an administrator creates an account using only username and password at phone width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  const state = await fixture(page);
  await page.getByRole('button', { name: '+ Create account', exact: true }).click();
  const form = page.getByRole('region', { name: 'Username and password', exact: true });
  await expect(form.getByLabel('Full name')).not.toBeVisible();
  await expect(form.getByLabel('Email address', { exact: true })).not.toBeVisible();
  await enterCredentials(form, 'new.person');
  await form.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Account for new.person', exact: true }),
  ).toBeVisible();
  const write = state.writes.find((item) => item.action === 'create_account');
  expect(write).toMatchObject({
    endpoint: 'admin-account-credentials',
    display_name: 'new.person',
    username: 'new.person',
    password: testPassword,
    permissions: [],
    staff_kinds: [],
  });
  expect(write).not.toHaveProperty('email');
  expect(write.operation_id).toMatch(/^[a-f0-9-]{36}$/);
  await expect(page.getByRole('button', { name: 'Send password reset', exact: true })).toHaveCount(
    0,
  );
  await expect(page.getByLabel('New password', { exact: true })).toBeEmpty();
  expect(
    await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage })),
  ).not.toContain(testPassword);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
  expect(state.errors).toEqual([]);
});

test('request creation uses the selected access and retries the same operation after an uncertain response', async ({
  page,
}) => {
  const state = await fixture(page);
  state.failPending = 1;
  const review = await requestReview(page);
  await review.getByText('Choose roles and staff permissions', { exact: false }).click();
  await review
    .locator('summary')
    .filter({ hasText: /^Prayer times$/ })
    .click();
  const prayerPermission = review.getByRole('checkbox', { name: 'Prayer timetable', exact: true });
  await prayerPermission.check();
  const form = review.getByRole('region', { name: 'Username and password' });
  await enterCredentials(form, 'bilal.ahmed');
  await form.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(form.getByRole('alert')).toContainText('still being confirmed');
  await expect(form.getByLabel('Username', { exact: true })).toBeDisabled();
  await expect(form.getByRole('button', { name: 'Clear changes' })).toBeDisabled();
  await form.getByRole('button', { name: 'Retry save', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Account for Bilal Ahmed', exact: true }),
  ).toBeVisible();
  const writes = state.writes.filter((item) => item.action === 'create_account');
  expect(writes).toHaveLength(2);
  expect(writes[1]).toEqual(writes[0]);
  expect(writes[0]).toMatchObject({
    request_id: pending.id,
    permissions: ['prayer_times'],
    username: 'bilal.ahmed',
  });
  await expect(page.getByRole('button', { name: /Copy.*setup|Send password reset/ })).toHaveCount(
    0,
  );
  expect(state.errors).toEqual([]);
});

test('hold keeps the request and confirmed removal discloses the retained private record', async ({ page }) => {
  const state = await fixture(page);
  const review = await requestReview(page);
  await review.getByRole('button', { name: 'Hold', exact: true }).click();
  await expect(review).toContainText('On hold');
  expect(state.requests).toHaveLength(1);
  await review.getByRole('button', { name: 'Resume request', exact: true }).click();
  await expect(review).toContainText('Awaiting review');
  await review.getByRole('button', { name: 'Delete', exact: true }).click();
  const confirmation = review.getByRole('group', { name: 'Confirm request deletion' });
  await expect(confirmation).toContainText('Its private admin record and any existing account are kept.');
  expect(state.writes.filter((item) => item.action === 'delete_request')).toHaveLength(0);
  await confirmation.getByRole('button', { name: 'Keep request' }).click();
  await review.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmation.getByRole('button', { name: 'Delete request', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No requests waiting' })).toBeVisible();
  await expect(page.getByText('Request removed from the queue.', { exact: true })).toBeVisible();
  expect(state.requests).toHaveLength(1);
  expect(state.requests[0].archived_at).toBeTruthy();
  expect(state.requests[0].status).toBe('rejected');
  expect(state.people).toHaveLength(4);
  expect(state.writes.map((item) => item.action)).toEqual([
    'hold_request',
    'resume_request',
    'delete_request',
  ]);
  expect(state.errors).toEqual([]);
});

test('a deletion rejected during approval keeps the request available for review', async ({
  page,
}) => {
  const state = await fixture(page);
  state.denyDelete = true;
  const review = await requestReview(page);
  await review.getByRole('button', { name: 'Delete', exact: true }).click();
  await review.getByRole('button', { name: 'Delete request', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('being approved');
  await expect(review).toBeVisible();
  expect(state.requests).toHaveLength(1);
  expect(state.people).toHaveLength(4);
});

test('owner can reset their own password and existing accounts without using reset email', async ({
  page,
}) => {
  const state = await fixture(page);
  await page
    .getByRole('list', { name: 'Account names' })
    .getByRole('button', { name: 'Centre owner (you)', exact: true })
    .click();
  let form = page.getByRole('region', { name: 'Username and password', exact: true });
  await enterCredentials(form, 'centre.owner', 'New password');
  await form.getByRole('button', { name: 'Save sign-in details', exact: true }).click();
  await expect(form.getByRole('status')).toContainText('Sign-in details saved.');
  await expect(form.getByLabel('New password', { exact: true })).toBeEmpty();
  await page.getByRole('button', { name: 'Back to accounts', exact: true }).click();
  await page
    .getByRole('list', { name: 'Account names' })
    .getByRole('button', { name: member.display_name, exact: true })
    .click();
  form = page.getByRole('region', { name: 'Username and password', exact: true });
  await enterCredentials(form, 'amina.yusuf', 'New password');
  await form.getByRole('button', { name: 'Save sign-in details', exact: true }).click();
  await expect(form.getByLabel('New password', { exact: true })).toBeEmpty();
  expect(state.writes.map((item) => [item.action, item.account_id])).toEqual([
    ['set_credentials', owner.id],
    ['set_credentials', member.id],
  ]);
  await expect(page.getByRole('button', { name: 'Send password reset', exact: true })).toHaveCount(
    0,
  );
  expect(state.errors).toEqual([]);
});

test('a delegated manager cannot reset themselves, an owner or a more privileged account', async ({
  page,
}) => {
  const state = await fixture(page, { actor: manager });
  for (const [account, label] of [
    [manager, 'Account manager (you)'],
    [owner, 'Centre owner'],
    [senior, 'Finance manager'],
  ]) {
    await page
      .getByRole('list', { name: 'Account names' })
      .getByRole('button', { name: label, exact: true })
      .click();
    await expect(
      page.getByRole('region', { name: `Account for ${account.display_name}`, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Username and password', exact: true }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Back to accounts', exact: true }).click();
  }
  expect(state.writes).toEqual([]);
});

test('an approved unfinished account gets credentials on its existing bound account', async ({
  page,
}) => {
  const state = await fixture(page, {
    requests: [
      {
        ...pending,
        status: 'approved',
        auth_user_id: member.id,
        can_issue_setup_link: true,
        processing_until: null,
      },
    ],
  });
  await page.getByRole('button', { name: /^Pending requests/ }).click();
  await page.getByRole('button', { name: 'Needs setup', exact: true }).click();
  await page
    .getByRole('button', { name: `Review request from ${pending.display_name}`, exact: true })
    .click();
  const form = page.getByRole('region', { name: 'Username and password', exact: true });
  await enterCredentials(form, 'amina.yusuf');
  await form.getByRole('button', { name: 'Save sign-in details', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Account for Amina Yusuf', exact: true }),
  ).toBeVisible();
  expect(state.writes).toHaveLength(1);
  expect(state.writes[0]).toMatchObject({ action: 'set_credentials', account_id: member.id });
  expect(state.writes[0]).not.toHaveProperty('request_id');
  expect(state.people).toHaveLength(4);
});

test('a reloaded interrupted create resumes the server-bound operation and username', async ({
  page,
}) => {
  const operationId = id(30);
  const state = await fixture(page, {
    requests: [
      {
        ...pending,
        status: 'approving',
        delivery: 'admin_password',
        processing_until: null,
        credential_operation_id: operationId,
        credential_username: 'bilal.ahmed',
        requested_permissions: ['prayer_times'],
        approved_staff_kinds: ['office'],
      },
    ],
  });
  const review = await requestReview(page);
  const form = review.getByRole('region', { name: 'Username and password', exact: true });
  await expect(form.getByLabel('Username', { exact: true })).toHaveValue('bilal.ahmed');
  await expect(form.getByLabel('Username', { exact: true })).toBeDisabled();
  await form.getByLabel('Password', { exact: true }).fill(testPassword);
  await form.getByRole('button', { name: 'Finish account creation', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Account for Bilal Ahmed', exact: true }),
  ).toBeVisible();
  expect(state.writes).toHaveLength(1);
  expect(state.writes[0]).toMatchObject({
    action: 'create_account',
    operation_id: operationId,
    request_id: pending.id,
    username: 'bilal.ahmed',
    permissions: ['prayer_times'],
    staff_kinds: ['office'],
  });
});

test('a held existing-account request must resume before approving access and never resets the password', async ({
  page,
}) => {
  const state = await fixture(page, {
    requests: [{ ...pending, status: 'held', account_exists: true }],
  });
  const review = await requestReview(page);
  await expect(
    review.getByRole('region', { name: 'Username and password', exact: true }),
  ).toHaveCount(0);
  await expect(review.getByRole('button', { name: 'Approve access', exact: true })).toBeDisabled();
  await expect(review).toContainText('Resume this request before approving access.');
  await review.getByRole('button', { name: 'Resume request', exact: true }).click();
  await review.getByRole('button', { name: 'Approve access', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No requests waiting' })).toBeVisible();
  expect(state.writes.map((item) => item.action)).toEqual([
    'resume_request',
    'approve_access_request',
  ]);
  expect(state.writes[1]).toMatchObject({
    endpoint: 'manage-user',
    action: 'approve_access_request',
    request_id: pending.id,
  });
  expect(state.writes[1]).not.toHaveProperty('password');
});
