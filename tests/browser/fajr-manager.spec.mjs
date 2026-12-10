import { test, expect } from '@playwright/test';
import { sitewideFixture } from './helpers/sitewideFixture.mjs';

const configKey = 'fajr_club_page';
const progressKey = 'jic.fajr-club.progress.v1';
const progress = JSON.stringify({ version: 1, goal: 14, days: ['2026-10-25'], lessons: [] });
const savedConfig = {
  title: 'Saved Fajr mornings',
  introduction: 'Join Fajr together during the holidays.',
  communityTitle: 'Come with your child.',
  communityText: 'Parents and guardians stay with their children.',
  familyNote: 'Children attend with a parent or guardian. Breakfast is for children only.',
  breakfastText: 'Breakfast for children after the advertised holiday mornings.',
  supportText: 'Small donations help with the children’s breakfast.',
  supportUrl: '',
  defaultGoal: 14,
  showJourney: false,
  showLearning: true,
  showBadges: false,
  event: {
    enabled: false,
    title: '',
    startDate: '',
    endDate: '',
    venue: '',
    details: '',
    registrationUrl: '/contact?topic=holiday-fajr',
    registrationLabel: 'Ask about the morning',
  },
};

async function openManager(
  page,
  { permissions = ['content'], failLoad = false, failSave = false } = {},
) {
  const state = await sitewideFixture(page, { signedIn: true, owner: false, permissions });
  Object.assign(state, {
    saved: structuredClone(savedConfig),
    failLoad,
    failSave,
    managerReads: 0,
  });
  await page.addInitScript(
    ({ key, value }) => {
      if (window === window.top && ['127.0.0.1', 'localhost'].includes(location.hostname))
        localStorage.setItem(key, value);
    },
    { key: progressKey, value: progress },
  );
  await page.route('**/preview-api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (!url.pathname.endsWith('/page_content')) return route.fallback();
    if (request.method() === 'GET') {
      const row = { content_key: configKey, content_value: JSON.stringify(state.saved) };
      if (url.searchParams.get('content_key') === `eq.${configKey}`) {
        state.managerReads += 1;
        if (state.failLoad)
          return route.fulfill({ status: 503, json: { message: 'Saved page unavailable.' } });
        return route.fulfill({ json: row });
      }
      return route.fulfill({ json: [row] });
    }
    const body = request.postDataJSON();
    state.writes.push({ table: 'page_content', body });
    if (state.failSave)
      return route.fulfill({
        status: 503,
        json: { message: 'Breakfast settings could not be saved.' },
      });
    state.saved = JSON.parse(body.content_value);
    return route.fulfill({ json: [{ content_key: configKey }] });
  });
  await page.goto('/admin?section=fajr_club');
  await expect(page.locator('.admin-toolbar')).toBeVisible();
  return { state, manager: page.getByRole('region', { name: 'Rijal ul Fajir', exact: true }) };
}

