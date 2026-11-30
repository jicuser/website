import { test, expect } from '@playwright/test';
import { normalisePrayerLayoutOptions } from '../../src/features/prayer-spaces/layout.js';

const actor = {
  id: '81000000-0000-4000-8000-000000000001',
  display_name: 'Layout editor',
  is_owner: true,
  is_active: true,
  permissions: [],
  staff_kinds: [],
};
async function fixture(page, { signedIn = false } = {}) {
  const config = { layout: normalisePrayerLayoutOptions() };
  const state = { writes: [], errors: [], config };
  page.on('pageerror', (error) => state.errors.push(error.message));
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  await page.route('**/*', (route) =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );
  await page.route('**/preview-api/**', (route) => {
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
    await page.getByLabel('Email address').fill('editor@example.invalid');
    await page.getByLabel('Password', { exact: true }).fill('Local testing passphrase');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.locator('.admin-toolbar')).toBeVisible();
  }
  return state;
}

test('selecting a space reveals one compact glass and donation workspace on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await fixture(page);
  await page.goto('/fund-a-prayer-space');
  await page
    .getByRole('button', { name: 'B-006. Prayer space. Select prayer space.', exact: true })
    .click();
  const panel = page.getByRole('complementary', { name: 'Selected prayer space', exact: true });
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
