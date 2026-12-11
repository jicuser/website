import { test, expect } from '@playwright/test';
import { sitewideFixture, staffId } from './helpers/sitewideFixture.mjs';

const clubName = 'Rijāl ul-Fajr';
const savedQuran = { personal: { activeDays: 30, plans: { 30: [1, 2] } } };
const noLearningHome = {
  membership_kind: 'member',
  family: [],
  activities: [],
  courses: [],
  fundraisers: [],
  invoices: { count: 0 },
};

async function childFixture(page, { failSave = false, destination = '/portal' } = {}) {
  await page.clock.setFixedTime(new Date('2026-12-10T05:00:00Z'));
  const state = await sitewideFixture(page, {
    signedIn: true,
    owner: false,
    tables: {
      get_my_profile: {
        id: staffId,
        display_name: 'Example child',
        is_owner: false,
        is_active: true,
        permissions: [],
        staff_kinds: [],
        member_kind: 'member',
      },
      my_member_home: noLearningHome,
      get_learning_access: false,
    },
  });
  Object.assign(state, {
    failSave,
    reads: [],
    progressWrites: [],
    progress: {
      subject: 'self',
      data: { preferences: { ageBand: 'child' }, quran: savedQuran },
      version: 3,
      updated_at: null,
    },
  });
  await page.addInitScript(() => {
    if (window !== window.top || !['127.0.0.1', 'localhost'].includes(location.hostname)) return;
    // A shared browser's former guest progress must not become this child's account record.
    localStorage.setItem(
      'jic.fajr-club.progress.v1',
      JSON.stringify({
        version: 1,
        goal: 14,
        days: ['2026-12-01', '2026-12-02'],
        lessons: ['dawn'],
      }),
    );
  });
  await page.route('**/preview-api/rest/v1/rpc/*', async (route) => {
    const request = route.request();
    const rpc = new URL(request.url()).pathname.split('/').at(-1);
    if (rpc === 'read_fajr_attendance')
      return route.fulfill({
        json: {
          display_name: 'Example child',
          profiles: [{ id: 'self', display_name: 'Example child' }],
          seasons: [],
          sessions: [],
          attendance: [],
        },
      });
    if (!['read_member_journey', 'save_member_journey'].includes(rpc)) return route.fallback();
    const body = request.postDataJSON();
    if (rpc === 'read_member_journey') {
      state.reads.push(body);
      return route.fulfill({ json: state.progress });
    }
    state.progressWrites.push(body);
    if (state.failSave)
      return route.fulfill({ status: 503, json: { message: 'Progress unavailable.' } });
    if (body.p_subject !== 'self' || body.p_version !== state.progress.version)
      return route.fulfill({ status: 409, json: { message: 'Refresh before saving.' } });
    state.progress = {
      ...state.progress,
      data: { ...state.progress.data, [body.p_section]: body.p_value },
      version: state.progress.version + 1,
    };
    return route.fulfill({ json: state.progress });
  });
  await page.goto(destination);
  const home = page.getByRole('main', { name: 'My JIC member home', exact: true });
  await expect(home).toBeVisible();
  if (new URL(page.url()).searchParams.get('view') === 'fajr')
    await home.locator('.member-personal-learning > summary').click();
  return { home, state };
}

