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
  const accountRows = structuredClone(people);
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
    else if (path.endsWith('/rpc/get_my_account_access'))
      data = { features: {}, version: 0, links: [] };
    else if (path.endsWith('/rpc/get_account_access'))
      data = {
        features: {},
        version: 0,
        links: [],
        student_links: [],
        can_manage_learning_links: actor.is_owner,
      };
    else if (path.endsWith('/profiles')) {
      if (failProfiles)
        return route.fulfill({ status: 503, json: { message: 'Accounts unavailable.' } });
      data = accountRows;
    } else if (path.endsWith('/rpc/owner_account_roster')) {
      data = accountRows.map(({ staff_kinds, permissions, ...row }) => ({
        ...row,
        email: `person-${row.id.slice(-1)}@example.invalid`,
      }));
    } else if (path.endsWith('/rpc/update_account_roster')) {
      const body = request.postDataJSON();
      writes.push({ action: 'update_account_roster', ...body });
      for (const update of body.p_rows) {
        const row = accountRows.find((item) => item.id === update.id);
        if (!row || row.roster_version !== update.version)
          return route.fulfill({ status: 409, json: { message: 'Account changed after export.' } });
        Object.assign(row, {
          display_name: update.display_name,
          member_kind: update.member_kind,
          roster_version: row.roster_version + 1,
        });
      }
      data = body.p_rows.length;
    } else if (path.endsWith('/functions/v1/manage-user')) {
      const body = request.postDataJSON();
      if (body.action === 'list_access_requests')
        data = { ok: true, requests: [], count: 0, offset: 0, limit: 25, has_more: false };
      else {
        writes.push(body);
        if (body.action === 'set_permissions') {
          const row = accountRows.find((item) => item.id === body.user_id);
          Object.assign(row, {
            permissions: body.permissions,
            staff_kinds: body.staff_kinds,
            roster_version: row.roster_version + 1,
          });
        }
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
  await page.getByLabel('Username or email address').fill('staff@example.invalid');
  await page.getByLabel('Password', { exact: true }).fill('Local testing passphrase');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.locator('.admin-toolbar')).toBeVisible();
  await page.goto(destination || '/admin?section=users');
  return { writes, reads, errors, accountRows };
}

