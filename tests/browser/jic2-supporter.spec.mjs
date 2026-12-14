import { test, expect } from '@playwright/test';

// Supporter tiers must not start charges or change account permissions.
test('member supporter intent opens the real monthly giving planner without a payment', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  await page.goto('/donate?supporter=10');
  await expect(page.getByRole('heading', { name: 'Donate', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Monthly', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('textbox', { name: 'Donation amount in pounds' })).toHaveValue('10');
  await expect(page.getByText(/not an active paid membership/i)).toBeVisible();
  await expect(page.getByText(/Nothing is charged on this page/i)).toBeVisible();
  expect(errors).toEqual([]);
});

test('unknown supporter amounts cannot silently preselect monthly giving', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  await page.goto('/donate?supporter=500');
  await expect(page.getByRole('button', { name: 'One off', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('textbox', { name: 'Donation amount in pounds' })).toHaveValue('20');
  await expect(page.getByText(/not an active paid membership/i)).toHaveCount(0);
});
