import { test, expect } from '@playwright/test';
import {
  createPrayerLayout,
  normalisePrayerLayoutOptions,
} from '../../src/features/prayer-spaces/layout.js';

const actor = {
  id: '81000000-0000-4000-8000-000000000001',
  display_name: 'Layout editor',
  is_owner: true,
  is_active: true,
  permissions: [],
  staff_kinds: [],
};
async function fixture(page, { signedIn = false, funded = false } = {}) {
  const config = {
    layout: normalisePrayerLayoutOptions(),
    ...(funded ? { campaignSlug: 'prayer-hall', unitTargetPence: 100000 } : {}),
  };
  const state = { writes: [], errors: [], config };
  page.on('pageerror', (error) => state.errors.push(error.message));
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  await page.route('**/*', (route) =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );
  await page.route('**/preview-api/**', (route) => {
    if (new URL(route.request().url()).pathname.endsWith('/rpc/get_my_account_access'))
      return route.fulfill({ json: { features: {}, version: 0, links: [] } });
    const request = route.request(),
      url = new URL(request.url()),
      path = url.pathname;
    let data = [];
    if (path.includes('/auth/v1/token')) {
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const enc = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
      data = {
        user: {
          ...actor,
          email: 'editor@example.invalid',
          role: 'authenticated',
          aud: 'authenticated',
          user_metadata: {},
          app_metadata: {},
        },
        access_token: `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ sub: actor.id, exp })}.test`,
        refresh_token: 'test-only',
        expires_in: 3600,
        expires_at: exp,
        token_type: 'bearer',
      };
    } else if (path.endsWith('/rpc/get_my_profile')) data = actor;
    else if (path.endsWith('/rpc/public_community_campaigns'))
      data = funded
        ? [
            {
              slug: 'prayer-hall',
              status: 'published',
              title: 'Our prayer hall appeal',
              reference: 'JIC-APPEAL',
              target_pence: 10000000,
              raised_pence: 35000,
            },
          ]
        : [];
    else if (path.endsWith('/rpc/public_prayer_space_funding'))
      data = {
        campaign_id: 'test-campaign',
        catalog_ready: true,
        spaces: [
          {
            space_id: 'B-006',
            target_pence: 100000,
            raised_pence: 35000,
            sponsors: [],
          },
          {
            space_id: 'A-001',
            target_pence: 75000,
            raised_pence: 0,
            sponsors: [],
          },
        ],
      };
    else if (path.endsWith('/page_content')) {
      if (request.method() === 'POST') {
        const body = request.postDataJSON();
        state.writes.push(body);
        data = [{ content_key: body.content_key }];
      } else {
        const row = {
          content_key: 'prayer_space_appeal',
          content_value: JSON.stringify(state.config),
        };
        data = request.headers().accept?.includes('vnd.pgrst.object') ? row : [row];
      }
    }
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
  });
  if (signedIn) {
    await page.goto('/admin/login');
    await page.getByLabel('Username or email address').fill('editor@example.invalid');
    await page.getByLabel('Password', { exact: true }).fill('Local testing passphrase');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.locator('.admin-toolbar')).toBeVisible();
  }
  return state;
}

async function expectSimplePublicFlow(page) {
  await expect(page.locator('[aria-label="Space view"]')).toHaveCount(1);
  await expect(
    page.getByRole('complementary', { name: 'Selected prayer space', exact: true }),
  ).toHaveCount(1);
  await expect(page.locator('[aria-label="Space preview"]')).toHaveCount(0);
  await expect(page.locator('[aria-label="Hall view shortcuts"]')).toHaveCount(0);
  const facilities = page.locator('details#hall-facilities');
  await expect(facilities).toHaveCount(1);
  await expect(facilities).not.toHaveAttribute('open');
  expect(
    await facilities.evaluate((node) => {
      const workspace = document.getElementById('explore-spaces');
      return (
        !workspace.contains(node) &&
        Boolean(workspace.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)
      );
    }),
  ).toBe(true);
}

