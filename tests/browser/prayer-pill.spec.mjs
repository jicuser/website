import { test, expect } from '@playwright/test';

async function setup(page, theme, friday = false) {
  await page.clock.install({
    time: new Date(friday ? '2026-10-16T10:00:00Z' : '2026-10-15T10:00:00Z'),
  });
  await page.addInitScript((value) => {
    localStorage.setItem('jic-theme', value);
    sessionStorage.setItem('jic-salawat-shown', '1');
  }, theme);
  await page.route('**/preview-api/**', (route) => {
    const url = new URL(route.request().url());
    const rows = [15, 16].map((day) => ({
      d_date: `2026-10-${day}`,
      fajr_begins: '06:15',
      fajr_jamah: '07:00',
      sunrise: '07:38',
      zuhr_begins: '12:58',
      zuhr_jamah: '13:45',
      asr_begins: '16:14',
      asr_jamah: '16:45',
      maghrib_begins: '18:09',
      maghrib_jamah: '18:09',
      isha_begins: '19:21',
      isha_jamah: '20:00',
      jummah_1_jamah: '13:20',
    }));
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(url.pathname.endsWith('/prayer_times') ? rows : []),
    });
  });
  await page.goto('/');
  await expect(
    page
      .getByRole('complementary', { name: 'Daily prayer timetable' })
      .locator('tbody tr')
      .first()
      .locator('.prayer-clock')
      .first(),
  ).toHaveText('6:15 AM');
}

