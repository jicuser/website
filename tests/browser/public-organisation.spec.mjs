import { test, expect } from '@playwright/test';
import { CONTACT_FORM, CONTACT_RECEIPT } from './helpers/builtInForms.mjs';
import { SERVICE_FORM_DEFINITIONS } from '../helpers/serviceFormDefinitions.mjs';

const volunteerForm = {
  ...SERVICE_FORM_DEFINITIONS.find((form) => form.slug === 'volunteer-enquiry'),
  id: '60000000-0000-4000-8000-000000000002',
  version: 1,
};

const campaigns = ['masjid', 'community'].map((category, index) => ({
  id: `campaign-${index}`,
  slug: `appeal-${index}`,
  category,
  title: index ? 'Community kitchen' : 'Care for our masjid',
  organiser: 'JIC community',
  story: 'Help support the work of the centre.',
  raised_pence: 1000,
  target_pence: 10000,
  status: 'published',
}));

async function prepare(page, theme = 'dark') {
  const writes = [];
  await page.addInitScript((value) => {
    localStorage.setItem('jic-theme', value);
    sessionStorage.setItem('jic-salawat-shown', '1');
  }, theme);
  await page.route('**/*', (route) =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );
  await page.route('**/preview-api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data = [];
    if (path.endsWith('/rpc/public_community_campaigns')) {
      const body = route.request().postDataJSON();
      data = body?.p_slug
        ? campaigns.filter((campaign) => campaign.slug === body.p_slug)
        : campaigns;
    } else if (path.endsWith('/rpc/get_public_form')) {
      const { p_slug } = route.request().postDataJSON();
      data =
        p_slug === 'contact-us'
          ? CONTACT_FORM
          : p_slug === volunteerForm.slug
            ? volunteerForm
            : null;
    } else if (path.endsWith('/functions/v1/custom-forms')) {
      writes.push(route.request().postDataJSON());
      data = { ok: true, id: CONTACT_RECEIPT };
    } else if (path.endsWith('/functions/v1/salah-reminders')) {
      if (route.request().method() === 'GET') data = { ready: true, publicKey: 'AQID' };
      else {
        const body = route.request().postDataJSON();
        writes.push(body);
        data = { active: true, preferences: body.preferences, updated_at: '2026-10-18T14:00:00Z' };
      }
    }
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
  });
  return writes;
}

for (const theme of ['dark', 'light']) {
  test(`donating and getting involved have separate, compact destinations in ${theme} mode`, async ({
    page,
  }, testInfo) => {
    await prepare(page, theme);
    await page.goto('/donate');
    await expect(page.getByRole('heading', { name: 'Donate to JIC', exact: true })).toBeVisible();
    await expect(page.locator('.ops-reasons, .ops-campaign-grid, .jic-programmes')).toHaveCount(0);
    await expect(page.locator('.jic-unified-subnav')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Volunteer or fundraise' })).toHaveAttribute(
      'href',
      '/get-involved',
    );
    await expect(page.getByRole('region', { name: 'JIC bank transfer details' })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`donate-${theme}.png`), fullPage: true });
    await page.getByRole('link', { name: 'Volunteer or fundraise' }).click();
    await expect(page.getByRole('heading', { name: 'Get involved', exact: true })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`get-involved-${theme}.png`),
      fullPage: true,
    });
    const ways = page.getByRole('navigation', { name: 'Ways to get involved' });
    await expect(ways.getByRole('link')).toHaveCount(3);
    await ways.getByRole('link', { name: /Community campaigns/ }).click();
    await expect(
      page.getByRole('heading', { name: 'Community campaigns', exact: true }),
    ).toBeVisible();
    await expect(page.locator('.ops-campaign-card')).toHaveCount(2);
    await page.getByRole('combobox', { name: 'Cause', exact: true }).selectOption('community');
    await expect(page.locator('.ops-campaign-card')).toHaveCount(1);
    await page
      .getByRole('heading', { name: 'Community kitchen', exact: true })
      .getByRole('link')
      .click();
    await expect(page).toHaveURL('/fundraise/appeal-1');
    await page.getByRole('link', { name: '← All fundraising' }).click();
    await expect(page).toHaveURL('/fundraise');
    const location = page.locator('.jic-section-picker > summary');
    await expect(location).toContainText('Get involved');
    await expect(location).toContainText('Campaigns');
    await expect(page.locator('.jic-section-location')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)).toBe(
      false,
    );
  });
}

