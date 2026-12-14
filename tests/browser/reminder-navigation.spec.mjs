import { test, expect } from '@playwright/test';

const pageErrors = new WeakMap();
test.beforeEach(async ({ page }) => {
  await page.route('**/*', (route) =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );
  const errors = [];
  pageErrors.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(({ page }) => {
  expect(pageErrors.get(page)).toEqual([]);
});

// Only external data is stubbed. The actual router, hooks and UI run in the browser.
async function setup(page, { welcome = false } = {}) {
  if (!welcome) {
    await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  }
  let holdRequests = false;
  let releaseRequests;
  const gate = new Promise((resolve) => {
    releaseRequests = resolve;
  });
  await page.route('**/preview-api/**', async (route) => {
    if (holdRequests) await gate;
    const url = new URL(route.request().url());
    const filters = url.searchParams.getAll('d_date');
    const first = filters.find((value) => value.startsWith('gte.'))?.slice(4);
    const last = filters.find((value) => value.startsWith('lte.'))?.slice(4);
    const date =
      filters.find((value) => value.startsWith('eq.'))?.slice(3) || first || '2026-09-13';
    const row = {
      d_date: date,
      fajr_begins: '05:15',
      fajr_jamah: '06:00',
      sunrise: '06:35',
      zuhr_begins: '13:05',
      zuhr_jamah: '13:30',
      asr_begins: '16:15',
      asr_jamah: '17:00',
      maghrib_begins: '19:25',
      maghrib_jamah: '19:25',
      isha_begins: '20:40',
      isha_jamah: '21:00',
      is_ramadan: false,
    };
    const rows = [];
    for (
      let day = new Date(`${date}T12:00:00Z`);
      day.toISOString().slice(0, 10) <= (last || date);
      day.setUTCDate(day.getUTCDate() + 1)
    ) {
      rows.push({ ...row, d_date: day.toISOString().slice(0, 10) });
    }
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(url.pathname.endsWith('/prayer_times') ? rows : []),
    });
  });
  await page.goto('/');
  await expect(page.locator('.jic-home-prayer')).toContainText('5:15');
  return {
    hold: () => {
      holdRequests = true;
    },
    release: releaseRequests,
  };
}

test('home shortcuts fit small phones and the prayer card opens the timetable', async ({
  page,
}, testInfo) => {
  await setup(page);
  const dock = page.locator('#jic-prayer-dock');
  const details = page.locator('#jic-prayer-details');
  await expect(details).toBeHidden();
  await expect(dock).toHaveCount(0);
  expect(
    await page.locator('.jic-home-prayer').evaluate((node) => node.getBoundingClientRect().height),
  ).toBeLessThan(500);
  await page
    .getByRole('complementary', { name: 'Daily prayer timetable' })
    .getByRole('link', { name: 'Full timetable', exact: true })
    .click();
  await expect(page).toHaveURL('/prayer-times');
  await expect(page.getByRole('heading', { name: 'Salah times', exact: true })).toBeVisible();
  await expect(details).toBeHidden();
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Jamatia Islamic Centre home', exact: true })
    .click();
  await expect(page).toHaveURL('/');
  await expect(page.locator('.jic-hero')).toBeVisible();

  await expect(
    page.locator('.jic-hero').getByRole('link', { name: /My account|Sign in|portal/i }),
  ).toHaveCount(0);
  await expect(
    page.locator('.jic-home-prayer').getByRole('link', { name: 'Salah alerts', exact: true }),
  ).toHaveAttribute('href', '/prayer-times/reminders');
  await expect(page.locator('.jic-header-portal')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open navigation menu', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'Navigation menu' }).getByRole('link', {
      name: 'Members & sign in',
      exact: true,
    }),
  ).toHaveAttribute('href', '/portal');
  await page.keyboard.press('Escape');

  for (const width of [320, 390, 767]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.locator('.jic-home-shortcuts').getByRole('link')).toHaveCount(4);
    await page.evaluate(() => window.scrollTo(0, 0));
    const servicePositions = await page.locator('.jic-home-shortcuts').evaluate((nav) => {
      const links = [...nav.querySelectorAll('a')];
      const prayer = document.querySelector('.jic-home-prayer').getBoundingClientRect();
      return {
        firstLinks: links.slice(0, 2).map((link) => link.getAttribute('href')),
        servicesAfterPrayer: nav.getBoundingClientRect().top >= prayer.bottom,
        gap: nav.getBoundingClientRect().top - prayer.bottom,
        height: nav.getBoundingClientRect().height,
        tapTargets: links.every((link) => link.getBoundingClientRect().height >= 44),
      };
    });
    expect(servicePositions.firstLinks).toEqual(['/services', '/portal']);
    expect(
      servicePositions.servicesAfterPrayer,
      'Today’s Salah leads directly into the service shortcuts',
    ).toBe(true);
    expect(servicePositions.gap).toBeLessThanOrEqual(24);
    expect(servicePositions.height).toBeLessThanOrEqual(160);
    expect(servicePositions.tapTargets).toBe(true);
    const overflow = await page
      .locator('.jic-home-shortcuts')
      .evaluate(
        (node) =>
          node.scrollWidth > node.clientWidth + 1 ||
          document.documentElement.scrollWidth > innerWidth + 1,
      );
    expect(overflow, `Home overflow at ${width}px`).toBe(false);
    await page.locator('.jic-home-shortcuts').scrollIntoViewIfNeeded();
    await expect(page.locator('.jic-free-actions-slot')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Scroll to top', exact: true })).toBeHidden();
    if (width === 390)
      await page.screenshot({ path: testInfo.outputPath('homepage-grouped-mobile.png') });
  }
  await page
    .getByRole('navigation', { name: 'Main actions' })
    .getByRole('link', { name: 'Book a service', exact: true })
    .click();
  await expect(page).toHaveURL('/services');
  await page.locator('.community-hub-card[href="/funerals"]').click();
  await expect(page).toHaveURL('/funerals');
});