test('selecting a space reveals one compact glass and donation workspace on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = await fixture(page);
  await page.goto('/fund-a-prayer-space');
  await expectSimplePublicFlow(page);
  const space = page.getByRole('button', {
    name: 'B-006. Prayer space. Select prayer space.',
    exact: true,
  });
  await space.scrollIntoViewIfNeeded();
  const panel = page.getByRole('complementary', { name: 'Selected prayer space', exact: true });
  const beforeSelection = await panel.evaluate((node) => node.getBoundingClientRect().top);
  await space.click();
  await expect(panel).toBeFocused();
  await expect
    .poll(() => panel.evaluate((node) => node.getBoundingClientRect().top))
    .toBeLessThan(220);
  expect(await panel.evaluate((node) => node.getBoundingClientRect().top)).toBeLessThan(
    beforeSelection,
  );
  await expect(panel).toHaveCount(1);
  await expect(panel.locator('.jic-space-detail-id')).toHaveText('B-006');
  await expect(panel.locator('.jic-funding-glass')).toHaveCount(1);
  await expect(panel.getByRole('button', { name: 'Donate to JIC', exact: true })).toBeVisible();
  await expect(page.locator('#prayer-contribution')).toHaveCount(1);
  await panel.getByRole('button', { name: 'Separate layers', exact: true }).click();
  await expect(
    panel.getByRole('button', { name: 'Bring layers together', exact: true }),
  ).toBeVisible();
  expect(await panel.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  expect(
    await panel
      .locator('.jic-space-detail-main')
      .evaluate((node) => node.getBoundingClientRect().height),
  ).toBeLessThan(320);
  await panel.getByLabel('Or choose your amount').fill('123.45');
  await expect(panel.locator('.jic-space-preview-amount')).toHaveText('£123.45');
  await expect(panel.locator('.jic-space-contribution-preview')).toHaveAttribute(
    'data-preview-known',
    'false',
  );
  await expect(panel.getByRole('progressbar')).toHaveCount(0);
  await expect(panel.locator('.jic-funding-glass-preview')).toHaveCount(0);
  await expect(panel).not.toContainText('£1,000');
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});

test('a removed space link never previews or proposes a substitute prayer space', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = await fixture(page, { funded: true });
  expect(createPrayerLayout(state.config.layout).slots.some(({ id }) => id === 'B-004')).toBe(true);
  state.config.layout = normalisePrayerLayoutOptions({ frontClearance: 2.2 });
  expect(createPrayerLayout(state.config.layout).slots.some(({ id }) => id === 'B-004')).toBe(
    false,
  );

  let releaseContent;
  const contentReady = new Promise((resolve) => {
    releaseContent = resolve;
  });
  await page.route(/\/preview-api\/rest\/v1\/page_content(?:\?|$)/, async (route) => {
    await contentReady;
    await route.fallback();
  });
  await page.goto('/space?space=B-004#whole-space');
  const panel = page.getByRole('complementary', { name: 'Selected prayer space', exact: true });
  try {
    await expect(panel.getByRole('status')).toHaveText('Checking the linked prayer space…');
    await expect(panel.locator('.jic-space-detail-id')).toHaveCount(0);
  } finally {
    releaseContent();
  }
  await expect(panel.getByRole('status')).toHaveText(
    'This prayer space isn’t on the current hall plan.',
  );
  await expect(panel.locator('.jic-space-detail-id')).toHaveCount(0);
  await expect(panel.locator('#prayer-contribution')).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'Share this space' })).toHaveCount(0);
  await expect(
    panel.getByRole('link', { name: 'Give to the hall without choosing a space' }),
  ).toHaveAttribute('href', '/fundraise/prayer-hall');

  await panel.getByRole('link', { name: 'Choose another space' }).click();
  await page.getByRole('button', { name: 'Floor plan', exact: true }).click();
  await expect(panel.locator('.jic-space-detail-id')).toHaveCount(0);
  await page.getByRole('button', { name: 'Space list', exact: true }).click();
  await page
    .locator('.ps-space-list')
    .getByRole('button', { name: /^B-006/ })
    .click();
  await expect(panel.locator('.jic-space-detail-id')).toHaveText('B-006');
  await page.getByRole('button', { name: '3D hall', exact: true }).click();
  await expect(panel.locator('.jic-space-detail-id')).toHaveText('B-006');
  await panel.getByRole('button', { name: 'Share this space', exact: true }).click();
  await expect(page.getByLabel('Link to this space', { exact: true })).toHaveValue(
    /\/space\?space=B-006#whole-space$/,
  );
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});

