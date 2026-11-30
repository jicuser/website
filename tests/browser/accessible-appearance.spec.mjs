import { test, expect } from '@playwright/test';

function rgb(value) {
  expect(value).toMatch(/^rgba?\(/);
  return value.match(/[\d.]+/g).map(Number);
}

function contrast(foreground, background) {
  const luminance = (value) => {
    const channels = rgb(value)
      .slice(0, 3)
      .map((channel) => {
        const unit = channel / 255;
        return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
      });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

async function opaqueReadingSurface(locator) {
  await expect(locator).toHaveCSS('backdrop-filter', 'none');
  const pair = await locator.evaluate((node) => {
    const style = getComputedStyle(node);
    return { ink: style.color, surface: style.backgroundColor };
  });
  expect(rgb(pair.surface)[3] ?? 1).toBe(1);
  expect(rgb(pair.ink)[3] ?? 1).toBe(1);
  expect(contrast(pair.ink, pair.surface)).toBeGreaterThanOrEqual(7);
  return pair;
}

for (const theme of ['light', 'dark']) {
  test(`${theme} high contrast uses paired opaque reading surfaces and keeps labelled menu controls`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ contrast: 'more' });
    await page.addInitScript((value) => {
      localStorage.setItem('jic-theme', value);
      localStorage.setItem('jic_glass_enabled', 'true');
      sessionStorage.setItem('jic-salawat-shown', '1');
    }, theme);
    await page.route('**/preview-api/**', (route) =>
      route.fulfill({ contentType: 'application/json', body: '[]' }),
    );
    await page.goto('/');
    const prayer = page.locator('.jic-home-prayer');
    await expect(prayer).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    // The prayer card and navigation have their own paired palettes. Test legibility,
    // opacity and the contrast preference rather than forcing both to one colour.
    const card = await opaqueReadingSurface(prayer);
    await expect(prayer).toHaveCSS('background-image', 'none');
    const headingInk = await prayer
      .getByRole('heading', { level: 2 })
      .evaluate((node) => getComputedStyle(node).color);
    expect(contrast(headingInk, card.surface)).toBeGreaterThanOrEqual(7);
    const dateInk = await prayer
      .locator('.jic-card-date small')
      .evaluate((node) => getComputedStyle(node).color);
    expect(contrast(dateInk, card.surface)).toBeGreaterThanOrEqual(4.5);
    await expect(page.locator('.jic-page-backdrop')).toBeHidden();
    const canvas = await opaqueReadingSurface(page.locator('.jic-home-route'));
    const heroInk = await page
      .locator('.jic-hero h1')
      .evaluate((node) => getComputedStyle(node).color);
    expect(contrast(heroInk, canvas.surface)).toBeGreaterThanOrEqual(7);
    const banner = page.locator('.jic-mobile-info-banner');
    await expect(banner).toHaveAttribute('aria-label', 'Community updates');
    await expect(banner).toBeVisible();
    await page.evaluate(() => scrollTo(0, 600));
    await expect(page.locator('html')).toHaveAttribute('data-prayer-dock-hidden', 'true');
    await expect(banner).toHaveAttribute('aria-hidden', 'true');
    await page.evaluate(() => scrollTo(0, 0));
    await expect(banner).not.toHaveAttribute('aria-hidden', 'true');
    await expect(banner).toBeVisible();
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    const menu = page.getByRole('dialog', { name: 'Navigation menu' });
    await opaqueReadingSurface(menu);
    await menu.getByRole('button', { name: 'Appearance', exact: true }).click();
    const settings = page.getByRole('dialog', { name: 'Appearance settings' });
    await expect(settings.getByRole('button', { name: 'Light', exact: true })).toBeVisible();
    await expect(settings.getByRole('button', { name: 'Dark', exact: true })).toBeVisible();
    await expect(
      settings.getByRole('button', { name: theme === 'dark' ? 'Dark' : 'Light', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    const transparency = settings.getByRole('switch', { name: 'Transparency' });
    await expect(transparency).toHaveAttribute('aria-checked', 'true');
    await opaqueReadingSurface(settings);
    await transparency.click();
    await expect(transparency).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('html')).toHaveAttribute('data-surface', 'solid');
    await opaqueReadingSurface(settings);
    await settings.getByRole('button', { name: 'All pages', exact: true }).click();
    await expect(menu).toBeVisible();
  });
}
