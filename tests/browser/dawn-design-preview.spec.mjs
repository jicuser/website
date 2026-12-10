import { test, expect } from '@playwright/test';
import { screens } from '../../public/design-preview/catalog.js';

async function openPreview(page, id = 'home', width = 1440) {
  const errors = [];
  const backend = [];
  const writes = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/\/preview-api\/|supabase\.|\/rest\/v1\//.test(request.url())) backend.push(request.url());
    if (!['GET', 'HEAD'].includes(request.method())) writes.push(request.method());
  });
  await page.setViewportSize({ width, height: 1000 });
  await page.goto(`/design-preview/index.html#${id}`);
  const preview = page.frameLocator('#screen-frame');
  await expect(preview.locator(`[data-screen-id="${id}"]`)).toBeVisible();
  return { preview, errors, backend, writes };
}

for (const area of ['public', 'members', 'admin']) {
  test(`every ${area} design has a rendered phone layout without live backend access`, async ({
    page,
  }) => {
    test.setTimeout(60000);
    const inArea = screens.filter((screen) => screen.area === area);
    const { preview, errors, backend, writes } = await openPreview(page, inArea[0].id);
    await page.getByRole('button', { name: 'Phone', exact: true }).click();
    for (const screen of inArea) {
      await page.getByRole('combobox', { name: 'Screen', exact: true }).selectOption(screen.id);
      await expect(preview.locator(`[data-screen-id="${screen.id}"]`)).toBeVisible();
      await expect(preview.getByText(/Design preview · example content/)).toBeVisible();
      expect(
        await preview
          .locator('body')
          .evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        screen.id,
      ).toBe(true);
      await expect(preview.locator('body')).not.toContainText('undefined');
    }
    expect(errors).toEqual([]);
    expect(backend).toEqual([]);
    expect(writes).toEqual([]);
  });
}

test('the gallery keeps real desktop and phone viewports, shareable selection and keyboard focus', async ({
  page,
}) => {
  const { preview, errors } = await openPreview(page, 'child-home', 390);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(preview.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.getByRole('combobox', { name: 'Screen', exact: true })).toHaveValue(
    'child-home',
  );
  expect(await preview.locator('body').evaluate(() => innerWidth)).toBe(1120);
  await page.getByRole('button', { name: 'Phone', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Phone', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect.poll(() => preview.locator('body').evaluate(() => innerWidth)).toBe(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
  const publicArea = page.getByRole('button', { name: /^Public website/ });
  await publicArea.focus();
  await publicArea.press('Enter');
  await expect(page.getByRole('button', { name: /^Public website/ })).toBeFocused();
  await expect(page).toHaveURL(/#home$/);
  await expect(preview.locator('[data-screen-id="home"]')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('combobox', { name: 'Screen', exact: true })).toHaveValue(
    'child-home',
  );
  await expect(preview.locator('[data-screen-id="child-home"]')).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/#home$/);
  await expect(page.getByRole('combobox', { name: 'Screen', exact: true })).toHaveValue('home');
  await expect(preview.locator('[data-screen-id="home"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('account filters open the selected example person and preserve nested visibility choices', async ({
  page,
}) => {
  const { preview, errors, backend, writes } = await openPreview(page, 'accounts');
  const names = preview.getByRole('list', { name: 'Account names', exact: true });
  await expect(names.getByRole('button')).toHaveCount(6);
  await preview
    .getByRole('combobox', { name: 'Account type', exact: true })
    .selectOption('volunteers');
  await expect(names.getByRole('button')).toHaveCount(1);
  await expect(names.getByRole('button')).toHaveAccessibleName('Idris');
  await names.getByRole('button', { name: 'Idris', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Screen', exact: true })).toHaveValue(
    'account-details',
  );
  await expect(
    preview.getByRole('heading', { level: 1, name: 'Idris', exact: true }),
  ).toBeVisible();
  const personal = preview.locator('[data-permission="personal"]');
  await personal.getByRole('button', { name: /Personal progress/ }).click();
  const rijal = personal.getByRole('checkbox', { name: 'Rijal ul Fajir', exact: true });
  await expect(rijal).toBeChecked();
  await rijal.uncheck();
  const enabled = personal.getByRole('checkbox', { name: 'Enable Personal progress', exact: true });
  await enabled.uncheck();
  await expect(rijal).toBeDisabled();
  await enabled.check();
  await expect(rijal).toBeEnabled();
  await expect(rijal).not.toBeChecked();
  await preview.getByRole('button', { name: 'Save preview changes', exact: true }).click();
  await expect(preview.getByRole('status')).toContainText(
    'nothing was sent, published or saved to a real account',
  );
  expect(errors).toEqual([]);
  expect(backend).toEqual([]);
  expect(writes).toEqual([]);
});

test('the booking preview has dates, details and review without creating a request', async ({
  page,
}) => {
  const { preview, errors, backend, writes } = await openPreview(page, 'hall');
  await expect(preview.getByRole('button', { name: 'Continue', exact: true })).toBeDisabled();
  await preview.getByRole('button', { name: 'Day 12, available', exact: true }).click();
  await preview.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(preview.getByRole('heading', { name: 'Your details', exact: true })).toBeVisible();
  await preview.getByRole('textbox', { name: 'Your name', exact: true }).fill('Example Guest');
  await preview.getByRole('button', { name: 'Review request', exact: true }).click();
  await expect(
    preview.getByRole('heading', { name: 'Check your request.', exact: true }),
  ).toBeVisible();
  await preview.getByRole('button', { name: 'Finish preview', exact: true }).click();
  await expect(preview.getByRole('status')).toContainText('No request or message was sent.');
  expect(errors).toEqual([]);
  expect(backend).toEqual([]);
  expect(writes).toEqual([]);
});

test('a child can see independent membership and try a reversible private-progress preview', async ({
  page,
}) => {
  const { preview, errors, backend, writes } = await openPreview(page, 'child-home');
  await expect(preview.locator('main')).toContainText('You do not need to attend madrasah');
  await preview.getByRole('button', { name: 'Open my progress', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Screen', exact: true })).toHaveValue('journey');
  await expect(preview.locator('.step-total')).toHaveText('3');
  await preview.getByRole('button', { name: 'Save today’s step', exact: true }).click();
  await expect(preview.locator('.step-total')).toHaveText('4');
  await expect(preview.locator('#step-status')).toContainText('Your real account is unchanged.');
  await preview.getByRole('button', { name: 'Undo preview step', exact: true }).click();
  await expect(preview.locator('.step-total')).toHaveText('3');
  expect(errors).toEqual([]);
  expect(backend).toEqual([]);
  expect(writes).toEqual([]);
});
