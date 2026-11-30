import { test, expect } from '@playwright/test';

const owner = {
  id: '10000000-0000-4000-8000-000000000001',
  display_name: 'Centre owner',
  is_owner: true,
  is_active: true,
  permissions: [],
  staff_kinds: [],
};
const request = {
  id: '20000000-0000-4000-8000-000000000001',
  display_name: 'Amina Yusuf',
  email: 'amina@example.invalid',
  requested_role: 'office',
  requested_features: ['staff', 'finance'],
  message: 'I can help with the prayer timetable.',
  status: 'pending',
  created_at: '2026-11-30T08:00:00Z',
};

async function openAccounts(
  page,
  {
    actor = owner,
    requests = [request],
    failApproval = false,
    failLoad = false,
    interruptApproval = false,
  } = {},
) {
  const writes = [],
    reads = [],
    errors = [];
  let queue = requests.map((item) => ({ ...item }));
  let interruptionSent = false;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  await page.route('**/*', (route) =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );
  await page.route('**/preview-api/**', async (route) => {
    const url = new URL(route.request().url());
    let data = [];
    if (url.pathname.includes('/auth/v1/token')) {
      const expires = Math.floor(Date.now() / 1000) + 3600;
      const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
      data = {
        user: {
          id: actor.id,
          email: 'manager@example.invalid',
          role: 'authenticated',
          aud: 'authenticated',
          user_metadata: {},
          app_metadata: {},
        },
        access_token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: actor.id, exp: expires })}.test`,
        refresh_token: 'local-test-only',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: expires,
      };
    } else if (url.pathname.endsWith('/rpc/get_my_profile')) data = actor;
    else if (url.pathname.endsWith('/profiles')) data = [actor];
    else if (url.pathname.endsWith('/rpc/owner_account_roster'))
      data = [{ ...actor, email: 'manager@example.invalid', member_kind: 'member' }];
    else if (url.pathname.endsWith('/rpc/my_member_home'))
      data = {
        membership_kind: 'member',
        family: [],
        activities: [],
        courses: [],
        fundraisers: [],
        invoices: { count: 0 },
      };
    else if (url.pathname.endsWith('/rpc/read_member_journey'))
      data = { data: {}, version: 0, updated_at: null };
    else if (url.pathname.endsWith('/rpc/search_form_submissions'))
      data = { rows: [], total: 0, new_count: 0, done_count: 0 };
    else if (url.pathname.endsWith('/functions/v1/manage-user')) {
      const body = route.request().postDataJSON();
      if (body.action === 'list_access_requests') {
        reads.push(body);
        if (failLoad)
          return route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Requests unavailable.' }),
          });
        const offset = body.offset || 0,
          limit = body.limit || 50;
        data = {
          ok: true,
          requests: queue.slice(offset, offset + limit),
          count: queue.length,
          offset,
          limit,
          has_more: offset + limit < queue.length,
        };
      } else {
        writes.push(body);
        if (interruptApproval && !interruptionSent && body.action === 'approve_access_request') {
          interruptionSent = true;
          queue = queue.map((item) =>
            item.id === body.request_id
              ? {
                  ...item,
                  status: 'approving',
                  processing_until: null,
                  requested_permissions: body.permissions,
                  approved_staff_kinds: body.staff_kinds,
                }
              : item,
          );
          return route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({
              error: 'Account setup was interrupted. Resume setup to continue.',
            }),
          });
        }
        if (failApproval && body.action === 'approve_access_request')
          return route.fulfill({
            status: 403,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Another manager must review this account.' }),
          });
        if (['approve_access_request', 'reject_access_request'].includes(body.action))
          queue = queue.filter((item) => item.id !== body.request_id);
        data = { ok: true, created: body.action === 'approve_access_request' };
      }
    }
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
  });
  await page.goto('/admin/login');
  await page.locator('input[type="email"]').fill('manager@example.invalid');
  await page.locator('input[type="password"]').fill('Local testing passphrase');
  await page.locator('form button[type="submit"], form > button').first().click();
  await expect(page.locator('.admin-toolbar')).toBeVisible();
  await page.goto('/admin?section=users');
  await expect(page.locator('.account-requests-workspace')).toBeVisible();
  return { writes, reads, errors };
}

for (const width of [320, 1280]) {
  test(`account requests open in one compact reviewer with explicit access at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const evidence = await openAccounts(page);
    await expect(page.getByRole('button', { name: 'Invite a person', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Send invitation', exact: true })).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Pending requests (1)', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await page
      .getByRole('button', { name: 'Review request from Amina Yusuf', exact: true })
      .click();
    const review = page.locator('.account-request-review');
    await expect(review.getByRole('heading', { name: 'Amina Yusuf', exact: true })).toBeFocused();
    await expect(
      review.getByText('Personal access for a new account. No extra staff tools selected.', {
        exact: true,
      }),
    ).toBeVisible();
    await expect(review.getByText('Invoices and finance', { exact: true })).toBeVisible();
    await review.locator('.account-request-access > summary').click();
    await expect(review.getByLabel('Office team', { exact: true })).not.toBeChecked();
    await review
      .locator('.admin-permission-group')
      .filter({ hasText: 'Prayer & screens' })
      .locator(':scope > summary')
      .click();
    await review.getByLabel('Prayer timetable', { exact: true }).check();
    await expect(
      review.getByLabel('TV scenes and device inputs', { exact: true }),
    ).not.toBeChecked();
    await expect(review.getByRole('list', { name: 'Selected staff permissions' })).toHaveText(
      'Prayer timetable',
    );
    expect(evidence.writes).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await review.getByRole('button', { name: 'Approve request', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'No requests waiting', exact: true }),
    ).toBeVisible();
    expect(evidence.writes).toEqual([
      {
        action: 'approve_access_request',
        request_id: request.id,
        permissions: ['prayer_times'],
        staff_kinds: [],
      },
    ]);
    expect(evidence.errors).toEqual([]);
  });
}

test('returning to the queue preserves keyboard focus and a declined request never creates an account', async ({
  page,
}) => {
  const evidence = await openAccounts(page);
  const open = page.getByRole('button', { name: 'Review request from Amina Yusuf', exact: true });
  await open.click();
  await page.getByRole('button', { name: 'All requests', exact: true }).click();
  await expect(open).toBeFocused();
  await open.click();
  await page.getByRole('button', { name: 'Decline', exact: true }).click();
  await page.getByRole('button', { name: 'Keep reviewing', exact: true }).click();
  expect(evidence.writes).toEqual([]);
  await page.getByRole('button', { name: 'Decline', exact: true }).click();
  await page.getByRole('button', { name: 'Decline request', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'No requests waiting', exact: true }),
  ).toBeVisible();
  expect(evidence.writes).toEqual([{ action: 'reject_access_request', request_id: request.id }]);
  expect(evidence.errors).toEqual([]);
});