test('desktop timetable keeps both time rows and the next prayer together', async ({
  page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-10-15T09:00:00Z'));
  await setup(page);
  for (const width of [1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const dock = page.locator('.jic-home-prayer');
    await expect(page.locator('#jic-prayer-dock')).toHaveCount(0);
    await expect(dock).toBeVisible();
    await expect(dock.getByRole('columnheader')).toHaveCount(6);
    await expect(dock.getByRole('rowheader')).toHaveText(['Begins', 'Jamaat']);
    await expect(dock.locator('thead [data-upcoming="true"]')).toContainText('Dhuhr');
    await expect(dock.getByRole('region', { name: 'Next prayer', exact: true })).toContainText(
      'Dhuhr',
    );
    await expect(
      dock.getByRole('region', { name: 'Next prayer', exact: true }).locator('.prayer-clock'),
    ).toHaveText(['1:05 PM', '1:30 PM']);
    const sizes = await dock.evaluate((node) => ({
      height:
        node.getBoundingClientRect().height -
        node.querySelector('.jic-home-primary').getBoundingClientRect().height,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      linksFit: [...node.querySelectorAll('.jic-card-links > a')].every(
        (link) => link.scrollWidth <= link.clientWidth + 1,
      ),
    }));
    expect(sizes.height).toBeLessThan(425);
    expect(sizes.overflow).toBe(false);
    expect(sizes.linksFit).toBe(true);
    if (width === 1440)
      await page.screenshot({ path: testInfo.outputPath('homepage-compact-desktop.png') });
  }
});

test('Nikah through the Hub and Salah alert setup open the intended public pages', async ({
  page,
}) => {
  await setup(page);
  await page
    .getByRole('navigation', { name: 'Main actions' })
    .getByRole('link', { name: 'Book a service', exact: true })
    .click();
  await expect(page).toHaveURL('/services');
  await page.getByRole('searchbox', { name: 'Search services' }).fill('Nikah');
  await page.locator('.community-hub-results a[href="/services/nikah"]').click();
  await expect(page).toHaveURL('/services/nikah');
  await page.goto('/');
  await page
    .locator('.jic-home-prayer')
    .getByRole('link', { name: 'Salah alerts', exact: true })
    .click();
  await expect(page).toHaveURL('/prayer-times/reminders');
  await expect(page.getByRole('heading', { name: 'Salah alerts', exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Add JIC to your Home Screen', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enable Salah alerts', exact: true })).toHaveCount(
    0,
  );
});

test('Salawat appears centred over a blurred homepage then fades, once per session', async ({
  page,
}) => {
  await page.clock.install();
  await setup(page, { welcome: true });
  const overlay = page.locator('.jic-salawat-overlay');
  const welcome = page.getByRole('complementary', {
    name: 'Salawat upon the Prophet',
    exact: true,
  });
  // Allow the 260ms entrance animation to finish after the 650ms delay.
  await page.clock.runFor(1100);
  await expect(welcome).toBeVisible();
  await expect(overlay).toHaveCSS('position', 'fixed');
  // Backdrop intercepts a tap; clicking the obscured page must not navigate.
  await expect(overlay).toHaveCSS('pointer-events', 'auto');
  await expect(overlay).toHaveCSS('backdrop-filter', /blur\(/);
  const centred = await welcome.evaluate((node) => {
    const bounds = node.getBoundingClientRect();
    return {
      x: Math.abs((bounds.left + bounds.right) / 2 - innerWidth / 2),
      y: Math.abs((bounds.top + bounds.bottom) / 2 - innerHeight / 2),
    };
  });
  expect(centred.x).toBeLessThan(4);
  expect(centred.y).toBeLessThan(4);
  await page.clock.runFor(6000);
  await expect(overlay).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Main actions' })).toBeVisible();
  await expect(overlay).toHaveCount(0);
});

test('Salawat keeps its close control available when focused and Escape restores focus', async ({
  page,
}) => {
  await page.clock.install();
  await setup(page, { welcome: true });
  await page.clock.runFor(700);
  const welcome = page.getByRole('complementary', {
    name: 'Salawat upon the Prophet',
    exact: true,
  });
  const close = welcome.getByRole('button', { name: 'Dismiss salawat' });
  await close.focus();
  await expect(close).toBeFocused();
  await page.clock.runFor(7000);
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await page.clock.runFor(250);
  await expect(welcome).toHaveCount(0);
  await expect(page.locator('#main-content')).toBeFocused();
});

test('tapping a blank area dismisses the centred Salawat without changing page or scroll', async ({
  page,
}) => {
  await page.clock.install();
  await setup(page, { welcome: true });
  await page.clock.runFor(700);
  const welcome = page.getByRole('complementary', {
    name: 'Salawat upon the Prophet',
    exact: true,
  });
  await expect(welcome).toBeVisible();
  await page.mouse.click(2, 150);
  await page.clock.runFor(250);
  await expect(welcome).toHaveCount(0);
  await expect(page).toHaveURL('/');
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('mobile footer stays uncovered and Home returns to the prayer card', async ({
  page,
}, testInfo) => {
  await setup(page);
  await expect(
    page
      .getByRole('navigation', { name: 'Quick navigation' })
      .getByRole('button', { name: 'Open navigation menu', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('banner')
      .getByRole('link', { name: 'Jamatia Islamic Centre home', exact: true }),
  ).toBeVisible();
  await page.locator('.jic-site-footer').scrollIntoViewIfNeeded();
  const dock = page.locator('#jic-prayer-dock');
  await expect(dock).toHaveCount(0);
  await page.waitForTimeout(800);
  await expect(dock).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Scroll to top', exact: true })).toHaveCount(0);
  const iconPositions = await page
    .locator('.jic-footer-icons a')
    .evaluateAll((icons) => icons.map((icon) => Math.round(icon.getBoundingClientRect().top)));
  expect(iconPositions).toHaveLength(9);
  expect(new Set(iconPositions).size).toBe(1);
  await page.screenshot({ path: testInfo.outputPath('compact-mobile-footer.png') });
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Jamatia Islamic Centre home', exact: true })
    .click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(dock).toHaveCount(0);
  await expect(page.locator('.jic-home-prayer')).toBeVisible();
});

test('Home cancels a prayer timetable navigation while its page is still loading', async ({
  page,
}) => {
  await setup(page);
  let releaseChunk;
  const gate = new Promise((resolve) => {
    releaseChunk = resolve;
  });
  await page.route('**/src/pages/PrayerTimesPage.jsx*', async (route) => {
    await gate;
    await route.continue();
  });
  const loading = page.waitForRequest('**/src/pages/PrayerTimesPage.jsx*');
  await page
    .getByRole('complementary', { name: 'Daily prayer timetable' })
    .getByRole('link', { name: 'Full timetable', exact: true })
    .click();
  await loading;
  await expect(page).toHaveURL('/prayer-times');
  try {
    await page
      .getByRole('banner')
      .getByRole('link', { name: 'Jamatia Islamic Centre home', exact: true })
      .click();
    await expect(page).toHaveURL('/');
  } finally {
    releaseChunk();
  }
  await expect(page.locator('.jic-hero')).toBeVisible();
});

test('the navigation menu closes while a slow destination keeps the current page usable', async ({
  page,
}) => {
  await setup(page);
  let releaseChunk;
  const gate = new Promise((resolve) => {
    releaseChunk = resolve;
  });
  await page.route('**/src/pages/PrayerTimesPage.jsx*', async (route) => {
    await gate;
    await route.continue();
  });
  const trigger = page
    .getByRole('banner')
    .getByRole('button', { name: 'Open navigation menu', exact: true });
  await trigger.click();
  const menu = page.getByRole('dialog', { name: 'Navigation menu' });
  const loading = page.waitForRequest('**/src/pages/PrayerTimesPage.jsx*');
  await menu.getByRole('link', { name: 'Salah timetable', exact: true }).click();
  await loading;
  try {
    await expect(menu).toBeHidden();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();
    await expect(page.locator('.jic-hero')).toBeVisible();
    await expect(page.locator('.jic-page-loading')).toHaveCount(0);
  } finally {
    releaseChunk();
  }
  await expect(page.getByRole('heading', { name: 'Salah times', exact: true })).toBeVisible();
  await expect(menu).toBeHidden();
});

test('Prayer Times shows already loaded times without another loading flash', async ({
  page,
}, testInfo) => {
  const api = await setup(page);
  api.hold();
  try {
    await page
      .getByRole('banner')
      .getByRole('button', { name: 'Open navigation menu', exact: true })
      .click();
    await page
      .getByRole('dialog', { name: 'Navigation menu' })
      .getByRole('link', { name: 'Salah timetable', exact: true })
      .click();
    await expect(page).toHaveURL('/prayer-times');
    await expect(page.getByRole('heading', { name: 'Salah times', exact: true })).toBeVisible({
      timeout: 1000,
    });
    await expect(
      page.getByRole('table', { name: /prayer starts and Jamaat times, 12-hour clock/ }),
    ).toContainText('5:15 AM');
    await page.screenshot({ path: testInfo.outputPath('prayer-times.png') });
    const views = page.getByRole('navigation', { name: 'Salah timetable views' });
    await expect(views.getByRole('link')).toHaveText(['Today', 'Month', 'Friday times']);
    await expect(views.getByRole('link', { name: 'Today', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.locator('.jic-section-picker')).toHaveCount(0);
    await expect(page.locator('#jic-prayer-dock')).toHaveCount(0);
    await views.getByRole('link', { name: 'Month', exact: true }).click();
    await expect(page).toHaveURL('/prayer-times/monthly');
    await expect(views.getByRole('link', { name: 'Month', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('region', { name: 'Choose timetable day' })).toBeVisible({
      timeout: 1000,
    });
    await expect(
      page.getByRole('table', { name: /prayer starts and Jamaat times, 12-hour clock/ }),
    ).toContainText('5:15 AM');
  } finally {
    api.release();
  }
});

test('selecting the current page still closes the header Menu', async ({ page }) => {
  await setup(page);
  await page
    .getByRole('banner')
    .getByRole('button', { name: 'Open navigation menu', exact: true })
    .click();
  const menu = page.getByRole('dialog', { name: 'Navigation menu' });
  await menu.getByRole('link', { name: 'Home', exact: true }).click();
  await expect(menu).toBeHidden({ timeout: 500 });
});

test('the daily reminder follows home scrolling and yields to the Salah workspace', async ({
  page,
}) => {
  await setup(page);
  const reminder = page.locator('.jic-daily-reminder');
  await expect(reminder).toHaveCSS('opacity', '1');
  const initial = await reminder.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const actions = document.querySelector('.jic-home-primary').getBoundingClientRect();
    return { height: rect.height, pageTop: rect.top + scrollY, actionsBottom: actions.bottom };
  });
  expect(initial.height).toBeLessThan(76);
  expect(initial.pageTop).toBeGreaterThan(initial.actionsBottom);
  await page.mouse.wheel(0, 750);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await expect(page.locator('html')).toHaveAttribute('data-prayer-dock-hidden', 'true');
  await expect(reminder).toHaveCSS('visibility', 'hidden');
  await expect(reminder).toHaveCSS('opacity', '0');
  await page.mouse.wheel(0, -120);
  await expect(page.locator('html')).not.toHaveAttribute('data-prayer-dock-hidden', 'true');
  await expect(reminder).toHaveCSS('visibility', 'visible');
  await expect(reminder).toHaveCSS('opacity', '1');
  const pageTop = await reminder.evaluate((node) => node.getBoundingClientRect().top + scrollY);
  expect(pageTop).toBeCloseTo(initial.pageTop, 0);
  await page
    .getByRole('banner')
    .getByRole('button', { name: 'Open navigation menu', exact: true })
    .click();
  await page
    .locator('#jic-site-menu')
    .getByRole('link', { name: 'Salah timetable', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Salah times', exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(reminder).toHaveCount(0);
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Jamatia Islamic Centre home', exact: true })
    .click();
  // Navigation may keep the previous route mounted while React completes the transition.
  // Check immediate appearance after the home reminder exists, not during route loading.
  await expect(page).toHaveURL('/');
  await expect(reminder).toBeAttached();
  await expect(reminder).toHaveCSS('opacity', '1', { timeout: 100 });
});

for (const theme of ['light', 'dark']) {
  test(`daily reminder stays unboxed in ${theme} mode and readable without effects in high contrast`, async ({
    page,
  }) => {
    await page.addInitScript((mode) => {
      localStorage.setItem('jic-theme', mode);
      localStorage.setItem('jic_glass_enabled', 'true');
    }, theme);
    // Keep daily reminder selection deterministic across CI dates.
    await page.clock.setFixedTime(new Date('2026-12-14T12:00:00Z'));
    await setup(page);
    const reminder = page.locator('.jic-daily-reminder > button');
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const style = await reminder.evaluate((node) => ({
        height: node.getBoundingClientRect().height,
        background: getComputedStyle(node).backgroundColor,
        fits:
          document.documentElement.scrollWidth <= innerWidth &&
          node.scrollWidth <= node.clientWidth,
      }));
      expect(style.height).toBeGreaterThanOrEqual(44);
      // Authentic longer text may wrap to three lines at 320px; remain readable, not truncated.
      expect(style.height).toBeLessThan(100);
      expect(Number(style.background.match(/[\d.]+/g)?.[3] ?? 1)).toBeLessThan(0.5);
      expect(style.fits).toBe(true);
    }
    await page.emulateMedia({ contrast: 'more', reducedMotion: 'reduce' });
    await expect(reminder).toHaveCSS('backdrop-filter', 'none');
    const contrast = await reminder.evaluate((node) => {
      const route = node.closest('.jic-public-route');
      const parse = (value) => value.match(/[\d.]+/g).map(Number);
      const background = parse(getComputedStyle(route).backgroundColor);
      const luminance = (rgb) =>
        rgb
          .slice(0, 3)
          .map((channel) => {
            const value = channel / 255;
            return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
          })
          .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
      const ratio = (color) => {
        const levels = [luminance(parse(color)), luminance(background)].sort((a, b) => b - a);
        return (levels[0] + 0.05) / (levels[1] + 0.05);
      };
      return {
        canvasAlpha: background[3] ?? 1,
        quote: ratio(getComputedStyle(node.querySelector('p')).color),
        source: ratio(getComputedStyle(node.querySelector('small')).color),
        halo: getComputedStyle(node.querySelector('p'), '::before').display,
        photo: getComputedStyle(route.querySelector('.jic-page-backdrop')).display,
      };
    });
    // The quote is deliberately unboxed; the opaque page and removed photo/halo provide contrast.
    expect(contrast.canvasAlpha).toBe(1);
    expect(contrast.quote).toBeGreaterThanOrEqual(7);
    expect(contrast.source).toBeGreaterThanOrEqual(4.5);
    expect(contrast.halo).toBe('none');
    expect(contrast.photo).toBe('none');
    const duration = await page
      .locator('.jic-daily-reminder')
      .evaluate((node) => Number.parseFloat(getComputedStyle(node).transitionDuration));
    expect(duration).toBeLessThanOrEqual(0.001);
  });
}

for (const published of [false, true]) {
  test(`Friday prayer times are directly reachable on a small phone (${published ? 'published' : 'unpublished'})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.clock.setFixedTime(new Date('2026-12-18T10:00:00Z'));
    await page.route('**/preview-api/**', (route) => {
      const rows =
        published && new URL(route.request().url()).pathname.endsWith('/prayer_times')
          ? [
              {
                d_date: '2026-12-18',
                fajr_begins: '06:00',
                sunrise: '07:58',
                jummah_1_jamah: '13:15',
              },
            ]
          : [];
      return route.fulfill({ json: rows });
    });
    await page.goto('/prayer-times');
    const friday = page.getByRole('link', { name: 'Friday times', exact: true });
    await expect(friday).toBeInViewport({ ratio: 1 });
    expect((await friday.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await friday.click();
    await expect(page).toHaveURL('/prayer-times#jummah-times');
    const times = page.getByRole('region', { name: 'Jummah prayer times' });
    await expect(times).toContainText(
      published ? '1:15 PM' : 'Jummah times have not been published.',
    );
    await expect(times).toBeFocused();
  });
}
