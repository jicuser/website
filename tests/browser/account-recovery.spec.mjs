import { test, expect } from '@playwright/test';

const user = { id: '00000000-0000-4000-8000-000000000091', email: 'student@example.org' };

async function setup(page, { signedIn = false, onRequest = () => {} } = {}) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(
    ({ signedIn, user }) => {
      sessionStorage.setItem('jic-salawat-shown', '1');
      if (signedIn)
        sessionStorage.setItem(
          'sb-127-auth-token',
          JSON.stringify({
            access_token: 'preview-jwt',
            refresh_token: 'preview-refresh',
            expires_at: Math.floor(Date.now() / 1000) + 3600,
            token_type: 'bearer',
            user,
          }),
        );
    },
    { signedIn, user },
  );
  await page.route('**/preview-api/**', async (route) => {
    onRequest(route.request());
    const path = new URL(route.request().url()).pathname;
    const data = path.endsWith('/user')
      ? user
      : path.endsWith('/get_my_profile')
        ? { ...user, display_name: 'Student', is_active: true, is_owner: false, permissions: [] }
        : path.endsWith('/recover')
          ? {}
          : path.endsWith('/get_learning_access')
            ? false
            : path.endsWith('/my_member_home')
              ? {
                  membership_kind: 'student',
                  family: [],
                  activities: [],
                  courses: [],
                  fundraisers: [],
                  invoices: { count: 0 },
                }
              : path.endsWith('/read_member_journey')
                ? { subject: 'self', data: {}, version: 0, updated_at: null }
                : [];
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
  });
  return errors;
}

test('password recovery requests the setup return path and displays a generic confirmation', async ({
  page,
}) => {
  const requests = [];
  const errors = await setup(page, {
    onRequest: (request) => {
      if (new URL(request.url()).pathname.endsWith('/recover')) requests.push(request);
    },
  });
  await page.goto('/account/recovery');
  await page.getByLabel('Email address').fill(user.email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('status')).toContainText('If an account matches that email address');
  expect(requests).toHaveLength(1);
  expect(requests[0].postDataJSON().email).toBe(user.email);
  expect(new URL(requests[0].url()).searchParams.get('redirect_to')).toBe(
    'http://127.0.0.1:4319/admin/setup',
  );
  expect(errors).toEqual([]);
});

test('a student who sets a password is sent to the member portal', async ({ page }) => {
  const errors = await setup(page, { signedIn: true });
  await page.goto('/admin/setup');
  await page.getByLabel('New password', { exact: true }).fill('a long student passphrase');
  await page.getByLabel('Confirm password', { exact: true }).fill('a long student passphrase');
  await page.getByRole('button', { name: 'Save password', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Continue to your portal' })).toHaveAttribute(
    'href',
    '/portal',
  );
  expect(errors).toEqual([]);
});

test('a disabled workspace never requests the sermon archive table', async ({ page }) => {
  test.skip(process.env.VITE_ENABLE_WORKSPACE === 'true', 'Run with the workspace disabled.');
  const requests = [];
  const errors = await setup(page, { onRequest: (request) => requests.push(request.url()) });
  await page.goto('/talks');
  await expect(
    page.getByText('The recordings and reading archive is being prepared.'),
  ).toBeVisible();
  expect(requests.some((url) => url.includes('/sermon_publications'))).toBe(false);
  expect(errors).toEqual([]);
});

test('portal login remains available while learning tools are disabled', async ({ page }) => {
  const errors = await setup(page);
  await page.goto('/portal');
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('signed-in members do not request undeployed learning tables', async ({ page }) => {
  const requests = [];
  const errors = await setup(page, {
    signedIn: true,
    onRequest: (request) => requests.push(request.url()),
  });
  await page.goto('/portal');
  const memberHome = page.getByRole('main', { name: 'My JIC member home', exact: true });
  await expect(memberHome).toBeVisible();
  await expect(
    memberHome.getByRole('heading', { name: 'Assalamu alaikum, Student.', exact: true }),
  ).toBeVisible();
  await memberHome.getByRole('button', { name: 'Account & family', exact: true }).click();
  await expect(memberHome.getByRole('combobox', { name: 'Age group', exact: true })).toBeEnabled();
  await expect(memberHome.getByRole('link', { name: 'Family learning records' })).toHaveCount(0);
  await expect(memberHome.getByRole('alert')).toHaveCount(0);
  expect(requests.some((url) => url.endsWith('/my_member_home'))).toBe(true);
  expect(requests.some((url) => url.endsWith('/read_member_journey'))).toBe(true);
  expect(requests.some((url) => url.includes('/learning_'))).toBe(false);
  await expect(page.locator('a[href="/admin"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Google is offered only when the live provider is enabled', async ({ page }) => {
  await setup(page);
  await page.route('**/auth/v1/settings', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ external: { google: true } }),
    }),
  );
  await page.goto('/portal');
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
});