for (const width of [320, 1280]) {
  test(`holiday Fajr settings save confirmed dates and breakfast support without changing existing progress at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const { state, manager } = await openManager(page);
    await expect(
      manager.getByRole('textbox', { name: 'Breakfast message', exact: true }),
    ).toHaveValue(savedConfig.breakfastText);
    await expect(
      manager.getByRole('heading', { name: 'Holiday mornings', exact: true }),
    ).toBeVisible();
    await expect(
      manager.getByRole('heading', { name: 'Breakfast & support', exact: true }),
    ).toBeVisible();
    await expect(manager.locator('.fajr-manager-tabs')).toHaveCount(0);
    await expect(manager.getByLabel('Main heading', { exact: true })).toBeHidden();
    await expect(manager.getByLabel('Session title', { exact: true })).toHaveCount(0);
    await expect(
      manager.getByRole('button', { name: 'Save Rijal ul Fajir', exact: true }),
    ).toBeDisabled();
    await manager
      .getByRole('checkbox', { name: 'Show confirmed holiday dates', exact: true })
      .check();
    await manager.getByRole('button', { name: 'Save Rijal ul Fajir', exact: true }).click();
    await expect(manager.getByRole('alert')).toContainText(
      'Add a confirmed title, start date, venue and session details',
    );
    expect(state.writes).toEqual([]);
    await manager.getByLabel('Session title', { exact: true }).fill('Winter holiday Fajr');
    await manager.getByLabel('Start date', { exact: true }).fill('2027-12-20');
    await manager.getByLabel('End date (optional)', { exact: true }).fill('2027-12-24');
    await manager.getByLabel('Venue', { exact: true }).fill('Jamatia Islamic Centre');
    await manager
      .getByLabel('Holiday morning details', { exact: false })
      .fill('Join Fajr on the advertised mornings. Parents stay with their children.');
    await expect(
      manager.getByLabel('Session details link (optional)', { exact: false }),
    ).toBeHidden();
    await manager
      .getByRole('textbox', { name: 'Breakfast message', exact: true })
      .fill('A simple breakfast for children only after Fajr.');
    await manager
      .getByRole('textbox', { name: 'Donation message', exact: true })
      .fill('A few small donations cover breakfast for the children.');
    await manager
      .getByLabel('Breakfast support link (optional)', { exact: false })
      .fill('/contact?topic=children-breakfast');
    await manager.getByRole('button', { name: 'Save Rijal ul Fajir', exact: true }).click();
    await expect(manager.getByRole('status')).toHaveText(
      'Rijal ul Fajir saved. The website now uses these settings.',
    );
    expect(state.writes).toHaveLength(1);
    expect(state.writes[0].body).toMatchObject({ content_key: configKey, content_type: 'json' });
    expect(state.saved).toEqual({
      ...savedConfig,
      breakfastText: 'A simple breakfast for children only after Fajr.',
      supportText: 'A few small donations cover breakfast for the children.',
      supportUrl: '/contact?topic=children-breakfast',
      event: {
        ...savedConfig.event,
        enabled: true,
        title: 'Winter holiday Fajr',
        startDate: '2027-12-20',
        endDate: '2027-12-24',
        venue: 'Jamatia Islamic Centre',
        details: 'Join Fajr on the advertised mornings. Parents stay with their children.',
      },
    });
    await expect(
      manager.getByRole('button', { name: 'Save Rijal ul Fajir', exact: true }),
    ).toBeDisabled();
    expect(await page.evaluate((key) => localStorage.getItem(key), progressKey)).toBe(progress);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(state.errors).toEqual([]);
  });
}

test('breakfast support rejects an unsafe URL without writing and accepts a secure link on retry', async ({
  page,
}) => {
  const { state, manager } = await openManager(page);
  await expect(
    manager.getByRole('textbox', { name: 'Breakfast message', exact: true }),
  ).toHaveValue(savedConfig.breakfastText);
  const support = manager.getByLabel('Breakfast support link (optional)', { exact: false });
  await support.fill('javascript:alert(1)');
  await manager.getByRole('button', { name: 'Save Rijal ul Fajir', exact: true }).click();
  await expect(manager.getByRole('alert')).toContainText(
    'Use a secure https:// breakfast support link or a website path beginning with /.',
  );
  await expect(support).toHaveValue('javascript:alert(1)');
  expect(state.writes).toEqual([]);
  await support.fill('https://example.invalid/children-breakfast');
  await manager.getByRole('button', { name: 'Save Rijal ul Fajir', exact: true }).click();
  await expect(manager.getByRole('status')).toContainText('Rijal ul Fajir saved.');
  expect(state.saved.supportUrl).toBe('https://example.invalid/children-breakfast');
  expect(state.writes).toHaveLength(1);
  expect(state.errors).toEqual([]);
});

test('failed Fajr settings load disables editing until a successful explicit reload', async ({
  page,
}) => {
  const { state, manager } = await openManager(page, { failLoad: true });
  await expect(manager.getByRole('alert')).toContainText(
    'The saved Rijal ul Fajir page could not be loaded. Reload before making changes.',
  );
  await expect(
    manager.getByRole('textbox', { name: 'Breakfast message', exact: true }),
  ).toBeDisabled();
  await expect(
    manager.getByRole('checkbox', { name: 'Show confirmed holiday dates', exact: true }),
  ).toBeDisabled();
  await expect(
    manager.getByRole('button', { name: 'Save Rijal ul Fajir', exact: true }),
  ).toBeDisabled();
  expect(state.writes).toEqual([]);
  state.failLoad = false;
  await manager.getByRole('button', { name: 'Reload settings', exact: true }).click();
  await expect(manager.getByRole('alert')).toHaveCount(0);
  await expect(
    manager.getByRole('textbox', { name: 'Breakfast message', exact: true }),
  ).toHaveValue(savedConfig.breakfastText);
  await expect(
    manager.getByRole('textbox', { name: 'Breakfast message', exact: true }),
  ).toBeEnabled();
  await expect(
    manager.getByRole('button', { name: 'Save Rijal ul Fajir', exact: true }),
  ).toBeDisabled();
  expect(state.managerReads).toBeGreaterThanOrEqual(2);
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('a failed breakfast save keeps the draft and retries without changing legacy settings', async ({
  page,
}) => {
  const { state, manager } = await openManager(page, { failSave: true });
  const breakfast = manager.getByRole('textbox', { name: 'Breakfast message', exact: true });
  await expect(breakfast).toHaveValue(savedConfig.breakfastText);
  await breakfast.fill('Children’s breakfast on confirmed holiday mornings.');
  await manager.getByRole('button', { name: 'Save Rijal ul Fajir', exact: true }).click();
  await expect(manager.getByRole('alert')).toContainText('Breakfast settings could not be saved.');
  await expect(breakfast).toHaveValue('Children’s breakfast on confirmed holiday mornings.');
  await expect(manager.getByRole('status')).toHaveCount(0);
  expect(state.saved).toEqual(savedConfig);
  state.failSave = false;
  await manager.getByRole('button', { name: 'Save Rijal ul Fajir', exact: true }).click();
  await expect(manager.getByRole('status')).toContainText('Rijal ul Fajir saved.');
  expect(state.writes).toHaveLength(2);
  expect(state.writes[1]).toEqual(state.writes[0]);
  expect(state.saved).toEqual({
    ...savedConfig,
    breakfastText: 'Children’s breakfast on confirmed holiday mornings.',
  });
  expect(state.errors).toEqual([]);
});

test('staff without website content permission cannot open or save the Fajr manager', async ({
  page,
}) => {
  const { state, manager } = await openManager(page, { permissions: ['prayer_times'] });
  await expect(page.locator('.admin-console')).not.toHaveAttribute('data-admin-area', 'fajr_club');
  await expect(manager).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save Rijal ul Fajir', exact: true })).toHaveCount(
    0,
  );
  expect(state.managerReads).toBe(0);
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});