test('portal access is in the menu, Read & Learn keeps reading links, and volunteering accepts an enquiry', async ({
  page,
}) => {
  const writes = await prepare(page);
  await page.goto('/');
  await expect(page.locator('.jic-unified-header a[href="/portal"]')).toHaveCount(0);
  const prayer = page.getByRole('complementary', { name: 'Daily prayer timetable' });
  await expect(prayer.getByRole('heading', { name: 'Today’s Salah', exact: true })).toBeVisible();
  await expect(
    page.locator('.jic-home-prayer').getByRole('link', { name: 'Full timetable', exact: true }),
  ).toBeVisible();
  await expect(page.locator('#jic-prayer-dock')).toHaveCount(0);
  await expect(prayer.getByRole('status')).toHaveText('No published timetable for today.');
  await expect(prayer.getByLabel('Choose timetable date', { exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Open navigation menu', exact: true }).click();
  await expect(
    page.locator('#jic-site-menu').getByRole('link', { name: 'Members & sign in', exact: true }),
  ).toHaveAttribute('href', '/portal');
  await page.locator('#jic-site-menu .jic-menu-shortcuts a[href="/worship"]').click();
  await expect(page).toHaveURL('/worship');
  await expect(page.getByRole('heading', { name: 'Read & Learn', exact: true })).toBeVisible();
  await expect(page.locator('.worship-compact-resources a[href="/worship/quran"]')).toBeVisible();
  await page.goto('/get-involved/volunteer#enquire');
  await expect(
    page.getByRole('heading', { name: 'Volunteer with JIC', exact: true }),
  ).toBeVisible();
  const form = page.locator('.smart-form');
  await form.getByRole('button', { name: 'Show all questions', exact: true }).click();
  await form.locator('[name="name"]').fill('Example volunteer');
  await form.locator('[name="phone"]').fill('07700 900123');
  await form.locator('[name="email"]').fill('volunteer@example.test');
  await form.locator('[name="contact_type"]').selectOption('For myself (18 or over)');
  await form.locator('[name="interests"]').selectOption('Events and hospitality');
  await form.locator('[name="skills"]').fill('I can help at weekend community events.');
  await form.locator('[name="availability"]').fill('Saturday afternoons');
  await form.getByRole('button', { name: 'Review answers', exact: true }).click();
  expect(writes).toEqual([]);
  await form.getByRole('button', { name: 'Send enquiry', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Thank you', exact: true })).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({
    action: 'submit',
    slug: volunteerForm.slug,
    version: 1,
    answers: {
      name: 'Example volunteer',
      phone: '07700 900123',
      email: 'volunteer@example.test',
      contact_type: 'For myself (18 or over)',
      interests: ['Events and hospitality'],
      skills: 'I can help at weekend community events.',
      availability: 'Saturday afternoons',
    },
  });
  expect(writes[0].answers.age_band).toBeUndefined();
});

test('Salah alerts enable the default in one action and preserve custom settings', async ({
  page,
}, testInfo) => {
  const writes = await prepare(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 Android Chrome' });
    window.Notification = class {
      static permission = 'default';
      static async requestPermission() {
        this.permission = 'granted';
        return 'granted';
      }
    };
    window.PushManager = class {};
    let subscription = null;
    const worker = {
      active: { scriptURL: `${location.origin}/salah-reminders-sw.js` },
      pushManager: {
        getSubscription: async () => subscription,
        subscribe: async () => {
          subscription = {
            toJSON: () => ({
              endpoint: 'https://fcm.googleapis.com/fcm/send/test',
              keys: { p256dh: `B${'a'.repeat(86)}`, auth: 'b'.repeat(22) },
            }),
            unsubscribe: async () => true,
          };
          return subscription;
        },
      },
    };
    Object.defineProperty(navigator, 'serviceWorker', {
      value: {
        getRegistration: async () => worker,
        register: async () => worker,
        ready: Promise.resolve(worker),
      },
    });
  });
  await page.goto('/prayer-times/reminders');
  await expect(page.locator('.jic-daily-reminder, .jic-programmes')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Salah alerts', exact: true })).toBeVisible();
  await expect(page.locator('.salah-reminders__summary')).toContainText('All five prayers');
  await expect(page.locator('.salah-reminders__summary')).toContainText(
    '10 minutes before Jama’ah',
  );
  await expect(page.getByRole('switch', { name: 'Jama’ah time' })).toBeHidden();
  const enable = page.getByRole('button', { name: 'Enable Salah alerts', exact: true });
  await expect(enable).toBeEnabled();
  await expect(
    page.locator('#jic-prayer-dock, .jic-mobile-dock, .jic-mobile-info-banner'),
  ).toHaveCount(0);
  await enable.scrollIntoViewIfNeeded();
  const buttonLayout = await enable.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return {
      height: box.height,
      fits:
        box.left >= 0 &&
        box.right <= innerWidth + 1 &&
        box.top >= 0 &&
        box.bottom <= innerHeight + 1,
      uncovered: node.contains(
        document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2),
      ),
    };
  });
  expect(buttonLayout.height).toBeGreaterThanOrEqual(44);
  expect(buttonLayout.fits).toBe(true);
  expect(buttonLayout.uncovered).toBe(true);
  expect(writes).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('salah-alerts-default.png') });
  await enable.click();
  await expect(page.getByText('Salah alerts are on.', { exact: true })).toBeVisible();
  expect(writes[0].preferences).toEqual({
    start: false,
    jamaah: true,
    startMinutes: 10,
    jamaahMinutes: 10,
    prayers: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'],
  });
  await page.getByText('Customise alerts', { exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Minutes before Jama’ah time' }).fill('5');
  await page.getByRole('button', { name: 'Save alert settings', exact: true }).click();
  await expect.poll(() => writes.length).toBe(2);
  expect(writes[1].preferences.jamaahMinutes).toBe(5);
  expect(writes[1].expected).toBe('2026-10-18T14:00:00Z');
});

