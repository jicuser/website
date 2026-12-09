import { test, expect } from '@playwright/test';

const id = (value) => `50000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
const profile = (value, name, extra = {}) => ({
  id: id(value),
  display_name: name,
  is_active: true,
  is_owner: false,
  member_kind: 'member',
  permissions: [],
  staff_kinds: [],
  roster_version: 1,
  ...extra,
});
const people = [
  profile(1, 'Centre owner', { is_owner: true }),
  profile(2, 'Office account', { permissions: ['prayer_times'], staff_kinds: ['office'] }),
  profile(3, 'Volunteer account', { member_kind: 'volunteer', staff_kinds: ['volunteer'] }),
  profile(4, 'Teacher account', { staff_kinds: ['teacher'] }),
  profile(5, 'Student account', { member_kind: 'student' }),
  profile(6, 'Guardian account', { member_kind: 'parent_guardian' }),
  profile(7, 'Committee account', { staff_kinds: ['secretary'] }),
  profile(8, 'Member account'),
];

async function openAccounts(page, { actor = people[0], destination, failProfiles = false } = {}) {
  const writes = [],
    reads = [],
    errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  await page.route('**/*', (route) =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );
  await page.route('**/preview-api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    reads.push(path);
    let data = [];
    if (path.includes('/auth/v1/token')) {
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
      data = {
        user: {
          id: actor.id,
          email: 'staff@example.invalid',
          role: 'authenticated',
          aud: 'authenticated',
          user_metadata: {},
          app_metadata: {},
        },
        access_token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: actor.id, exp })}.test`,
        refresh_token: 'local-test-only',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: exp,
      };
    } else if (path.endsWith('/rpc/get_my_profile')) data = actor;
    else if (path.endsWith('/profiles')) {
      if (failProfiles)
        return route.fulfill({ status: 503, json: { message: 'Accounts unavailable.' } });
      data = people;
    } else if (path.endsWith('/rpc/owner_account_roster')) {
      data = people.map(({ staff_kinds, permissions, ...row }) => ({
        ...row,
        email: `person-${row.id.slice(-1)}@example.invalid`,
      }));
    } else if (path.endsWith('/functions/v1/manage-user')) {
      const body = request.postDataJSON();
      if (body.action === 'list_access_requests')
        data = { ok: true, requests: [], count: 0, offset: 0, limit: 25, has_more: false };
      else {
        writes.push(body);
        data = { ok: true };
      }
    } else if (path.endsWith('/ramadan_seasons')) {
      data = [
        {
          id: id(20),
          title: 'Saved Ramadan',
          start_date: '2027-02-09',
          day_count: 30,
          published: false,
          iftar_target_pence: 20000,
          suhoor_target_pence: 10000,
          daily_target_pence: 500,
        },
      ];
    } else if (request.method() !== 'GET' && !path.includes('/rpc/'))
      writes.push({ path, body: request.postDataJSON() });
    await route.fulfill({ json: data });
  });
  await page.goto('/admin/login');
  await page.getByLabel('Email address').fill('staff@example.invalid');
  await page.getByLabel('Password', { exact: true }).fill('Local testing passphrase');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.locator('.admin-toolbar')).toBeVisible();
  await page.goto(destination || '/admin?section=users');
  return { writes, reads, errors };
}

