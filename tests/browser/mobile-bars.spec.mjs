import { test, expect } from '@playwright/test';

test('mobile bars fit the viewport on other pages and yield to the Salah workspace', async ({
  page,
  browserName,
}, testInfo) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('jic-salawat-shown', '1');
    localStorage.setItem('jic-theme', 'dark');
  });
  await page.route('**/preview-api/**', (route) =>
    route.fulfill({ contentType: 'application/json', body: '[]' }),
  );
  await page.goto('/projects');
  await page.getByRole('button', { name: 'Show prayer times', exact: true }).click();
  await expect(page.locator('.jic-mobile-prayer-summary')).toBeVisible();
  await expect(page.locator('.jic-mobile-prayer-summary')).toContainText('Today’s prayer times');
  await expect(page.locator('.jic-mobile-info-banner')).toBeVisible();
  await expect(page.locator('.jic-mobile-jummah')).toHaveCount(0);
  const navigation = page.getByRole('navigation', { name: 'Quick navigation' });
  await expect(navigation.getByRole('link', { name: 'Search site' })).toBeVisible();
  await expect(navigation.getByRole('button')).toHaveCount(2);
  await expect(navigation.getByRole('button', { name: 'Appearance settings' })).toBeVisible();
  await expect(navigation.getByRole('button', { name: 'Open navigation menu' })).toBeVisible();
  await expect(navigation.locator('a[href="/portal"]')).toHaveCount(0);
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    'content',
    /viewport-fit=cover/,
  );
  for (const height of [844, 680, 760]) {
    await page.setViewportSize({ width: 390, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    // Resizing can scroll the page: wait for the ticker's return transition before measuring.
    await expect
      .poll(() =>
        page
          .locator('.jic-mobile-info-banner')
          .evaluate((node) => node.getBoundingClientRect().top),
      )
      .toBe(0);
    await expect(page.locator('.jic-mobile-info-banner')).toHaveCSS('transform', 'none');
    await expect(page.locator('#jic-prayer-dock')).toHaveCSS('transform', 'none');
    // WebKit can update the visual viewport after layout/scrollbar changes. Retry
    // the complete measurement; a persistent gap still fails the same 1px limit.
    await expect(async () => {
      const size = await page.evaluate(() => {
        const stripNode = document.querySelector('.jic-mobile-info-banner');
        const pillNode = document.querySelector('#jic-prayer-dock');
        const strip = stripNode.getBoundingClientRect();
        const pill = pillNode.getBoundingClientRect();
        const brand = document.querySelector('.jic-free-brand').getBoundingClientRect();
        const nav = document.querySelector('.jic-header-actions').getBoundingClientRect();
        return {
          top: strip.top,
          innerWidth,
          innerHeight,
          clientWidth: document.documentElement.clientWidth,
          clientHeight: document.documentElement.clientHeight,
          visualHeight: visualViewport?.height,
          visualWidth: visualViewport?.width,
          visualOffsetTop: visualViewport?.offsetTop,
          visualOffsetLeft: visualViewport?.offsetLeft,
          scale: visualViewport?.scale,
          stripTransform: getComputedStyle(stripNode).transform,
          pillTransform: getComputedStyle(pillNode).transform,
          storedPillHeight: getComputedStyle(document.documentElement)
            .getPropertyValue('--jic-prayer-dock-height')
            .trim(),
          stripHeight: strip.height,
          bottomGap:
            (visualViewport ? visualViewport.offsetTop + visualViewport.height : innerHeight) -
            pill.bottom,
          brandBesideNavigation:
            nav.left >= brand.right &&
            Math.abs(nav.top + nav.height / 2 - brand.top - brand.height / 2) < 1,
          pillBelowNav: pill.top >= nav.bottom + 7,
          pillFits: pill.left >= 0 && pill.right <= innerWidth + 1,
          pillHeight: pill.height,
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          targets: [
            ...document.querySelectorAll(
              '.jic-header-actions > *, .jic-mobile-prayer-summary a, .jic-mobile-info-banner button',
            ),
          ].every((el) => el.getBoundingClientRect().height >= 44),
        };
      });
      const details = JSON.stringify(size);
      expect(size.stripTransform, details).toBe('none');
      expect(size.pillTransform, details).toBe('none');
      expect(size.top, details).toBe(0);
      expect(size.stripHeight, details).toBeLessThanOrEqual(46);
      expect(Math.abs(size.bottomGap), details).toBeLessThanOrEqual(1);
      expect(size.brandBesideNavigation, details).toBe(true);
      expect(size.pillBelowNav, details).toBe(true);
      expect(size.pillFits, details).toBe(true);
      expect(size.pillHeight, details).toBeLessThanOrEqual(100);
      expect(size.overflow, details).toBe(false);
      expect(size.targets, details).toBe(true);
    }).toPass({ timeout: 5000 });
  }
  await page.getByRole('button', { name: 'Pause rolling updates' }).click();
  await expect(page.locator('.jic-ticker-track')).toHaveCSS('animation-name', 'none');
  await expect(page.getByRole('button', { name: 'Resume rolling updates' })).toBeVisible();
  // The two shared surfaces must stay usable when a ticker control receives focus.
  await expect(page.locator('#jic-prayer-dock')).toBeVisible();
  await expect(page.locator('#jic-prayer-dock')).not.toHaveAttribute('inert');
  await page.screenshot({ path: testInfo.outputPath('mobile-ticker-timetable-pill.png') });
  await page
    .locator('#jic-prayer-dock')
    .getByRole('link', { name: 'Full timetable', exact: true })
    .click();
  await expect(page).toHaveURL('/prayer-times');
  await expect(page.getByRole('heading', { name: 'Salah times', exact: true })).toBeVisible();
  await expect(page.locator('#jic-prayer-dock')).toHaveCount(0);
  await expect(page.locator('.jic-mobile-info-banner')).toHaveCount(0);
  await expect(page.locator('.jic-app-companion')).toHaveCount(0);
  // Keep ticker motion and safe-area coverage on a page that still uses the shared bars.
  await page.goto('/projects');
  await page.getByRole('button', { name: 'Show prayer times', exact: true }).click();
  await page.getByRole('button', { name: 'Pause rolling updates' }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.jic-ticker-track')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.jic-ticker-motion')).toBeHidden();
  await expect(page.locator('.jic-ticker-window')).toHaveCSS('overflow-x', 'auto');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: 'Resume rolling updates' }).click();
  await expect(page.locator('.jic-ticker-track')).toHaveCSS('animation-name', 'jic-info-roll');
  await navigation.getByRole('button', { name: 'Open navigation menu' }).click();
  await expect(page.locator('#jic-site-menu a[href="/search"]')).toHaveCount(1);
  await page
    .getByRole('dialog', { name: 'Navigation menu' })
    .getByRole('button', { name: 'Appearance', exact: true })
    .click();
  const appearance = page.getByRole('dialog', { name: 'Appearance settings' });
  await appearance.getByRole('button', { name: 'Light', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(appearance.getByRole('button', { name: 'Light', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.keyboard.press('Escape');
  await expect(navigation.getByRole('button', { name: 'Open navigation menu' })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('mobile-ticker-alternate-theme.png') });
  await navigation.getByRole('button', { name: 'Open navigation menu' }).click();
  await expect(page.locator('#jic-site-menu a[href="/portal"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Show prayer times', exact: true }).click();
  await expect(page.locator('#jic-prayer-dock')).toBeVisible();
  if (browserName === 'chromium') {
    const client = await page.context().newCDPSession(page);
    await client.send('Emulation.setSafeAreaInsetsOverride', {
      insets: { top: 47, bottom: 34, left: 0, right: 0 },
    });
    // Visibility is restored before the 160 ms slide-in finishes. Measure the
    // final safe-area position after both shared surfaces have settled.
    await expect(page.locator('.jic-mobile-info-banner')).toHaveCSS('transform', 'none');
    await expect(page.locator('#jic-prayer-dock')).toHaveCSS('transform', 'none');
    const safe = await page.evaluate(() => {
      const strip = document.querySelector('.jic-mobile-info-banner');
      const dock = document.querySelector('#jic-prayer-dock').getBoundingClientRect();
      const nav = document.querySelector('.jic-header-actions').getBoundingClientRect();
      const button = strip.querySelector('button').getBoundingClientRect();
      return {
        topPadding: Number.parseFloat(getComputedStyle(strip).paddingTop),
        stripTop: strip.getBoundingClientRect().top,
        buttonTop: button.top,
        buttonBelowNotch: button.top >= 47,
        homeAbovePill: nav.bottom < dock.top,
        bottomGap: innerHeight - dock.bottom,
      };
    });
    expect(safe.topPadding).toBe(47);
    expect(safe.buttonBelowNotch, JSON.stringify(safe)).toBe(true);
    expect(safe.homeAbovePill, JSON.stringify(safe)).toBe(true);
    expect(Math.abs(safe.bottomGap - 34), JSON.stringify(safe)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath('mobile-emulated-safe-areas.png') });
  }
});