test('iPhone alerts show the Home Screen prerequisite without an unusable Enable button', async ({
  page,
}) => {
  const writes = await prepare(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 iPhone Safari' });
    Object.defineProperty(navigator, 'standalone', { value: false });
    window.__notificationPrompts = 0;
    window.Notification = class {
      static permission = 'default';
      static async requestPermission() {
        window.__notificationPrompts++;
        return 'granted';
      }
    };
  });
  await page.goto('/prayer-times/reminders');
  await expect(page.getByText('iPhone setup needed', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Add JIC to your Home Screen' })).toBeVisible();
  await expect(page.locator('.salah-reminders__setup')).toContainText('JIC Home Screen icon');
  await expect(page.getByRole('button', { name: 'Enable Salah alerts', exact: true })).toHaveCount(
    0,
  );
  await expect(page.getByText('Customise alerts', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Check this device again' })).toHaveCount(0);
  expect(await page.evaluate(() => window.__notificationPrompts)).toBe(0);
  expect(writes).toEqual([]);
});

test('certificates are found through the portal rather than offered as a service', async ({
  page,
}) => {
  await prepare(page);
  await page.goto('/services');
  await expect(page.locator('a[href="/services/certificates"]')).toHaveCount(0);
  await page.goto('/search');
  await page.getByRole('searchbox').fill('certificates');
  const results = page.locator('.jic-search-results');
  await expect(results.locator('a[href="/services/certificates"]')).toHaveCount(0);
  await results.getByRole('link', { name: /My certificates/ }).click();
  await expect(page).toHaveURL('/portal?next=%2Faccount%2Fcertificates');
  await expect(page.getByRole('heading', { name: 'Welcome to your JIC account' })).toBeVisible();
});
