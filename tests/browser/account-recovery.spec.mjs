import { test, expect } from '@playwright/test';

const user = { id: '00000000-0000-4000-8000-000000000091', email: 'student@example.org' };
const administrator = {
  id: '00000000-0000-4000-8000-000000000092',
  email: 'administrator@example.org',
};
const inviteToken = 'private_invitation_fixture_token_20261130';

function sessionFor(account) {
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return {
    access_token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: account.id, exp: expires })}.test`,
    refresh_token: 'preview-refresh',
    expires_at: expires,
    expires_in: 3600,
    token_type: 'bearer',
    user: account,
  };
}

async function setup(
  page,
  {
    signedIn = false,
    sessionUser = user,
    invitationUser = user,
    freshIdentity = null,
    failIdentityOnce = false,
    verificationError = false,
    beforeIdentityCheck = async () => {},
    onRequest = () => {},
  } = {},
) {
  const errors = [];
  let invitationAccepted = false;
  let identityFailureSent = false;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(
    ({ signedIn, session }) => {
      sessionStorage.setItem('jic-salawat-shown', '1');
      if (signedIn) sessionStorage.setItem('sb-127-auth-token', JSON.stringify(session));
    },
    { signedIn, session: sessionFor(sessionUser) },
  );
  await page.route('**/preview-api/**', async (route) => {
    if (new URL(route.request().url()).pathname.endsWith('/rpc/get_my_account_access'))
      return route.fulfill({ json: { features: {}, version: 0, links: [] } });
    onRequest(route.request());
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/verify')) {
      if (verificationError) {
        await route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({ code: 'otp_expired', msg: 'The invitation has expired.' }),
        });
      } else {
        invitationAccepted = true;
        await route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify(sessionFor(invitationUser)),
        });
      }
      return;
    }
    if (path.endsWith('/user') && route.request().method() === 'GET') await beforeIdentityCheck();
    if (
      invitationAccepted &&
      failIdentityOnce &&
      !identityFailureSent &&
      path.endsWith('/user') &&
      route.request().method() === 'GET'
    ) {
      identityFailureSent = true;
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'The identity check is temporarily unavailable.' }),
      });
      return;
    }
    const activeUser = invitationAccepted ? (freshIdentity ?? invitationUser) : sessionUser;
    const data = path.endsWith('/user')
      ? activeUser
      : path.endsWith('/get_my_profile')
        ? {
            ...activeUser,
            display_name: activeUser.id === administrator.id ? 'Administrator' : 'Student',
            is_active: true,
            is_owner: activeUser.id === administrator.id,
            permissions: [],
          }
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

for (const signedIn of [false, true]) {
  for (const route of [
    '/admin/setup',
    '/admin/setup?mode=change',
    '/admin/setup?mode=code',
    `/admin/setup#invite_token=${inviteToken}`,
  ]) {
    test(`retired setup route ${route.includes('#') ? 'invitation' : route} offers admin help without credential mutations (${signedIn ? 'signed in' : 'signed out'})`, async ({
      page,
    }) => {
      const requests = [];
      const errors = await setup(page, {
        signedIn,
        onRequest: (request) => requests.push(request),
      });
      await page.goto(route);
      await expect(page).toHaveURL(/\/account\/recovery$/);
      await expect(page.getByRole('heading', { name: 'Account help', exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: 'My JIC sign in', exact: true })).toHaveAttribute(
        'href',
        '/portal',
      );
      await expect(page.locator('input[type="password"]')).toHaveCount(0);
      expect(
        requests.filter(
          (request) => request.url().includes('/auth/v1/') && request.method() !== 'GET',
        ),
      ).toEqual([]);
      expect(await page.content()).not.toContain(inviteToken);
      expect(errors).toEqual([]);
    });
  }
}

test('account help has one sign-in destination and delegates credential changes to JIC', async ({
  page,
}) => {
  const requests = [];
  const errors = await setup(page, { onRequest: (request) => requests.push(request) });
  await page.goto('/account/recovery');
  await expect(page.getByRole('link', { name: 'Contact the JIC office' })).toHaveAttribute(
    'href',
    '/contact',
  );
  await expect(page.getByRole('link', { name: /sign in/i })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /reset|password/i })).toHaveCount(0);
  expect(requests.filter((request) => request.url().includes('/recover'))).toEqual([]);
  expect(errors).toEqual([]);
});

test('old staff-login bookmarks reach the shared My JIC form', async ({ page }) => {
  const errors = await setup(page);
  await page.goto('/admin/login');
  await expect(page).toHaveURL(/\/portal\?adminNext=%2Fadmin$/);
  await expect(page.getByRole('form', { name: 'Portal sign in' })).toHaveCount(1);
  await expect(page.getByLabel('Username or email address', { exact: true })).toBeVisible();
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

test('the shared login keeps one credential form even when another provider is enabled', async ({
  page,
}) => {
  await setup(page);
  await page.route('**/auth/v1/settings', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ external: { google: true } }),
    }),
  );
  await page.goto('/portal');
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toHaveCount(0);
});
