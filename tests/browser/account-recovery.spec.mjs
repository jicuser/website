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

function invitationCalls(requests) {
  return requests.filter((request) => new URL(request.url()).pathname.endsWith('/verify'));
}

async function expectInviteCredentialCleared(page, token, requests) {
  await expect(page).toHaveURL(/\/admin\/setup$/);
  expect(await page.content()).not.toContain(token);
  expect(
    await page.evaluate((credential) => {
      const stored = [...Object.values(localStorage), ...Object.values(sessionStorage)].join('\n');
      return stored.includes(credential);
    }, token),
  ).toBe(false);
  expect(requests.some((request) => request.url().includes(token))).toBe(false);
}

for (const signedIn of [false, true]) {
  test(`opening an invitation is read-only and does not use ${signedIn ? 'the administrator session' : 'an absent session'}`, async ({
    page,
  }) => {
    const requests = [];
    const errors = await setup(page, {
      signedIn,
      sessionUser: administrator,
      onRequest: (request) => requests.push(request),
    });
    await page.goto(`/admin/setup#invite_token=${inviteToken}`);
    await expect(
      page.getByRole('button', { name: 'Accept invitation', exact: true }),
    ).toBeEnabled();
    await expect(page.getByLabel('New password', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Save password', exact: true })).toHaveCount(0);
    expect(invitationCalls(requests)).toEqual([]);
    await expectInviteCredentialCleared(page, inviteToken, requests);
    expect(errors).toEqual([]);
  });
}

test('one explicit acceptance verifies the invited identity before allowing its password to be set', async ({
  page,
}) => {
  const requests = [];
  const errors = await setup(page, {
    signedIn: true,
    sessionUser: administrator,
    onRequest: (request) => requests.push(request),
  });
  await page.goto(`/admin/setup#invite_token=${inviteToken}`);
  await expect(page.getByRole('button', { name: 'Accept invitation', exact: true })).toBeEnabled();
  expect(invitationCalls(requests)).toEqual([]);
  await page.getByRole('button', { name: 'Accept invitation', exact: true }).click();
  await expect(page.getByLabel('New password', { exact: true })).toBeVisible();
  await expect(page.locator('.admin-login-form')).toContainText(user.email);
  await expect(page.locator('.admin-login-form')).not.toContainText(administrator.email);
  const calls = invitationCalls(requests);
  expect(calls).toHaveLength(1);
  expect(calls[0].method()).toBe('POST');
  const body = calls[0].postDataJSON();
  expect(body).toMatchObject({ token_hash: inviteToken, type: 'invite' });
  expect(
    Object.keys(body)
      .filter((key) => key !== 'gotrue_meta_security')
      .sort(),
  ).toEqual(['token_hash', 'type']);
  expect(
    requests
      .slice(requests.indexOf(calls[0]) + 1)
      .some(
        (request) =>
          request.method() === 'GET' && new URL(request.url()).pathname.endsWith('/auth/v1/user'),
      ),
  ).toBe(true);
  await expectInviteCredentialCleared(page, inviteToken, requests);
  await page.getByLabel('New password', { exact: true }).fill('a long invited passphrase');
  await page.getByLabel('Confirm password', { exact: true }).fill('a long invited passphrase');
  await page.getByRole('button', { name: 'Save password', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Continue to your portal' })).toHaveAttribute(
    'href',
    '/portal',
  );
  expect(invitationCalls(requests)).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('a malformed invitation never falls back to an existing administrator session', async ({
  page,
}) => {
  const requests = [];
  const errors = await setup(page, {
    signedIn: true,
    sessionUser: administrator,
    onRequest: (request) => requests.push(request),
  });
  await page.goto(`/admin/setup#invite_token=${inviteToken}&type=invite`);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Accept invitation', exact: true })).toHaveCount(0);
  await expect(page.getByLabel('New password', { exact: true })).toHaveCount(0);
  expect(invitationCalls(requests)).toEqual([]);
  await expectInviteCredentialCleared(page, inviteToken, requests);
  expect(errors).toEqual([]);
});

test('an accepted invitation retries a transient identity check without consuming its link again', async ({
  page,
}) => {
  const requests = [];
  const errors = await setup(page, {
    signedIn: true,
    sessionUser: administrator,
    failIdentityOnce: true,
    onRequest: (request) => requests.push(request),
  });
  await page.goto(`/admin/setup#invite_token=${inviteToken}`);
  await page.getByRole('button', { name: 'Accept invitation', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Your invitation was accepted, but your account could not be checked.',
  );
  await expect(page.getByLabel('New password', { exact: true })).toHaveCount(0);
  expect(invitationCalls(requests)).toHaveLength(1);
  const firstIdentityChecks = requests.filter(
    (request) =>
      request.method() === 'GET' && new URL(request.url()).pathname.endsWith('/auth/v1/user'),
  ).length;
  expect(firstIdentityChecks).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Continue setup', exact: true }).click();
  await expect(page.getByLabel('New password', { exact: true })).toBeVisible();
  await expect(page.locator('.admin-login-form')).toContainText(user.email);
  await expect(page.locator('.admin-login-form')).not.toContainText(administrator.email);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(invitationCalls(requests)).toHaveLength(1);
  expect(
    requests.filter(
      (request) =>
        request.method() === 'GET' && new URL(request.url()).pathname.endsWith('/auth/v1/user'),
    ),
  ).toHaveLength(firstIdentityChecks + 1);
  await expectInviteCredentialCleared(page, inviteToken, requests);
  expect(errors).toEqual([]);
});

test('an expired invitation cannot unlock a password form through the current administrator session', async ({
  page,
}) => {
  const requests = [];
  const errors = await setup(page, {
    signedIn: true,
    sessionUser: administrator,
    verificationError: true,
    onRequest: (request) => requests.push(request),
  });
  await page.goto(`/admin/setup#invite_token=${inviteToken}`);
  await page.getByRole('button', { name: 'Accept invitation', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('New password', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save password', exact: true })).toHaveCount(0);
  expect(invitationCalls(requests)).toHaveLength(1);
  expect(requests.some((request) => request.method() === 'PUT')).toBe(false);
  await expectInviteCredentialCleared(page, inviteToken, requests);
  expect(errors).toEqual([]);
});

test('the freshly verified account must match the invitation response before a password can be entered', async ({
  page,
}) => {
  const requests = [];
  const errors = await setup(page, {
    signedIn: true,
    sessionUser: administrator,
    invitationUser: user,
    freshIdentity: administrator,
    onRequest: (request) => requests.push(request),
  });
  await page.goto(`/admin/setup#invite_token=${inviteToken}`);
  await page.getByRole('button', { name: 'Accept invitation', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('New password', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Continue setup', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('New password', { exact: true })).toHaveCount(0);
  expect(invitationCalls(requests)).toHaveLength(1);
  expect(requests.some((request) => request.method() === 'PUT')).toBe(false);
  await expectInviteCredentialCleared(page, inviteToken, requests);
  expect(errors).toEqual([]);
});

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
  if (process.env.VITE_ENABLE_ACCOUNT_EMAIL !== 'true') {
    await expect(page.getByRole('link', { name: 'Contact the JIC office' })).toHaveAttribute(
      'href',
      '/contact',
    );
    await expect(page.getByRole('button', { name: 'Send reset link' })).toHaveCount(0);
    expect(requests).toHaveLength(0);
    expect(errors).toEqual([]);
    return;
  }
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

test('leaving setup while its identity check is pending prevents a later password update', async ({
  page,
}) => {
  const requests = [];
  let holdIdentity = false;
  let identityHeld;
  let releaseIdentity;
  const held = new Promise((resolve) => {
    identityHeld = resolve;
  });
  const gate = new Promise((resolve) => {
    releaseIdentity = resolve;
  });
  const errors = await setup(page, {
    signedIn: true,
    beforeIdentityCheck: async () => {
      if (holdIdentity) {
        identityHeld();
        await gate;
      }
    },
    onRequest: (request) => requests.push(request),
  });
  await page.goto('/admin/setup');
  await page.getByLabel('New password', { exact: true }).fill('a long pending passphrase');
  await page.getByLabel('Confirm password', { exact: true }).fill('a long pending passphrase');
  holdIdentity = true;
  const identityResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      new URL(response.url()).pathname.endsWith('/auth/v1/user'),
  );
  await page.getByRole('button', { name: 'Save password', exact: true }).click();
  await held;
  await page.getByRole('link', { name: 'Website', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:4319/');
  releaseIdentity();
  await (await identityResponse).finished();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  expect(
    requests.filter(
      (request) =>
        request.method() === 'PUT' && new URL(request.url()).pathname.endsWith('/auth/v1/user'),
    ),
  ).toEqual([]);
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