for (const width of [390, 1280]) {
  test(`a child member without madrasah enrollment saves and reloads their own Rijal progress at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const { home, state } = await childFixture(page);
    const feature = home.locator('.member-fajr-card');
    await expect(feature.getByRole('heading', { name: clubName, exact: true })).toBeVisible();
    await expect(feature).toContainText('Check in and collect attendance badges.');
    await expect(home.getByRole('link', { name: 'Learning & fees', exact: true })).toHaveCount(0);
    await expect(
      home.getByRole('combobox', { name: 'Profile', exact: true }).getByRole('option'),
    ).toHaveText(['My account']);
    await feature.getByRole('button', { name: `Open ${clubName}`, exact: true }).click();
    await expect(page).toHaveURL('/portal?view=fajr');
    await home.locator('.member-personal-learning > summary').click();
    const plans = home.getByRole('navigation', { name: 'Personal plans', exact: true });
    await expect(plans.getByRole('button', { name: clubName, exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(plans.getByRole('button', { name: 'Qada prayers', exact: true })).toHaveCount(0);
    await expect(
      home.getByRole('img', { name: '0 of 7 daily steps saved', exact: true }),
    ).toBeVisible();
    await expect(
      home.getByRole('link', { name: 'Holiday mornings at JIC', exact: true }),
    ).toHaveAttribute('href', '/fajr-club');
    await home.getByRole('button', { name: 'Save today’s progress', exact: true }).click();
    await expect(
      home.getByRole('button', { name: 'Today’s progress saved', exact: true }),
    ).toBeDisabled();
    await expect(
      home.getByRole('img', { name: '1 of 7 daily steps saved', exact: true }),
    ).toBeVisible();
    expect(state.progressWrites).toEqual([
      {
        p_subject: 'self',
        p_section: 'fajr',
        p_version: 3,
        p_value: { version: 1, goal: 7, days: ['2026-12-10'], lessons: [] },
      },
    ]);
    expect(state.progress.data.preferences).toEqual({ ageBand: 'child' });
    expect(state.progress.data.quran).toEqual(savedQuran);
    await page.reload();
    await home.locator('.member-personal-learning > summary').click();
    await expect(
      home.getByRole('button', { name: 'Today’s progress saved', exact: true }),
    ).toBeDisabled();
    await expect(
      home.getByRole('img', { name: '1 of 7 daily steps saved', exact: true }),
    ).toBeVisible();
    await home.getByText('About your progress', { exact: true }).click();
    await expect(home.locator('.fajr-device-details')).toContainText(
      'not a record or judgement of your prayers',
    );
    expect(state.reads.every((body) => body.p_subject === 'self')).toBe(true);
    expect(state.progressWrites).toHaveLength(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    expect(state.errors).toEqual([]);
  });
}

test('a failed child progress save stays unsaved and can be retried after refresh', async ({
  page,
}) => {
  const { home, state } = await childFixture(page, {
    failSave: true,
    destination: '/portal?view=fajr',
  });
  const save = home.getByRole('button', { name: 'Save today’s progress', exact: true });
  await expect(save).toBeEnabled();
  await save.click();
  await expect(home.getByRole('alert')).toContainText('This change could not be saved.');
  await expect(
    home.getByRole('img', { name: '0 of 7 daily steps saved', exact: true }),
  ).toBeVisible();
  expect(state.progress.data.fajr).toBeUndefined();
  await expect(save).toBeDisabled();
  state.failSave = false;
  await home.getByRole('button', { name: 'Refresh progress', exact: true }).click();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(
    home.getByRole('button', { name: 'Today’s progress saved', exact: true }),
  ).toBeDisabled();
  expect(state.progressWrites).toHaveLength(2);
  expect(state.progressWrites[1]).toEqual(state.progressWrites[0]);
  expect(state.progress.data.quran).toEqual(savedQuran);
  expect(state.errors).toEqual([]);
});

test('an unlinked profile URL cannot read or save another child’s progress', async ({ page }) => {
  const { home, state } = await childFixture(page, {
    destination: '/portal?view=fajr&person=90000000-0000-4000-8000-000000000099',
  });
  await expect(home.getByRole('alert')).toContainText(
    'This family profile is not available to this account.',
  );
  await expect(
    home.getByRole('button', { name: 'Save today’s progress', exact: true }),
  ).toBeDisabled();
  expect(state.reads).toEqual([]);
  expect(state.progressWrites).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('a child account request uses ordinary membership and a separate sign-in email without creating an Auth account', async ({
  page,
}) => {
  const state = await sitewideFixture(page);
  const requests = [];
  const authWrites = [];
  await page.route('**/preview-api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.includes('/auth/v1/') && request.method() !== 'GET') authWrites.push(path);
    if (!path.endsWith('/functions/v1/request-access')) return route.fallback();
    requests.push(request.postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto('/account/request');
  const form = page.getByRole('form', { name: 'Request a JIC account', exact: true });
  await expect(page.getByText(/including children who do not attend the madrasah/)).toBeVisible();
  await expect(form).toContainText('Each member needs a separate sign-in email');
  await expect(form).toContainText(
    'Using an existing account’s email will not create another account.',
  );
  await expect(form).toContainText(`Choose Community member for ${clubName}`);
  await form.getByLabel('Your name', { exact: true }).fill('Example child');
  await form.getByLabel('Email address', { exact: true }).fill('child-member@example.invalid');
  await expect(
    form.getByRole('combobox', { name: 'How are you connected to JIC?', exact: true }),
  ).toHaveValue('member');
  await form.getByRole('checkbox', { name: /I agree that JIC/ }).check();
  await form.getByRole('button', { name: 'Send account request', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Your request is with the JIC team' }),
  ).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({
    display_name: 'Example child',
    email: 'child-member@example.invalid',
    requested_role: 'member',
    requested_features: [],
  });
  expect(requests[0].permissions).toBeUndefined();
  expect(requests[0].student_id).toBeUndefined();
  expect(authWrites).toEqual([]);
  expect(state.errors).toEqual([]);
});
