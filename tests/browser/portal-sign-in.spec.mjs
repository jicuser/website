import { test, expect } from '@playwright/test';

const accountEmail = process.env.VITE_ENABLE_ACCOUNT_EMAIL === 'true';
test.use({ screenshot: 'off' });

test('signing in from certificates returns to the selected certificate request', async ({
  page,
}) => {
  const account = '00000000-0000-4000-8000-000000000071';
  await page.route('**/preview-api/**', async (route) => {
    if (new URL(route.request().url()).pathname.endsWith('/rpc/get_my_account_access'))
      return route.fulfill({ json: { features: {}, version: 0, links: [] } });
    const path = new URL(route.request().url()).pathname;
    const data = path.endsWith('/auth/v1/token')
      ? {
          access_token: 'test-token',
          refresh_token: 'test-refresh',
          token_type: 'bearer',
          expires_in: 3600,
          user: { id: account, email: 'member@example.test' },
        }
      : path.endsWith('/get_my_profile')
        ? {
            id: account,
            is_active: true,
            is_owner: false,
            display_name: 'Example member',
            permissions: [],
          }
        : [];
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
  });
  await page.goto('/portal?next=%2Faccount%2Fcertificates%3Frequest%3Dnikah');
  await page.getByLabel('Email address', { exact: true }).fill('member@example.test');
  await page.getByLabel('Password', { exact: true }).fill('Example password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/account\/certificates\?request=nikah$/);
});

test('portal password and email-link modes use one form and never create an account', async ({
  page,
}) => {
  const otp = [];
  const password = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  await page.route('**/preview-api/**', async (route) => {
    if (new URL(route.request().url()).pathname.endsWith('/rpc/get_my_account_access'))
      return route.fulfill({ json: { features: {}, version: 0, links: [] } });
    const request = route.request();
    if (request.url().includes('/auth/v1/otp')) {
      otp.push(request.postDataJSON());
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    } else if (request.url().includes('/auth/v1/token')) {
      password.push(request.postDataJSON());
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid credentials' }),
      });
    } else {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: request.url().includes('/auth/v1/settings') ? '{"external":{"google":false}}' : '[]',
      });
    }
  });
  await page.goto('/portal');
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
  const form = page.getByRole('form', { name: 'Portal sign in' });
  await expect(form).toHaveCount(1);
  await expect(page.locator('form form')).toHaveCount(0);
  await page.getByLabel('Email address', { exact: true }).fill('parent@example.test');
  if (accountEmail) {
    await page.getByRole('button', { name: 'Email sign-in link', exact: true }).click();
    await expect(page.locator('input[name="password"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'If this email has an eligible account' }),
    ).toBeVisible();
    expect(otp).toHaveLength(1);
    expect(otp[0].create_user).toBe(false);
    expect(otp[0].email).toBe('parent@example.test');
    expect(password).toHaveLength(0);
    await page.getByRole('button', { name: 'Password', exact: true }).click();
  } else {
    await expect(page.getByRole('button', { name: 'Email sign-in link', exact: true })).toHaveCount(
      0,
    );
  }
  await page.getByLabel('Password', { exact: true }).fill('wrong-password');
  await form.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Sign-in failed');
  expect(password).toHaveLength(1);
  expect(otp).toHaveLength(accountEmail ? 1 : 0);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)).toBe(
    false,
  );
});