for (const width of [320, 1280]) {
  test(`one account directory filters names and protects a person edit at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const evidence = await openAccounts(page);
    const directory = page.getByRole('region', { name: 'Account directory', exact: true });
    const names = directory.getByRole('list', { name: 'Account names' });
    await expect(names.getByRole('button')).toHaveCount(8);
    await expect(page.locator('.account-category-overview, .account-admin-tabs')).toHaveCount(0);
    await expect(directory).not.toContainText('@example.invalid');
    expect(evidence.reads.some((path) => path.endsWith('/rpc/owner_account_roster'))).toBe(false);
    await directory
      .getByRole('combobox', { name: 'Account type', exact: true })
      .selectOption('volunteers');
    await expect(names.getByRole('button')).toHaveText(['Volunteer account']);
    await directory
      .getByRole('combobox', { name: 'Account type', exact: true })
      .selectOption('madrasah');
    await expect(names.getByRole('button')).toHaveText([
      'Guardian account',
      'Student account',
      'Teacher account',
    ]);
    await directory
      .getByRole('combobox', { name: 'Account type', exact: true })
      .selectOption('committee');
    await names.getByRole('button', { name: 'Committee account', exact: true }).click();
    let person = page.getByRole('region', { name: 'Account for Committee account', exact: true });
    await expect(
      person.getByRole('heading', { name: 'Committee account', exact: true }),
    ).toBeFocused();
    await expect(directory).toHaveCount(0);
    await person.getByRole('button', { name: 'Back to accounts', exact: true }).click();
    await expect(
      directory.getByRole('combobox', { name: 'Account type', exact: true }),
    ).toHaveValue('committee');
    await expect(
      names.getByRole('button', { name: 'Committee account', exact: true }),
    ).toBeFocused();
    await directory
      .getByRole('combobox', { name: 'Account type', exact: true })
      .selectOption('volunteers');
    await names.getByRole('button', { name: 'Volunteer account', exact: true }).click();
    person = page.getByRole('region', { name: 'Account for Volunteer account', exact: true });
    await person.locator('.account-details-section > summary').click();
    await person.getByLabel('Name', { exact: true }).fill('Unsaved volunteer');
    await expect(
      person.getByRole('button', { name: 'Back to accounts', exact: true }),
    ).toBeDisabled();
    await expect(person.getByLabel('Name', { exact: true })).toHaveValue('Unsaved volunteer');
    await person.getByRole('button', { name: 'Cancel detail changes', exact: true }).click();
    await person.getByRole('button', { name: 'Back to accounts', exact: true }).click();
    await expect(
      names.getByRole('button', { name: 'Volunteer account', exact: true }),
    ).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(evidence.writes).toEqual([]);
    expect(evidence.errors).toEqual([]);
  });
}

test('staff home opens the single Accounts directory and tool search retains account filters', async ({
  page,
}) => {
  const evidence = await openAccounts(page, { destination: '/admin?section=dashboard' });
  await page
    .locator('.admin-area-tiles')
    .getByRole('button', { name: 'People & accounts', exact: true })
    .click();
  await page
    .locator('.admin-tool-list')
    .getByRole('button', { name: 'Accounts', exact: true })
    .click();
  const directory = page.getByRole('region', { name: 'Account directory', exact: true });
  await expect(
    directory.getByRole('list', { name: 'Account names' }).getByRole('button'),
  ).toHaveCount(8);
  await directory
    .getByRole('combobox', { name: 'Account type', exact: true })
    .selectOption('volunteers');
  await expect(directory.getByRole('list', { name: 'Account names' })).toHaveText(
    'Volunteer account',
  );
  await page.locator('.admin-quick-find > summary').click();
  await page.getByRole('searchbox', { name: 'Find a staff tool' }).fill('committee accounts');
  await page.locator('.admin-quick-find-results').getByRole('button').click();
  await expect(page).toHaveURL(/section=users.*view=accounts.*group=committee/);
  await expect(directory.getByRole('list', { name: 'Account names' })).toHaveText(
    'Committee account',
  );
  // Returning to the same deep-link task resets only a clean, local directory filter.
  await directory
    .getByRole('combobox', { name: 'Account type', exact: true })
    .selectOption('volunteers');
  await page.locator('.admin-quick-find > summary').click();
  await page.getByRole('searchbox', { name: 'Find a staff tool' }).fill('committee accounts');
  await page.locator('.admin-quick-find-results').getByRole('button').click();
  await expect(directory.getByRole('list', { name: 'Account names' })).toHaveText(
    'Committee account',
  );
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('delegated managers use the same directory without reading private owner-only details', async ({
  page,
}) => {
  const actor = profile(9, 'Account manager', { permissions: ['users'] });
  const evidence = await openAccounts(page, {
    actor,
    destination: '/admin?section=users&view=accounts&group=madrasah',
  });
  const directory = page.getByRole('region', { name: 'Account directory', exact: true });
  await expect(
    directory.getByRole('list', { name: 'Account names' }).getByRole('button'),
  ).toHaveCount(3);
  await directory.getByRole('button', { name: 'Student account', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Account details', exact: true })).toHaveCount(0);
  expect(evidence.reads.some((path) => path.endsWith('/rpc/owner_account_roster'))).toBe(false);
  await page.getByRole('button', { name: 'Back to accounts', exact: true }).click();
  await page.locator('.account-more-actions > summary').click();
  await expect(page.getByRole('button', { name: 'Import & export', exact: true })).toHaveCount(0);
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('name and status filters combine without changing account access', async ({ page }) => {
  const evidence = await openAccounts(page, { destination: '/admin?section=users&view=access' });
  const directory = page.getByRole('region', { name: 'Account directory', exact: true });
  await directory.getByLabel('Find an account', { exact: true }).fill('teacher');
  await expect(directory.getByRole('list', { name: 'Account names' })).toHaveText(
    'Teacher account',
  );
  await directory
    .getByRole('combobox', { name: 'Account status', exact: true })
    .selectOption('disabled');
  await expect(directory).toContainText('No accounts match these filters.');
  await directory
    .getByRole('combobox', { name: 'Account status', exact: true })
    .selectOption('enabled');
  await expect(directory.getByRole('list', { name: 'Account names' })).toHaveText(
    'Teacher account',
  );
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('failed account loading shows an error without a false zero or stale names', async ({
  page,
}) => {
  const evidence = await openAccounts(page, { failProfiles: true });
  const directory = page.getByRole('region', { name: 'Account directory', exact: true });
  await expect(directory.getByRole('alert')).toContainText('Accounts could not be loaded.');
  await expect(directory.getByRole('list', { name: 'Account names' })).toHaveCount(0);
  await expect(directory).not.toContainText('0 of 0 accounts');
  expect(evidence.writes).toEqual([]);
  expect(evidence.errors).toEqual([]);
});

test('save all keeps a name edit when the same account access change advances its version', async ({
  page,
}) => {
  const evidence = await openAccounts(page);
  await page
    .getByRole('list', { name: 'Account names' })
    .getByRole('button', { name: 'Volunteer account', exact: true })
    .click();
  const person = page.locator('.account-person-workspace');
  await person.locator('.account-details-section > summary').click();
  await person.getByLabel('Name', { exact: true }).fill('Volunteer renamed');
  await person.locator('.account-staff-tools > summary').click();
  await person
    .locator('.admin-permission-group > summary')
    .filter({ hasText: 'Prayer times' })
    .click();
  await person.getByLabel('Prayer timetable', { exact: true }).check();
  await expect(
    page.locator('.admin-toolbar').getByRole('button', { name: 'Save all changes', exact: true }),
  ).toBeEnabled();
  expect(evidence.writes).toEqual([]);
  await page
    .locator('.admin-toolbar')
    .getByRole('button', { name: 'Save all changes', exact: true })
    .click();
  await expect(
    person.getByRole('heading', { name: 'Volunteer renamed', exact: true }),
  ).toBeVisible();
  await expect(person.getByRole('button', { name: 'Back to accounts', exact: true })).toBeEnabled();
  expect(evidence.writes.map((entry) => entry.action)).toEqual([
    'set_permissions',
    'update_account_roster',
  ]);
  expect(evidence.writes[1].p_rows).toEqual([
    { id: id(3), version: 2, display_name: 'Volunteer renamed', member_kind: 'volunteer' },
  ]);
  expect(evidence.accountRows.find((row) => row.id === id(3))).toMatchObject({
    display_name: 'Volunteer renamed',
    permissions: ['prayer_times'],
    roster_version: 3,
  });
  expect(evidence.errors).toEqual([]);
});