for (const width of [320, 1280]) {
  test(`account categories show actual people and preserve edits at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const evidence = await openAccounts(page);
    const groups = page.getByRole('region', { name: 'Account categories' });
    await expect(groups.getByRole('button', { name: /^All accounts, 8 accounts/ })).toBeVisible();
    await groups.getByRole('button', { name: /^Volunteers, 1 account/ }).click();
    const directory = page.getByRole('region', { name: 'Member account directory' });
    await expect(directory.locator('.account-roster-person')).toHaveCount(1);
    await expect(directory).toContainText('Volunteer account');
    await groups.getByRole('button', { name: /^Madrasah, 3 accounts/ }).click();
    await expect(directory.locator('.account-roster-person')).toHaveCount(3);
    for (const name of ['Teacher account', 'Student account', 'Guardian account'])
      await expect(directory).toContainText(name);
    await groups.getByRole('button', { name: /^Committee, 1 account/ }).click();
    await expect(directory.locator('.account-roster-person')).toHaveCount(1);
    await expect(directory).toContainText('Committee account');
    await directory.getByRole('button', { name: 'Access', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Access & permissions', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.admin-staff-access details.admin-panel[open]')).toContainText(
      'Committee account',
    );
    await groups.getByRole('button', { name: /^Volunteers,/ }).click();
    await directory.getByRole('button', { name: 'Edit details', exact: true }).click();
    await directory.getByLabel('Name', { exact: true }).fill('Unsaved volunteer');
    await expect(groups.getByRole('button', { name: /^Members,/ })).toBeDisabled();
    await expect(directory.getByLabel('Name', { exact: true })).toHaveValue('Unsaved volunteer');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(evidence.writes).toEqual([]);
    expect(evidence.errors).toEqual([]);
  });
}

test('staff home and tool search open account groups and Ramadan bookings directly', async ({
  page,
}) => {
  const evidence = await openAccounts(page, { destination: '/admin?section=dashboard' });
  const shortcuts = page.locator('.admin-overview');
  await shortcuts.getByRole('button', { name: 'Committee', exact: true }).click();
  await expect(page).toHaveURL(/section=users.*view=accounts.*group=committee/);
  await expect(
    page
      .getByRole('region', { name: 'Member account directory' })
      .locator('.account-roster-person'),
  ).toHaveCount(1);
  await page
    .getByRole('region', { name: 'Account categories' })
    .getByRole('button', { name: /^Volunteers,/ })
    .click();
  await expect(page.getByRole('region', { name: 'Member account directory' })).toContainText(
    'Volunteer account',
  );
  // The original URL still names Committee. Re-selecting that task must reset local tabs.
  await page.locator('.admin-quick-find > summary').click();
  await page.getByRole('searchbox', { name: 'Find a staff tool' }).fill('committee accounts');
  await page.locator('.admin-quick-find-results').getByRole('button').click();
  await expect(page.getByRole('region', { name: 'Member account directory' })).toContainText(
    'Committee account',
  );
  await page.locator('.admin-quick-find > summary').click();
  await page.getByRole('searchbox', { name: 'Find a staff tool' }).fill('volunteer accounts');
  await page.locator('.admin-quick-find-results').getByRole('button').click();
  await expect(page).toHaveURL(/group=volunteers/);
  await expect(page.getByRole('region', { name: 'Member account directory' })).toContainText(
    'Volunteer account',
  );
  await page.goto('/admin?section=dashboard');
  await page
    .locator('.admin-overview')
    .getByRole('button', { name: 'Ramadan bookings', exact: true })
    .click();
  await expect(page).toHaveURL(/section=ramadan.*view=bookings/);
  await expect(page.getByRole('region', { name: 'Ramadan management' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bookings', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('delegated managers can filter permitted accounts without requesting owner-only details', async ({
  page,
}) => {
  const actor = profile(9, 'Account manager', { permissions: ['users'] });
  const evidence = await openAccounts(page, {
    actor,
    destination: '/admin?section=users&view=accounts&group=madrasah',
  });
  const directory = page.locator('.account-basic-directory');
  await expect(directory.locator('article')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Import & export', exact: true })).toHaveCount(0);
  expect(evidence.reads.some((path) => path.endsWith('/rpc/owner_account_roster'))).toBe(false);
  await page.goto('/admin?section=dashboard');
  await expect(page.getByRole('button', { name: 'Ramadan bookings', exact: true })).toHaveCount(0);
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('failed account loading does not present category totals as zero', async ({ page }) => {
  const evidence = await openAccounts(page, { failProfiles: true });
  const groups = page.getByRole('region', { name: 'Account categories' });
  await expect(groups).toContainText(/unavailable|could not be loaded/i);
  await expect(groups.getByRole('button', { name: /^Staff,/ })).not.toHaveAccessibleName(
    /0 accounts/,
  );
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});