for (const width of [320, 390]) {
  for (const theme of ['light', 'dark']) {
    test(`begins and Jamaat rows align at ${width}px in ${theme}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 844 });
      await setup(page, theme);
      const card = page.getByRole('complementary', { name: 'Daily prayer timetable' });
      const table = card.getByRole('table', {
        name: /prayer begins and Jamaat times, 12-hour clock, AM\/PM/,
      });
      await expect(table.getByRole('columnheader')).toHaveCount(6);
      await expect(table.getByRole('rowheader')).toHaveText(['Begins', 'Jamaat']);
      await expect(table.locator('tbody tr').first().locator('.prayer-clock')).toHaveText([
        '6:15 AM',
        '12:58 PM',
        '4:14 PM',
        '6:09 PM',
        '7:21 PM',
      ]);
      await expect(table.locator('tbody tr').last().locator('.prayer-clock')).toHaveText([
        '7:00 AM',
        '1:45 PM',
        '4:45 PM',
        '6:09 PM',
        '8:00 PM',
      ]);
      const layout = await table.evaluate((node) => {
        const rows = [...node.querySelectorAll('tbody tr')];
        const cells = [...node.querySelectorAll('td')];
        return {
          height: node.getBoundingClientRect().height,
          rowOffsets: rows.map((row) => {
            const tops = [...row.querySelectorAll('td')].map(
              (cell) => cell.getBoundingClientRect().top,
            );
            return Math.max(...tops) - Math.min(...tops);
          }),
          columnsAlign: [...rows[0].querySelectorAll('td')].every(
            (cell, index) =>
              Math.abs(
                cell.getBoundingClientRect().left -
                  rows[1].querySelectorAll('td')[index].getBoundingClientRect().left,
              ) < 1,
          ),
          fits: cells.every(
            (cell) =>
              cell.querySelector('.prayer-clock').getBoundingClientRect().width <=
              cell.clientWidth + 1,
          ),
          tableFits: node.scrollWidth <= node.parentElement.clientWidth + 1,
          pageFits: document.documentElement.scrollWidth <= innerWidth + 1,
        };
      });
      expect(layout.rowOffsets).toEqual([0, 0]);
      expect(layout.columnsAlign).toBe(true);
      expect(layout.fits).toBe(true);
      expect(layout.tableFits).toBe(true);
      expect(layout.pageFits).toBe(true);
      expect(layout.height).toBeLessThanOrEqual(145);
      const nav = page.getByRole('navigation', { name: 'Quick navigation' });
      await expect(nav.getByRole('link', { name: 'Search site' })).toHaveAttribute(
        'href',
        '/search',
      );
      await expect(nav.getByRole('button', { name: 'Appearance settings' })).toBeVisible();
      await expect(nav.getByRole('button', { name: 'Open navigation menu' })).toBeVisible();
      await expect(card.getByRole('heading', { name: 'Today’s Salah', exact: true })).toBeVisible();
      await expect(page.locator('#jic-prayer-dock')).toHaveCount(0);

      // Changing the day preserves the published rows and makes returning to today explicit.
      await card.getByRole('button', { name: 'Next day', exact: true }).click();
      await expect(card.getByRole('heading', { name: 'Timetable', exact: true })).toBeVisible();
      await expect(card.getByLabel('Choose timetable date', { exact: true })).toHaveValue(
        '2026-10-16',
      );
      await expect(card.getByRole('button', { name: 'Next day', exact: true })).toBeDisabled();
      await card.getByRole('button', { name: 'Back to today', exact: true }).click();
      await expect(card.getByLabel('Choose timetable date', { exact: true })).toHaveValue(
        '2026-10-15',
      );
      await expect(card.getByRole('button', { name: 'Previous day', exact: true })).toBeDisabled();

      await card.getByRole('link', { name: 'Full timetable', exact: true }).click();
      await expect(page).toHaveURL('/prayer-times');
      await expect(page.getByRole('heading', { name: 'Salah times', exact: true })).toBeVisible();
      await expect(page.locator('#jic-prayer-details')).toBeHidden();
      const home = page
        .getByRole('banner')
        .getByRole('link', { name: 'Jamatia Islamic Centre home', exact: true });
      await home.click();
      await expect(page).toHaveURL('/');
      await expect(page.locator('.jic-hero')).toBeVisible();
      expect((await home.boundingBox()).y + (await home.boundingBox()).height).toBeLessThan(
        (await card.boundingBox()).y,
      );
      const documentPosition = () =>
        home.evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return {
            x: rect.x + scrollX,
            y: rect.y + scrollY,
            width: rect.width,
            height: rect.height,
          };
        });
      const before = await documentPosition();
      await page.evaluate(() => scrollTo(0, 500));
      await expect(page.locator('html')).toHaveAttribute('data-prayer-dock-hidden', 'true');
      // Home stays in the branding row; hiding the dock must not move page content.
      expect(await documentPosition()).toEqual(before);
      await page.evaluate(() => scrollTo(0, 400));
      await expect(page.locator('html')).not.toHaveAttribute('data-prayer-dock-hidden', 'true');
      await home.click();
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
      await page.screenshot({ path: testInfo.outputPath(`prayer-pill-${theme}-${width}.png`) });
      await page.goto('/team');
      // Let the legacy address redirect before testing a separate Home navigation.
      await expect(page).toHaveURL('/about#team');
      await home.click();
      await expect(page).toHaveURL('/');
    });
  }
}

test('Friday keeps the Dhuhr start alongside the first Jummah congregation', async ({ page }) => {
  await setup(page, 'dark', true);
  const table = page
    .getByRole('complementary', { name: 'Daily prayer timetable' })
    .getByRole('table');
  await expect(table.getByRole('columnheader', { name: /^Dhuhr/ })).toBeVisible();
  await expect(
    table.locator('tbody tr').first().getByRole('cell').nth(1).locator('.prayer-clock'),
  ).toHaveText('12:58 PM');
  const jummah = table.locator('tbody tr').last().getByRole('cell').nth(1).getByRole('link');
  await expect(jummah).toHaveAccessibleName('Jummah Jamaat: 1st 1:20 PM, 2nd not published');
  await expect(jummah.locator('.prayer-clock')).toHaveText(['1:20 PM', '—']);
  await expect(jummah).toHaveAttribute('href', '/prayer-times/jummah');
});