test('desktop selection keeps the hall in place and facilities stay optional', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = await fixture(page);
  await page.goto('/fund-a-prayer-space');
  await expectSimplePublicFlow(page);
  const space = page.getByRole('button', {
    name: 'B-006. Prayer space. Select prayer space.',
    exact: true,
  });
  await space.scrollIntoViewIfNeeded();
  const beforeSelection = await page.evaluate(() => window.scrollY);
  await space.click();
  const panel = page.getByRole('complementary', { name: 'Selected prayer space', exact: true });
  await expect(panel).toBeFocused();
  await expect(panel.locator('.jic-space-detail-id')).toHaveText('B-006');
  expect(
    Math.abs((await page.evaluate(() => window.scrollY)) - beforeSelection),
  ).toBeLessThanOrEqual(2);
  const facilities = page.locator('details#hall-facilities');
  await facilities.locator(':scope > summary').click();
  await expect(facilities).toHaveAttribute('open', '');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});

test('typing and presets preview a contribution in the glass and bar without changing received funding', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = await fixture(page, { funded: true });
  await page.goto('/fund-a-prayer-space?space=B-006#whole-space');
  const panel = page.getByRole('complementary', { name: 'Selected prayer space', exact: true });
  const amount = panel.getByLabel('Or choose your amount');
  const meter = panel.getByRole('progressbar', { name: 'Funding for B-006', exact: true });
  const glass = panel.locator('.jic-funding-glass');
  const received = panel.locator('.jic-space-funding-amount');
  await expect(received).toHaveText('£350');
  await expect(meter).toHaveAttribute('aria-valuenow', '45');
  await expect(glass).toHaveAttribute('data-preview-progress', '0.45');
  const receivedHeight = await panel
    .locator('.jic-funding-glass-liquid')
    .getAttribute('data-fill-top');

  await amount.fill('200');
  await expect(panel.locator('.jic-space-preview-amount')).toHaveText('£200');
  await expect(meter).toHaveAttribute('aria-valuenow', '55');
  await expect(glass).toHaveAttribute('data-preview-progress', '0.55');
  await expect(panel).toContainText('£450 would remain');
  await expect(received).toHaveText('£350');
  await expect(panel.locator('.jic-funding-glass-liquid')).toHaveAttribute(
    'data-fill-top',
    receivedHeight,
  );
  await expect(panel.locator('.jic-space-meter-preview')).toHaveCSS('transition-duration', '0s');
  await expect(panel.locator('.jic-funding-glass-preview')).toHaveCSS('animation-name', 'none');

  await panel.getByRole('button', { name: '£50', exact: true }).click();
  await expect(amount).toHaveValue('50');
  await expect(meter).toHaveAttribute('aria-valuenow', '40');
  await expect(glass).toHaveAttribute('data-preview-progress', '0.4');
  await panel.getByRole('button', { name: 'Remaining amount £650', exact: true }).click();
  await expect(meter).toHaveAttribute('aria-valuenow', '100');
  await expect(glass).toHaveAttribute('data-preview-full', 'true');
  await expect(glass).toHaveAttribute('data-funding-full', 'false');
  await expect(panel.locator('.jic-space-funding-status')).toHaveText('Part funded');
  await expect(panel).toContainText('This would reach the space’s target');

  await amount.fill('750');
  await expect(meter).toHaveAttribute('aria-valuenow', '100');
  await expect(panel).toContainText('£100 above this space’s target');
  await expect(received).toHaveText('£350');
  await amount.fill('');
  await expect(meter).toHaveAttribute('aria-valuenow', '35');
  await expect(panel.locator('.jic-funding-glass-preview')).toHaveCount(0);
  await expect(panel.locator('.jic-space-preview-amount')).toHaveText('Choose an amount');

  await amount.fill('100');
  await page
    .getByRole('button', { name: 'A-001. Available. Select prayer space.', exact: true })
    .click();
  await expect(panel.locator('.jic-space-detail-id')).toHaveText('A-001');
  await expect(received).toHaveText('£0');
  await expect(
    panel.getByRole('progressbar', { name: 'Funding for A-001', exact: true }),
  ).toHaveAttribute('aria-valuenow', '13.33');
  await expect(panel.locator('.jic-space-preview-amount')).toHaveText('£100');
  await expect(panel).toContainText('£650 would remain');
  expect(await panel.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});