test('a denied approval keeps the pending request visible and managers cannot choose permissions they lack', async ({
  page,
}) => {
  const evidence = await openAccounts(page, {
    actor: { ...owner, is_owner: false, permissions: ['users'] },
    failApproval: true,
  });
  await page.getByRole('button', { name: 'Review request from Amina Yusuf', exact: true }).click();
  const review = page.locator('.account-request-review');
  await review.locator('.account-request-access > summary').click();
  await review
    .locator('.admin-permission-group')
    .filter({ hasText: 'Prayer & screens' })
    .locator(':scope > summary')
    .click();
  await expect(review.getByLabel('Prayer timetable', { exact: true })).toBeDisabled();
  await review.getByRole('button', { name: 'Approve request', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Another manager must review this account.');
  await expect(review.getByRole('heading', { name: 'Amina Yusuf', exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Pending requests (1)', exact: true }),
  ).toBeVisible();
  expect(evidence.writes).toEqual([
    { action: 'approve_access_request', request_id: request.id, permissions: [], staff_kinds: [] },
  ]);
  expect(evidence.errors).toEqual([]);
});

test('the pending queue pages through all results and does not call missing requests an empty inbox', async ({
  page,
}) => {
  const requests = Array.from({ length: 26 }, (_, index) => ({
    ...request,
    id: `20000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    display_name: `Member ${index + 1}`,
  }));
  const evidence = await openAccounts(page, { requests });
  await expect(
    page.getByRole('button', { name: 'Pending requests (26)', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Pending account requests' }).getByRole('button'),
  ).toHaveCount(25);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Review request from Member 26', exact: true }),
  ).toBeVisible();
  expect(evidence.reads.some((item) => item.offset === 25 && item.limit === 25)).toBe(true);
  await page.getByRole('button', { name: 'Previous', exact: true }).click();
  await page
    .getByRole('searchbox', { name: 'Find a pending request', exact: true })
    .fill('Member 14');
  await expect(
    page.getByRole('list', { name: 'Pending account requests' }).getByRole('button'),
  ).toHaveCount(1);
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('request loading failure offers refresh instead of a false zero', async ({ page }) => {
  const evidence = await openAccounts(page, { failLoad: true });
  await expect(
    page.getByRole('heading', { name: 'Requests could not be loaded', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No requests waiting', exact: true })).toHaveCount(
    0,
  );
  await expect(
    page
      .locator('.account-requests-workspace')
      .getByRole('button', { name: 'Refresh', exact: true }),
  ).toBeEnabled();
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('account setup in progress cannot be declined, edited or started a second time', async ({
  page,
}) => {
  const evidence = await openAccounts(page, {
    requests: [
      {
        ...request,
        status: 'approving',
        processing_until: new Date(Date.now() + 120_000).toISOString(),
        requested_permissions: ['prayer_times'],
        approved_staff_kinds: ['office'],
      },
    ],
  });
  await page.getByRole('button', { name: 'Review request from Amina Yusuf', exact: true }).click();
  const review = page.locator('.account-request-review');
  await expect(review.getByRole('heading', { name: 'Approved access', exact: true })).toBeVisible();
  await expect(review.getByRole('list', { name: 'Selected staff permissions' })).toHaveText(
    'Prayer timetable',
  );
  await expect(
    review.getByRole('button', { name: 'Finishing account setup…', exact: true }),
  ).toBeDisabled();
  await expect(review.getByRole('button', { name: 'Decline', exact: true })).toHaveCount(0);
  await expect(review.locator('.account-request-access')).toHaveCount(0);
  await review.getByRole('button', { name: 'Check setup status', exact: true }).click();
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('an expired setup lease allows resuming only the server-approved access', async ({ page }) => {
  const evidence = await openAccounts(page, {
    requests: [
      {
        ...request,
        status: 'approving',
        processing_until: '2020-01-01T00:00:00Z',
        requested_permissions: ['prayer_times'],
        approved_staff_kinds: ['office'],
      },
    ],
  });
  await page.getByRole('button', { name: 'Review request from Amina Yusuf', exact: true }).click();
  await page.getByRole('button', { name: 'Resume account setup', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'No requests waiting', exact: true }),
  ).toBeVisible();
  expect(evidence.writes).toEqual([{ action: 'approve_access_request', request_id: request.id }]);
  expect(evidence.errors).toEqual([]);
});

test('an interrupted approval reloads its locked setup state before offering a safe retry', async ({
  page,
}) => {
  const evidence = await openAccounts(page, { interruptApproval: true });
  await page.getByRole('button', { name: 'Review request from Amina Yusuf', exact: true }).click();
  const review = page.locator('.account-request-review');
  await review.locator('.account-request-access > summary').click();
  await review
    .locator('.admin-permission-group')
    .filter({ hasText: 'Prayer & screens' })
    .locator(':scope > summary')
    .click();
  await review.getByLabel('Prayer timetable', { exact: true }).check();
  await review.getByRole('button', { name: 'Approve request', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Account setup was interrupted.');
  await expect(review.getByRole('heading', { name: 'Approved access', exact: true })).toBeVisible();
  await expect(review.getByRole('button', { name: 'Decline', exact: true })).toHaveCount(0);
  await expect(review.locator('.account-request-access')).toHaveCount(0);
  await review.getByRole('button', { name: 'Resume account setup', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'No requests waiting', exact: true }),
  ).toBeVisible();
  expect(evidence.writes).toEqual([
    {
      action: 'approve_access_request',
      request_id: request.id,
      permissions: ['prayer_times'],
      staff_kinds: [],
    },
    { action: 'approve_access_request', request_id: request.id },
  ]);
  expect(evidence.errors).toEqual([]);
});
