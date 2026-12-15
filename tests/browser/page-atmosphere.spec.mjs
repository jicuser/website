import { test, expect } from '@playwright/test';
import { sitewideFixture } from './helpers/sitewideFixture.mjs';

const preferenceKey = 'jic-background-effects';

test('visitor can pause and hide decoration, and the choice survives a reload', async ({
  page,
}) => {
  const state = await sitewideFixture(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/fajr-club');
  const layer = page.locator('.fajr-hero .jic-hero-atmosphere');
  await expect(layer).toHaveAttribute('data-effect', 'stars');
  await expect(layer).toHaveAttribute('data-animated', 'true');
  expect(await layer.evaluate((element) => getComputedStyle(element).pointerEvents)).toBe('none');
  await page.getByRole('button', { name: 'Pause background animation', exact: true }).click();
  await expect(layer).toHaveAttribute('data-animated', 'false');
  expect(await page.evaluate((key) => localStorage.getItem(key), preferenceKey)).toBe('still');
  await page.reload();
  await expect(layer).toHaveAttribute('data-animated', 'false');
  await page.getByRole('button', { name: 'Hide background effects', exact: true }).click();
  await expect(layer).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Show background effects', exact: true }),
  ).toBeVisible();
  await expect(layer).toHaveCount(0);
  await page.getByRole('button', { name: 'Show background effects', exact: true }).click();
  await expect(layer).toHaveAttribute('data-animated', 'false');
  await page.getByRole('link', { name: 'Join & collect badges', exact: true }).click();
  await expect(page).toHaveURL('/fajr-club#fajr-attendance');
  await expect(page.locator('#fajr-attendance').getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('reduced-motion keeps effects static while preserving the option to hide them', async ({
  page,
}) => {
  const state = await sitewideFixture(page, { content: { 'page-effect:/fajr-club': 'snow' } });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/fajr-club');
  const layer = page.locator('.fajr-hero .jic-hero-atmosphere');
  await expect(layer).toHaveAttribute('data-effect', 'snow');
  await expect(layer).toHaveAttribute('data-animated', 'false');
  const snow = layer.locator('.jic-atmosphere-snow').first();
  expect(await snow.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
  await expect(
    page.getByRole('button', { name: /follows your reduced motion setting/ }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Hide background effects', exact: true }).click();
  await expect(layer).toHaveCount(0);
  expect(state.errors).toEqual([]);
});

test('page headings use their saved decoration without covering the icon, title or actions', async ({
  page,
}) => {
  const state = await sitewideFixture(page, {
    content: {
      'page-effect:/education': 'lanterns',
      'page-effect:/services': 'stars',
      'page-effect:/pages/effect-preview': 'snow',
    },
    tables: {
      get_site_page: {
        id: '55000000-0000-4000-8000-000000000001',
        slug: 'effect-preview',
        title: 'Learning together',
        body: 'An example programme page for checking its saved background decoration.',
        schedule: 'Please contact the team for session details.',
        placement: '/education/courses',
        kind: 'course',
        registration: 'none',
        form: null,
        published: true,
      },
    },
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/education');
    const heading = page.locator('.jic-page-heading');
    await expect(heading.locator('h1')).toBeVisible();
    await expect(heading.locator('.jic-topic-icon')).toBeVisible();
    await expect(heading.locator('.jic-hero-atmosphere')).toHaveAttribute(
      'data-effect',
      'lanterns',
    );
    await expect(heading.getByRole('button', { name: 'Hide background effects' })).toBeVisible();
    const [copy, icon, controls] = await Promise.all([
      heading.locator('.jic-page-heading-copy').boundingBox(),
      heading.locator('.jic-page-symbol').boundingBox(),
      heading.locator('.jic-atmosphere-controls').boundingBox(),
    ]);
    expect(controls.y).toBeGreaterThanOrEqual(Math.max(copy.y + copy.height, icon.y + icon.height));
    expect((await heading.locator('.jic-topic-icon').boundingBox()).width).toBeGreaterThanOrEqual(
      44,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    for (const [path, selector, effect] of [
      ['/services', '.community-hub-hero', 'stars'],
      ['/pages/effect-preview', '.programme-topic-heading', 'snow'],
    ]) {
      await page.goto(path);
      const header = page.locator(selector);
      await expect(header.locator('h1')).toBeVisible();
      await expect(header.locator('.jic-hero-atmosphere')).toHaveAttribute('data-effect', effect);
      await expect(header.getByRole('button', { name: 'Hide background effects' })).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      ).toBe(true);
    }
  }
  expect(state.errors).toEqual([]);
});

test('decoration save reports backend rejection, keeps the choice, then saves only its page setting', async ({
  page,
}) => {
  const state = await sitewideFixture(page, {
    signedIn: true,
    owner: false,
    permissions: ['content'],
  });
  let effect = 'stars';
  let failSave = true;
  const writes = [];
  await page.route('**/preview-api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (!url.pathname.endsWith('/page_content')) return route.fallback();
    const key = 'page-effect:/fajr-club';
    if (request.method() === 'GET') {
      if (url.searchParams.get('content_key') === `eq.${key}`)
        return route.fulfill({ json: { content_value: effect } });
      if (url.searchParams.get('content_key') === 'eq.fajr_club_page')
        return route.fulfill({ json: { content_value: '{}' } });
      return route.fulfill({ json: [{ content_key: key, content_value: effect }] });
    }
    const body = request.postDataJSON();
    writes.push(body);
    if (failSave)
      return route.fulfill({ status: 503, json: { message: 'Decoration save rejected.' } });
    effect = body.content_value;
    return route.fulfill({ json: [{ content_key: key }] });
  });
  await page.goto('/admin?section=fajr_club');
  const picker = page.locator('.jic-effect-picker');
  const choice = picker.getByRole('combobox', { name: 'Background detail', exact: true });
  await expect(choice).toHaveValue('stars');
  await choice.selectOption('snow');
  await picker.getByRole('button', { name: 'Save decoration', exact: true }).click();
  await expect(picker.getByRole('alert')).toContainText('Decoration save rejected.');
  await expect(choice).toHaveValue('snow');
  await expect(picker.getByText('Page decoration saved.', { exact: true })).toHaveCount(0);
  failSave = false;
  await picker.getByRole('button', { name: 'Save decoration', exact: true }).click();
  await expect(picker.getByRole('status')).toHaveText('Page decoration saved.');
  expect(writes).toHaveLength(2);
  expect(writes[1]).toMatchObject({
    content_key: 'page-effect:/fajr-club',
    content_value: 'snow',
    content_type: 'text',
  });
  await page.goto('/fajr-club');
  await expect(page.locator('.fajr-hero .jic-hero-atmosphere')).toHaveAttribute(
    'data-effect',
    'snow',
  );
  expect(state.errors).toEqual([]);
});