test('the layout inspector edits the selected feature and the ten-pillar proposal stays a draft until saved', async ({
  page,
}) => {
  const state = await fixture(page, { signedIn: true });
  await page.goto('/admin?section=prayer_space&tab=layout');
  const editor = page.locator('.ps-layout-editor');
  await expect(editor.getByLabel('Selected layout feature')).toBeVisible();
  await editor.getByLabel('Selected layout feature').selectOption('pillars:P2');
  const field = editor.getByLabel('From left wall (m)', { exact: true });
  await expect(field).toHaveValue('8.78');
  await editor
    .getByRole('button', { name: 'Pillar P2. Select or drag to move.', exact: true })
    .press('ArrowRight');
  await expect(field).toHaveValue('8.83');
  expect(state.writes).toEqual([]);
  await editor.getByText('Start a ten-pillar proposal', { exact: true }).click();
  await editor.getByRole('button', { name: 'Review ten-pillar proposal', exact: true }).click();
  await expect(editor).toContainText('This replaces the 5 pillars');
  await editor.getByRole('button', { name: 'Use ten pillars in this draft', exact: true }).click();
  await expect(editor.locator('.ps-editor-preview-heading')).toContainText('10 pillars');
  expect(state.writes).toEqual([]);
  await editor.getByRole('button', { name: 'Undo proposed pillars', exact: true }).click();
  await expect(editor.locator('.ps-editor-preview-heading')).toContainText('5 pillars');
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});

test('a small phone has labelled hall controls and a large Continue after choosing a space', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = await fixture(page);
  await page.goto('/fund-a-prayer-space');
  const dimensions = page.getByRole('button', { name: 'Show dimensions', exact: true });
  await expect(dimensions.getByText('Dimensions', { exact: true })).toBeVisible();
  expect((await dimensions.boundingBox()).height).toBeGreaterThanOrEqual(44);
  const dock = page.getByRole('group', { name: 'Selected prayer space shortcut' });
  await page.getByRole('button', { name: 'Space list', exact: true }).click();
  const space = page.locator('.ps-space-list').getByRole('button', { name: /^B-006/ });
  await space.scrollIntoViewIfNeeded();
  await expect(dock).toHaveCount(0);
  await space.click();
  const panel = page.getByRole('complementary', { name: 'Selected prayer space', exact: true });
  await expect(panel).toBeFocused();
  await panel.getByRole('link', { name: 'Return to the hall', exact: true }).click();
  await expect(dock).toContainText('B-006');
  const next = dock.getByRole('link', { name: 'Continue to contribution', exact: true });
  await expect(next).toBeInViewport({ ratio: 1 });
  expect((await next.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await next.click();
  await expect(page).toHaveURL(/#prayer-contribution$/);
  await expect(panel.locator('.jic-space-detail-id')).toHaveText('B-006');
  expect(state.writes).toEqual([]);
});

test('architectural reference has independent 2D and 3D views without altering saved spaces', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 820 });
  const state = await fixture(page);
  await page.goto('/fund-a-prayer-space');
  await page.getByRole('button', { name: 'Hall outline', exact: true }).click();
  const reference = page.getByRole('figure', { name: 'Architectural hall reference' });
  await expect(reference.getByRole('img', { name: /Traced prayer hall outline/ })).toBeVisible();
  await reference.getByRole('button', { name: '3D', exact: true }).click();
  await expect(reference.getByRole('img', { name: /Three dimensional wireframe/ })).toBeVisible();
  await expect(reference.getByLabel('Rotate hall')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show dimensions' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.getByRole('button', { name: 'Floor plan', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Prayer-space floor plan' })).toBeVisible();
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});
