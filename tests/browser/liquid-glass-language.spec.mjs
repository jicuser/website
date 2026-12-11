import { test, expect } from '@playwright/test';

function contrast(foreground, background) {
  const luminance = (colour) => {
    const channels = colour
      .match(/[\d.]+/g)
      .slice(0, 3)
      .map((value) => {
        const unit = Number(value) / 255;
        return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
      });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

async function openPublic(page, theme, path) {
  await page.addInitScript((value) => {
    localStorage.setItem('jic-theme', value);
    sessionStorage.setItem('jic-salawat-shown', '1');
  }, theme);
  await page.route('**/preview-api/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: '[]',
    }),
  );
  await page.goto(path);
}

for (const theme of ['light', 'dark']) {
  test(`${theme} giving and service controls share clear selected states`, async ({ page }) => {
    await openPublic(page, theme, '/donate');
    const material = (node) => {
      const style = getComputedStyle(node);
      return {
        background: style.backgroundColor,
        sheen: style.backgroundImage,
        colour: style.color,
      };
    };
    const action = page.getByRole('button', { name: 'One off', exact: true });
    await expect(action).toBeVisible();
    await expect(action).toHaveAttribute('aria-pressed', 'true');
    const navigation = await action.evaluate(material);
    expect(navigation.sheen).toBe('none');
    await page.goto('/services');
    await expect(page.getByRole('heading', { name: 'Community Hub' })).toBeVisible();
    const choice = page
      .getByRole('group', { name: 'Filter services' })
      .getByRole('button', { name: 'Learning' });
    await expect(choice).toHaveAttribute('aria-pressed', 'false');
    const unselected = await choice.evaluate(material);
    await choice.click();
    await expect(choice).toHaveAttribute('aria-pressed', 'true');
    const selected = await choice.evaluate(material);
    expect(selected.sheen).toBe('none');
    expect(selected.background).not.toBe(unselected.background);
    expect(selected.background).toMatch(/^rgb\(/);
    expect(contrast(selected.colour, selected.background)).toBeGreaterThanOrEqual(4.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)).toBe(
      false,
    );
  });
}

test('project navigation has one overview and Giving has its own location', async ({ page }) => {
  await openPublic(page, 'dark', '/donate');
  const breadcrumb = page.getByRole('navigation', { name: 'Current section' });
  await expect(breadcrumb).toContainText('Giving');
  await expect(breadcrumb).not.toContainText('Our Masjid Project');
  await expect(page.locator('.ops-giving-hero .ops-actions a')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'General donation', exact: true })).toBeVisible();
  await page.goto('/projects');
  const tabs = page.locator('.jic-unified-subnav');
  await expect(tabs.locator('a[href="/projects/masjid-extension"]')).toHaveCount(0);
  await expect(tabs.locator('a[href="/projects"]')).toHaveCount(1);
});

test('solid appearance keeps hero surfaces opaque', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('jic_glass_enabled', 'false'));
  await openPublic(page, 'light', '/');
  await expect(page.locator('html')).toHaveAttribute('data-surface', 'solid');
  const prayer = page.locator('.jic-home-prayer');
  await expect(prayer).toBeVisible();
  const surface = await prayer.evaluate((node) => ({
    background: getComputedStyle(node).backgroundColor,
    blur: getComputedStyle(node).backdropFilter,
  }));
  expect(surface.background).toMatch(/^rgb\(/);
  expect(surface.blur).toBe('none');
});

test('saved home card photos retain their dark overlay and readable text', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('jic-theme', 'light');
    sessionStorage.setItem('jic-salawat-shown', '1');
  });
  await page.route('**/preview-api/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: route.request().url().includes('/page_content')
        ? JSON.stringify([
            {
              content_key: 'home_tiles',
              content_value: JSON.stringify([
                {
                  key: 'projects',
                  title: 'Our centre, together',
                  text: 'Support the next chapter for JIC.',
                  image: '/optimized/jic-aerial-sunset.webp',
                },
                {
                  key: 'youth',
                  title: 'Young people at JIC',
                  text: 'Learning and friendship in our community.',
                },
              ]),
            },
          ])
        : '[]',
    }),
  );
  await page.goto('/');
  const community = page.getByRole('navigation', { name: 'More from JIC' });
  await expect(community.getByRole('link')).toHaveCount(3);
  const card = community.locator('.jic-home-destination.has-image');
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute('href', '/projects');
  await expect(card.locator('strong')).toHaveText('Our centre, together');
  await expect(card.locator('small')).toHaveText('Support the next chapter for JIC.');
  const youth = community.locator('a[href="/youth"]');
  await expect(youth).toContainText('Young people at JIC');
  await expect(youth.locator('small')).toHaveText('Learning and friendship in our community.');
  await expect(youth).not.toHaveClass(/jic-home-destination/);
  const material = await card.evaluate((node) => ({
    background: getComputedStyle(node).backgroundImage,
    colour: getComputedStyle(node).color,
  }));
  expect(material.background).toContain('jic-aerial-sunset.webp');
  expect(material.background).toContain('linear-gradient');
  expect(material.colour).toBe('rgb(244, 246, 250)');
});