for (const theme of ['light', 'dark']) {
  test(`member signs in to a personal home in ${theme} mode`, async ({ page }, testInfo) => {
    const id = '00000000-0000-4000-8000-000000000072';
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript((theme) => localStorage.setItem('jic-theme', theme), theme);
    await page.route('**/preview-api/**', async (route) => {
      if (new URL(route.request().url()).pathname.endsWith('/rpc/get_my_account_access'))
        return route.fulfill({ json: { features: {}, version: 0, links: [] } });
      const path = new URL(route.request().url()).pathname;
      const data = path.endsWith('/auth/v1/token')
        ? {
            access_token: 'test-token',
            refresh_token: 'test-refresh',
            token_type: 'bearer',
            expires_in: 3600,
            user: { id, email: 'member@example.test' },
          }
        : path.endsWith('/get_my_profile')
          ? {
              id,
              is_active: true,
              is_owner: false,
              display_name: 'Example member',
              permissions: [],
              staff_kinds: [],
            }
          : path.endsWith('/my_member_home')
            ? {
                membership_kind: 'member',
                family: [],
                activities: [],
                courses: [],
                fundraisers: [],
                invoices: { count: 0 },
              }
            : path.endsWith('/read_member_journey')
              ? { data: {}, version: 0, updated_at: null }
              : [];
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
    });
    await page.goto('/portal');
    await page.getByLabel('Email address', { exact: true }).fill('member@example.test');
    await page.getByLabel('Password', { exact: true }).fill('Example password');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Assalamu alaikum, Example.', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('main', { name: 'My JIC member home', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.getByRole('link', { name: 'My JIC', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('link', { name: 'Website Admin', exact: true })).toHaveCount(0);
    const navigation = page.getByRole('navigation', { name: 'Member area', exact: true });
    await expect(navigation.getByRole('button', { name: 'Today', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('combobox', { name: 'Profile', exact: true })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: testInfo.outputPath(`member-home-${theme}.png`),
      fullPage: true,
    });
    await navigation.getByRole('button', { name: 'Account & family', exact: true }).click();
    await expect(page).toHaveURL(/\/portal\?view=account$/);
    await expect(
      navigation.getByRole('button', { name: 'Account & family', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(
      page.getByRole('link', { name: 'Invoices & payments', exact: true }),
    ).toHaveAttribute('href', '/account/invoices');
    await expect(page.getByRole('link', { name: /My certificates/ })).toHaveAttribute(
      'href',
      '/account/certificates',
    );
    await expect(page.getByRole('link', { name: 'Change password', exact: true })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.getByRole('link', { name: /My certificates/ }).click();
    await page.getByRole('link', { name: 'My account', exact: true }).click();
    await expect(page.getByRole('main', { name: 'My JIC member home', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Today', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(errors).toEqual([]);
  });
}

for (const width of [320, 390]) {
  test(`portal sign-in has compact ordered help and separate account creation at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
    await page.route('**/*', (route) =>
      ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
        ? route.continue()
        : route.abort(),
    );
    await page.route('**/preview-api/**', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: route.request().url().includes('/auth/v1/settings')
          ? '{"external":{"google":false}}'
          : '[]',
      }),
    );
    await page.goto('/portal');
    const signIn = page.locator('.portal-signin');
    const help = page.getByRole('complementary', { name: 'About your portal' });
    await expect(signIn).toBeVisible();
    await expect(signIn.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
    const bounds = await signIn.boundingBox();
    expect(bounds.height).toBeLessThan(670);
    expect((await help.boundingBox()).y).toBeGreaterThan(bounds.y + bounds.height);
    const createChoice = signIn.getByRole('button', { name: 'Request an account', exact: true });
    await expect(createChoice).toBeVisible();
    expect((await createChoice.boundingBox()).y).toBeGreaterThan(
      (await signIn.getByRole('button', { name: 'Sign in', exact: true }).boundingBox()).y,
    );
    const passwordInput = signIn.getByLabel('Password', { exact: true });
    await passwordInput.fill('synthetic password');
    await signIn.getByRole('button', { name: 'Show password', exact: true }).click();
    await expect(passwordInput).toHaveAttribute('type', 'text');
    await signIn.getByRole('button', { name: 'Hide password', exact: true }).click();
    await expect(passwordInput).toHaveAttribute('type', 'password');
    await expect(passwordInput).toHaveValue('synthetic password');
    const controlHeights = await signIn
      .locator('button, input, .portal-signin-help a')
      .evaluateAll((controls) => controls.map((control) => control.getBoundingClientRect().height));
    expect(Math.min(...controlHeights)).toBeGreaterThanOrEqual(44);
    const labelSizes = await signIn
      .locator('.workspace-field > span')
      .evaluateAll((labels) => labels.map((label) => parseFloat(getComputedStyle(label).fontSize)));
    expect(Math.min(...labelSizes)).toBeGreaterThanOrEqual(14);
    const inputSizes = await signIn
      .locator('.workspace-field input')
      .evaluateAll((inputs) => inputs.map((input) => parseFloat(getComputedStyle(input).fontSize)));
    expect(Math.min(...inputSizes)).toBeGreaterThanOrEqual(16);
    await expect(
      page.getByText('Family and learning records are not currently available here.'),
    ).toHaveCount(0);
    await expect(page.getByText(/Google sign-in is not connected/)).toHaveCount(0);
    if (accountEmail) {
      const password = await page
        .getByRole('button', { name: 'Password', exact: true })
        .boundingBox();
      const emailLink = await page
        .getByRole('button', { name: 'Email sign-in link', exact: true })
        .boundingBox();
      expect(Math.abs(password.y - emailLink.y)).toBeLessThan(1);
    } else {
      await expect(
        page.getByRole('button', { name: 'Email sign-in link', exact: true }),
      ).toHaveCount(0);
    }
    for (const theme of ['light', 'dark']) {
      await page.evaluate((mode) => {
        document.documentElement.dataset.theme = mode;
        document.documentElement.classList.toggle('dark', mode === 'dark');
      }, theme);
      await page.getByRole('button', { name: 'Request an account', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: 'Request a JIC account', exact: true }),
      ).toBeVisible();
      await expect(page.getByLabel('Your name', { exact: true })).toBeVisible();
      await expect(page.locator('input[name="password"]')).toHaveCount(0);
      await page.getByRole('button', { name: 'Back to sign in', exact: true }).click();
      await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    expect(errors).toEqual([]);
  });
}

test('account requests preserve details after failure and never create an Auth user', async ({
  page,
}) => {
  const attempts = [];
  const authWrites = [];
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  await page.route('**/preview-api/**', async (route) => {
    if (new URL(route.request().url()).pathname.endsWith('/rpc/get_my_account_access'))
      return route.fulfill({ json: { features: {}, version: 0, links: [] } });
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.includes('/auth/v1/') && request.method() !== 'GET')
      authWrites.push(url.pathname);
    if (url.pathname.endsWith('/functions/v1/request-access')) {
      attempts.push(request.postDataJSON());
      await route.fulfill({
        status: attempts.length === 1 ? 503 : 200,
        contentType: 'application/json',
        body: attempts.length === 1 ? '{"error":"Request could not be saved"}' : '{"ok":true}',
      });
      return;
    }
    await route.fulfill({
      contentType: 'application/json',
      body: url.pathname.endsWith('/auth/v1/settings')
        ? '{"external":{"google":false},"disable_signup":true}'
        : '[]',
    });
  });
  await page.goto('/portal?mode=create');
  const form = page.getByRole('form', { name: 'Request a JIC account', exact: true });
  await expect(form).toBeVisible();
  await form.getByLabel('Your name', { exact: true }).fill('New member');
  await form.getByLabel('Email address', { exact: true }).fill('new@example.test');
  await form.getByText('Connection to JIC', { exact: false }).first().click();
  await form.getByRole('checkbox', { name: 'Teacher', exact: true }).check();
  await form.getByRole('checkbox', { name: 'Student', exact: true }).check();
  await form.getByLabel('Age group (optional)', { exact: true }).selectOption('adult');
  await form.getByLabel('Contact number (optional)', { exact: true }).fill('07700 900123');
  await form.getByRole('checkbox', { name: /I agree that JIC/ }).check();
  await form.getByRole('button', { name: 'Send account request', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('request could not be saved');
  await expect(form.getByLabel('Your name', { exact: true })).toHaveValue('New member');
  await expect(form.getByLabel('Email address', { exact: true })).toHaveValue('new@example.test');
  await form.getByRole('button', { name: 'Send account request', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Your request is with the JIC team' }),
  ).toBeVisible();
  await expect(page.getByRole('main', { name: 'My JIC member home', exact: true })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(attempts).toHaveLength(2);
  for (const attempt of attempts) {
    expect(attempt.display_name).toBe('New member');
    expect(attempt.requested_role).toBe('member');
    expect(attempt.message).toContain('Connection to JIC: Teacher, Student');
    expect(attempt.message).toContain('Age group: 18 or over');
    expect(attempt.message).toContain('Contact number: 07700 900123');
    expect(attempt.email).toBe('new@example.test');
    expect(attempt.consent).toBe(true);
    expect(attempt.permissions).toBeUndefined();
    expect(attempt.is_owner).toBeUndefined();
  }
  expect(authWrites).toEqual([]);
});

test('first-time setup returns a signed-out Fajr visitor to attendance', async ({ page }) => {
  const user = { id: '00000000-0000-4000-8000-000000000073', email: 'family@example.invalid' };
  const code = 'synthetic-in-person-code';
  const password = 'Local-family-passphrase-2030';
  const exchanged = [];
  const updates = [];
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  await page.route('**/preview-api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/auth/v1/verify')) {
      exchanged.push(request.postDataJSON());
      return route.fulfill({
        json: {
          access_token: 'fixture-access',
          refresh_token: 'fixture-refresh',
          token_type: 'bearer',
          expires_in: 3600,
          user,
        },
      });
    }
    if (path.endsWith('/auth/v1/user')) {
      if (request.method() === 'PUT') updates.push(request.postDataJSON());
      return route.fulfill({ json: user });
    }
    if (path.endsWith('/get_my_profile'))
      return route.fulfill({ json: { ...user, is_active: true, permissions: [] } });
    if (path.endsWith('/get_my_account_access'))
      return route.fulfill({ json: { features: {}, version: 0, links: [] } });
    if (path.endsWith('/read_fajr_attendance'))
      return route.fulfill({ json: { profiles: [], seasons: [], sessions: [], attendance: [] } });
    return route.fulfill({ json: [] });
  });
  await page.goto('/fajr-club#fajr-attendance');
  await page.locator('#fajr-attendance').getByRole('link', { name: 'Sign in' }).click();
  await page.getByRole('link', { name: 'First-time setup code' }).click();
  expect(new URL(page.url()).searchParams.get('next')).toBe('/fajr-club#fajr-attendance');
  await page.getByLabel('Temporary setup code').fill(code);
  await page.getByRole('button', { name: 'Continue setup', exact: true }).click();
  await page.getByLabel('New password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Save password', exact: true }).click();
  await page.getByRole('link', { name: 'Continue to Fajr attendance' }).click();
  await expect(page).toHaveURL(/\/fajr-club#fajr-attendance$/);
  const attendance = page.locator('#fajr-attendance');
  await expect(attendance).toBeVisible();
  await expect(attendance.getByText('Sign in to collect your badges.')).toHaveCount(0);
  expect(exchanged).toEqual([expect.objectContaining({ token_hash: code, type: 'invite' })]);
  expect(updates).toEqual([{ password }]);
});
