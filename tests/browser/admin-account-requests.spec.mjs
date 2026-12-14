import { test, expect } from '@playwright/test';

const accountEmail = process.env.VITE_ENABLE_ACCOUNT_EMAIL === 'true';
async function approveNewAccount(review) {
  const email = review.getByRole('radio', { name: /Email invitation/ });
  if (accountEmail) await email.check();
  else await expect(email).toHaveCount(0);
  await review
    .getByRole('button', {
      name: accountEmail ? 'Approve & request email invitation' : 'Create account & one-time link',
      exact: true,
    })
    .click();
}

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
const approvedAccountId = '10000000-0000-4000-8000-000000000004';
const sameNameAccountId = '10000000-0000-4000-8000-000000000005';
const setupLink = (version = 1) =>
  `https://jicmasjid.org/admin/setup#invite_token=private-fixture-token-${version}`;

async function openAccounts(
  page,
  {
    actor = owner,
    requests = [request],
    failApproval = false,
    failLoad = false,
    interruptApproval = false,
    needsSetupRequests = [],
    existingAccount = false,
    alreadyActivated = false,
    emailFails = false,
    loseApprovalResponse = false,
    failRegeneration = false,
    approvalGate = null,
    includeApprovedAccount = false,
  } = {},
) {
  const writes = [],
    reads = [],
    errors = [];
  let queue = requests.map((item) => ({ ...item }));
  let setupQueue = needsSetupRequests.map((item) => ({ ...item }));
  let linkVersion = 1;
  let interruptionSent = false;
  const people = [actor];
  if (includeApprovedAccount)
    people.push({
      ...owner,
      id: sameNameAccountId,
      display_name: request.display_name,
      is_owner: false,
      member_kind: 'member',
      email: 'someone-else@example.invalid',
    });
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
    else if (url.pathname.endsWith('/rpc/get_my_account_access'))
      data = { features: {}, version: 0, links: [] };
    else if (url.pathname.endsWith('/rpc/get_account_access'))
      data = {
        features: {},
        version: 0,
        links: [],
        student_links: [],
        can_manage_learning_links: actor.is_owner,
      };
    else if (url.pathname.endsWith('/profiles')) data = people;
    else if (url.pathname.endsWith('/rpc/owner_account_roster'))
      data = people.map((person) => ({
        email: 'manager@example.invalid',
        member_kind: 'member',
        ...person,
      }));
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
        const listing = body.scope === 'needs_setup' ? setupQueue : queue;
        data = {
          ok: true,
          requests: listing.slice(offset, offset + limit),
          count: listing.length,
          offset,
          limit,
          has_more: offset + limit < listing.length,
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
                  delivery: body.delivery,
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
        if (body.action === 'prepare_access_request') {
          queue.push({
            ...request, display_name: body.display_name, email: body.email,
            requested_role: 'member', requested_features: [], message: '',
          });
          data = { ok: true, request_id: request.id, offset: 0 };
        } else if (body.action === 'approve_access_request') {
          const pending = queue.find((item) => item.id === body.request_id);
          const delivery = body.delivery || pending?.delivery || 'email';
          if (approvalGate) await approvalGate;
          if (!existingAccount && !alreadyActivated)
            setupQueue.push({
              ...pending,
              status: 'approved',
              processing_until: null,
              can_issue_setup_link: true,
              requested_permissions: body.permissions || pending?.requested_permissions || [],
              approved_staff_kinds: body.staff_kinds || pending?.approved_staff_kinds || [],
              delivery,
            });
          if (includeApprovedAccount)
            people.push({
              ...owner,
              id: approvedAccountId,
              display_name: pending?.display_name || request.display_name,
              email: pending?.email,
              is_owner: false,
              member_kind: 'member',
              permissions: body.permissions || [],
              staff_kinds: body.staff_kinds || [],
              roster_version: 1,
            });
          data = {
            ok: true,
            ...(includeApprovedAccount ? { account_id: approvedAccountId } : {}),
            created: !existingAccount && !alreadyActivated,
            ...(alreadyActivated ? { already_activated: true } : {}),
            delivery,
            recipient: { name: pending?.display_name, email: pending?.email },
            // An impossible secret on an existing-account response exercises the UI's fail-closed guard.
            ...(alreadyActivated
              ? {}
              : delivery === 'manual_link'
                ? { setup_link: setupLink(linkVersion) }
                : { invitation_sent: !emailFails, needs_setup: true }),
          };
        } else if (body.action === 'regenerate_request_setup_link') {
          if (failRegeneration)
            return route.fulfill({
              status: 409,
              contentType: 'application/json',
              body: JSON.stringify({
                error: 'This account has already finished setup. Use its existing sign-in.',
              }),
            });
          const pending = setupQueue.find((item) => item.id === body.request_id);
          data = {
            ok: true,
            created: true,
            delivery: 'manual_link',
            recipient: { name: pending?.display_name, email: pending?.email },
            setup_link: setupLink(++linkVersion),
          };
        } else data = { ok: true };
        if (['approve_access_request', 'reject_access_request'].includes(body.action))
          queue = queue.filter((item) => item.id !== body.request_id);
        if (loseApprovalResponse && body.action === 'approve_access_request')
          return route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({
              error:
                'The response was interrupted. Refresh requests or Needs setup before trying again.',
            }),
          });
      }
    }
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
  });
  await page.goto('/admin/login');
  await page.locator('input[type="email"]').fill('manager@example.invalid');
  await page.locator('input[type="password"]').fill('Local testing passphrase');
  await page.locator('form button[type="submit"], form > button').first().click();
  await expect(page.locator('.admin-toolbar')).toBeVisible();
  await page.goto('/admin?section=users&view=requests');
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
    await review.locator('.admin-role-labels > summary').click();
    await expect(review.getByRole('group', { name: 'Committee', exact: true })).toBeVisible();
    await expect(review.getByRole('group', { name: 'Madrasah', exact: true })).toBeVisible();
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
    await approveNewAccount(review);
    await expect(
      page.getByRole('heading', {
        name: accountEmail ? 'No requests waiting' : 'One-time setup link ready',
        exact: true,
      }),
    ).toBeVisible();
    expect(evidence.writes).toEqual([
      {
        action: 'approve_access_request',
        request_id: request.id,
        permissions: ['prayer_times'],
        staff_kinds: [],
        delivery: accountEmail ? 'email' : 'manual_link',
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
  await approveNewAccount(review);
  await expect(page.getByRole('alert')).toContainText('Another manager must review this account.');
  await expect(review.getByRole('heading', { name: 'Amina Yusuf', exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Pending requests (1)', exact: true }),
  ).toBeVisible();
  expect(evidence.writes).toEqual([
    {
      action: 'approve_access_request',
      request_id: request.id,
      permissions: [],
      staff_kinds: [],
      delivery: accountEmail ? 'email' : 'manual_link',
    },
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
        account_exists: true,
        processing_until: '2020-01-01T00:00:00Z',
        requested_permissions: ['prayer_times'],
        approved_staff_kinds: ['office'],
      },
    ],
  });
  const row = page.getByRole('button', { name: 'Review request from Amina Yusuf', exact: true });
  await expect(row).toContainText('Approval paused');
  await row.click();
  await expect(page.locator('.account-request-state')).toHaveText('Approval paused');
  await expect(page.locator('.account-request-facts')).toContainText(
    'An account matches this email',
  );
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
  await approveNewAccount(review);
  await expect(page.getByRole('alert')).toContainText('Account setup was interrupted.');
  await expect(review.getByRole('heading', { name: 'Approved access', exact: true })).toBeVisible();
  await expect(review.getByRole('button', { name: 'Decline', exact: true })).toHaveCount(0);
  await expect(review.locator('.account-request-access')).toHaveCount(0);
  await review.getByRole('button', { name: 'Resume account setup', exact: true }).click();
  await expect(
    page.getByRole('heading', {
      name: accountEmail ? 'No requests waiting' : 'One-time setup link ready',
      exact: true,
    }),
  ).toBeVisible();
  expect(evidence.writes).toEqual([
    {
      action: 'approve_access_request',
      request_id: request.id,
      permissions: ['prayer_times'],
      staff_kinds: [],
      delivery: accountEmail ? 'email' : 'manual_link',
    },
    { action: 'approve_access_request', request_id: request.id },
  ]);
  expect(evidence.errors).toEqual([]);
});

async function approveWithManualLink(page) {
  await page.getByRole('button', { name: 'Review request from Amina Yusuf', exact: true }).click();
  const review = page.locator('.account-request-review');
  if (accountEmail)
    await expect(review.getByRole('radio', { name: /One-time setup link/ })).toBeChecked();
  else await expect(review.getByRole('radio', { name: /Email invitation/ })).toHaveCount(0);
  await review.getByRole('button', { name: 'Create account & one-time link', exact: true }).click();
}

test('opening account settings after approval uses the verified account and not a matching name', async ({
  page,
}) => {
  const evidence = await openAccounts(page, { includeApprovedAccount: true });
  await approveWithManualLink(page);
  await expect(page.locator('.account-setup-result')).toBeVisible();
  await page
    .getByRole('button', { name: 'Set account type and portal sections', exact: true })
    .click();
  const person = page.getByRole('region', { name: 'Account for Amina Yusuf', exact: true });
  await expect(
    person.getByRole('heading', { name: 'What they see in their account' }),
  ).toBeVisible();
  await person.locator('.account-details-section > summary').click();
  await expect(person.getByText('amina@example.invalid', { exact: true })).toBeVisible();
  await expect(person.getByText('someone-else@example.invalid', { exact: true })).toHaveCount(0);
  await expect(page.locator('.account-setup-result')).toHaveCount(0);
  expect(evidence.writes).toHaveLength(1);
});

test('an approving queue row changes to paused as its lease expires without another request', async ({
  page,
}) => {
  const now = Date.now();
  await page.clock.install({ time: new Date(now) });
  const evidence = await openAccounts(page, {
    requests: [
      {
        ...request,
        account_exists: true,
        status: 'approving',
        processing_until: new Date(now + 30_000).toISOString(),
      },
    ],
  });
  const row = page.getByRole('button', { name: 'Review request from Amina Yusuf', exact: true });
  await expect(row).toContainText('Finishing approval');
  await page.clock.fastForward(31_000);
  await expect(row).toContainText('Approval paused');
  expect(evidence.writes).toEqual([]);
});

async function assertSetupCredentialNotStored(page) {
  expect(
    await page.evaluate(() =>
      [location.href, ...Object.values(localStorage), ...Object.values(sessionStorage)]
        .join('\n')
        .includes('private-fixture-token'),
    ),
  ).toBe(false);
  await expect(page.locator('a[href*="private-fixture-token"]')).toHaveCount(0);
}

for (const width of [320, 1280]) {
  test(`manual setup stays private, copies only on demand and recovers the same account at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => {
      window.setupCopies = [];
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text) => {
            window.setupCopies.push(text);
          },
        },
      });
    });
    const evidence = await openAccounts(page);
    await approveWithManualLink(page);
    const result = page.locator('.account-setup-result');
    await expect(
      result.getByRole('heading', { name: 'One-time setup link ready', exact: true }),
    ).toBeVisible();
    await expect(result.getByText('amina@example.invalid', { exact: true })).toBeVisible();
    await expect(result.locator('textarea')).toHaveCount(0);
    expect(await page.evaluate(() => window.setupCopies)).toEqual([]);
    await assertSetupCredentialNotStored(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await result.getByRole('button', { name: 'Copy one-time setup link', exact: true }).click();
    await expect(result.getByRole('status')).toHaveText(
      'Setup link copied. Share it privately with this person.',
    );
    expect(await page.evaluate(() => window.setupCopies)).toEqual([setupLink()]);
    await result.getByRole('button', { name: 'Show link', exact: true }).click();
    await expect(
      result.getByRole('textbox', { name: 'Private one-time setup link', exact: true }),
    ).toHaveValue(setupLink());
    await assertSetupCredentialNotStored(page);
    expect(page.context().pages()).toHaveLength(1);
    await expect(page).toHaveURL(/\/admin\?section=users&view=requests$/);
    await result.getByRole('button', { name: 'Close and clear link', exact: true }).click();
    await expect(result).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: 'No requests waiting', exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Needs setup', exact: true }).click();
    await page.getByRole('button', { name: 'Manage setup for Amina Yusuf', exact: true }).click();
    await expect(page.locator('.account-request-access')).toHaveCount(0);
    await page.getByRole('button', { name: 'Create another setup link', exact: true }).click();
    await expect(
      result.getByRole('heading', { name: 'One-time setup link ready', exact: true }),
    ).toBeVisible();
    await result.getByRole('button', { name: 'Copy one-time setup link', exact: true }).click();
    expect(await page.evaluate(() => window.setupCopies)).toEqual([setupLink(), setupLink(2)]);
    expect(evidence.writes).toEqual([
      {
        action: 'approve_access_request',
        request_id: request.id,
        permissions: [],
        staff_kinds: [],
        delivery: 'manual_link',
      },
      { action: 'regenerate_request_setup_link', request_id: request.id },
    ]);
    expect(evidence.reads.some((body) => body.scope === 'needs_setup')).toBe(true);
    expect(evidence.errors).toEqual([]);
  });
}

test('a lost creation response is recovered from Needs setup without creating a second account', async ({
  page,
}) => {
  const evidence = await openAccounts(page, { loseApprovalResponse: true });
  await approveWithManualLink(page);
  await expect(page.getByRole('alert')).toContainText('The response was interrupted.');
  await expect(page.locator('.account-setup-result')).toHaveCount(0);
  await page.getByRole('button', { name: 'Needs setup', exact: true }).click();
  await page.getByRole('button', { name: 'Manage setup for Amina Yusuf', exact: true }).click();
  await page.getByRole('button', { name: 'Create another setup link', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'One-time setup link ready', exact: true }),
  ).toBeVisible();
  expect(evidence.writes.map((body) => body.action)).toEqual([
    'approve_access_request',
    'regenerate_request_setup_link',
  ]);
  await assertSetupCredentialNotStored(page);
  expect(evidence.errors).toEqual([]);
});

test('an email failure leaves the created account recoverable without claiming delivery', async ({
  page,
}) => {
  test.skip(!accountEmail, 'Email delivery requires the enabled test configuration.');
  const evidence = await openAccounts(page, { emailFails: true });
  await page.getByRole('button', { name: 'Review request from Amina Yusuf', exact: true }).click();
  await page.getByRole('radio', { name: /Email invitation/ }).check();
  await page
    .getByRole('button', { name: 'Approve & request email invitation', exact: true })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'The invitation email could not be confirmed.' }),
  ).toBeVisible();
  await expect(page.locator('.account-setup-result')).toHaveCount(0);
  await page.getByRole('button', { name: 'Needs setup', exact: true }).click();
  await page.getByRole('button', { name: 'Manage setup for Amina Yusuf', exact: true }).click();
  await page.getByRole('button', { name: 'Create another setup link', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'One-time setup link ready', exact: true }),
  ).toBeVisible();
  expect(evidence.writes.map((body) => body.action)).toEqual([
    'approve_access_request',
    'regenerate_request_setup_link',
  ]);
  expect(evidence.errors).toEqual([]);
});

test('existing-account approval cannot display a setup credential even if a malformed response includes one', async ({
  page,
}) => {
  const evidence = await openAccounts(page, { existingAccount: true });
  await approveWithManualLink(page);
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Selected permissions were added to the existing account.' }),
  ).toBeVisible();
  await expect(page.locator('.account-setup-result')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Show link', exact: true })).toHaveCount(0);
  await assertSetupCredentialNotStored(page);
  await page.getByRole('button', { name: 'Needs setup', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'No accounts need setup', exact: true }),
  ).toBeVisible();
  expect(evidence.writes).toHaveLength(1);
  expect(evidence.errors).toEqual([]);
});

test('an already-activated request-owned account finishes review without a setup link or recovery prompt', async ({
  page,
}) => {
  const evidence = await openAccounts(page, {
    alreadyActivated: true,
    requests: [
      {
        ...request,
        status: 'approving',
        processing_until: null,
        requested_permissions: ['prayer_times'],
        approved_staff_kinds: [],
        delivery: 'manual_link',
      },
    ],
  });
  await page.getByRole('button', { name: 'Review request from Amina Yusuf', exact: true }).click();
  await page.getByRole('button', { name: 'Resume account setup', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'The account is already active.' }),
  ).toBeVisible();
  await expect(page.locator('.account-setup-result')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Needs setup', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'No accounts need setup', exact: true }),
  ).toBeVisible();
  expect(evidence.writes).toEqual([{ action: 'approve_access_request', request_id: request.id }]);
  await assertSetupCredentialNotStored(page);
  expect(evidence.errors).toEqual([]);
});

test('the server can refuse regeneration after first sign-in and no credential is retained', async ({
  page,
}) => {
  const evidence = await openAccounts(page, {
    requests: [],
    needsSetupRequests: [
      {
        ...request,
        status: 'approved',
        can_issue_setup_link: true,
        processing_until: null,
        requested_permissions: [],
        approved_staff_kinds: [],
      },
    ],
    failRegeneration: true,
  });
  await page.getByRole('button', { name: 'Needs setup', exact: true }).click();
  await page.getByRole('button', { name: 'Manage setup for Amina Yusuf', exact: true }).click();
  await page.getByRole('button', { name: 'Create another setup link', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('This account has already finished setup.');
  await expect(page.locator('.account-setup-result')).toHaveCount(0);
  await assertSetupCredentialNotStored(page);
  expect(evidence.writes).toEqual([
    { action: 'regenerate_request_setup_link', request_id: request.id },
  ]);
  expect(evidence.errors).toEqual([]);
});

test('five idle minutes hide the link without claiming to cancel it and interactions restart the timer', async ({
  page,
}) => {
  await page.clock.install();
  const evidence = await openAccounts(page);
  await approveWithManualLink(page);
  const result = page.locator('.account-setup-result');
  await expect(result).toBeVisible();
  await expect(result).toContainText('Hiding it does not cancel it');
  await page.clock.fastForward(4 * 60 * 1000);
  await result.getByRole('button', { name: 'Show link', exact: true }).click();
  await page.clock.fastForward(2 * 60 * 1000);
  await expect(result).toBeVisible();
  await page.clock.fastForward(3 * 60 * 1000 + 1000);
  await expect(result).toHaveCount(0);
  await expect(
    page.getByRole('status').filter({ hasText: 'hidden after five idle minutes' }),
  ).toBeVisible();
  await assertSetupCredentialNotStored(page);
  expect(evidence.writes).toHaveLength(1);
  expect(evidence.errors).toEqual([]);
});

test('leaving Accounts before approval returns cannot reveal the private link on another screen', async ({
  page,
}) => {
  let releaseApproval;
  const approvalGate = new Promise((resolve) => {
    releaseApproval = resolve;
  });
  const evidence = await openAccounts(page, { approvalGate });
  const approvalResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith('/functions/v1/manage-user') &&
      response.request().postDataJSON()?.action === 'approve_access_request',
  );
  await approveWithManualLink(page);
  await expect.poll(() => evidence.writes.length).toBe(1);
  await page.locator('.account-more-actions > summary').click();
  await page.getByRole('link', { name: 'Open request form', exact: true }).click();
  await expect(page).toHaveURL(/\/account\/request$/);
  releaseApproval();
  await approvalResponse;
  await expect(page.locator('.account-setup-result')).toHaveCount(0);
  await assertSetupCredentialNotStored(page);
  await page.goto('/admin?section=users&view=requests');
  await expect(page.locator('.account-requests-workspace')).toBeVisible();
  await expect(page.locator('.account-setup-result')).toHaveCount(0);
  expect(evidence.errors).toEqual([]);
});

test('authorised admin originates an account and opens its explicit approval without self-assigned permissions', async ({ page }) => {
  const evidence = await openAccounts(page, { requests: [] });
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  const form = page.getByRole('region', { name: 'Prepare a new account' });
  await form.getByLabel('Full name', { exact: true }).fill('New member');
  await form.getByLabel('Email address', { exact: true }).fill('new@example.invalid');
  await expect(form.getByRole('button', { name: 'Continue to access & setup' })).toBeDisabled();
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'Continue to access & setup' }).click();
  await expect(page.locator('.account-request-review').getByRole('heading', { name: 'New member', exact: true })).toBeVisible();
  expect(evidence.writes).toEqual([{ action: 'prepare_access_request', display_name: 'New member',
    email: 'new@example.invalid', confirmed: true }]);
  await expect(page.locator('.account-request-review')).toContainText('No extra staff tools selected');
  expect(evidence.errors).toEqual([]);
});
