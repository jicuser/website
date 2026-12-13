import { test, expect } from '@playwright/test';

async function openHome(page, width) {
  await page.setViewportSize({ width, height: 844 });
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  await page.route('**/preview-api/**', (route) =>
    route.fulfill({ contentType: 'application/json', body: '[]' }),
  );
  await page.goto('/');
}

const primaryActions = [
  ['Prayer times', '/prayer-times'],
  ['Book a service', '/services'],
  ['Classes', '/education'],
  ['Donate', '/donate'],
];

for (const [width, height] of [
  [320, 568],
  [390, 844],
]) {
  for (const installed of [false, true]) {
    test(`main home actions are visible without scrolling at ${width}×${height} (${installed ? 'installed' : 'web'})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript((standalone) => {
        sessionStorage.setItem('jic-salawat-shown', '1');
        if (standalone) Object.defineProperty(navigator, 'standalone', { get: () => true });
      }, installed);
      await page.route('**/preview-api/**', (route) =>
        route.fulfill({ contentType: 'application/json', body: '[]' }),
      );
      await page.goto('/');
      if (installed) await expect(page.locator('.jic-app-home')).toBeVisible();
      const quick = page.getByRole('navigation', { name: 'Main actions' });
      await expect(quick.getByRole('link')).toHaveCount(4);
      for (const [name, target] of primaryActions) {
        const link = quick.getByRole('link', { name, exact: true });
        await expect(link).toHaveAttribute('href', target);
        await expect(link).toBeInViewport({ ratio: 1 });
        expect(
          await link.evaluate((el) => {
            const { x, y, width, height } = el.getBoundingClientRect();
            return (
              scrollY === 0 &&
              [8, width / 2, width - 8].every((dx) =>
                [8, height / 2, height - 8].every((dy) =>
                  el.contains(document.elementFromPoint(x + dx, y + dy)),
                ),
              )
            );
          }),
        ).toBe(true);
      }
    });
  }
}

for (const width of [320, 390]) {
  for (const theme of ['light', 'dark']) {
    test(`compact home shortcuts and published Jummah times fit at ${width}px in ${theme}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
      await page.clock.install({ time: new Date('2026-10-15T12:10:00Z') });
      await page.addInitScript((value) => {
        localStorage.setItem('jic-theme', value);
        sessionStorage.setItem('jic-salawat-shown', '1');
      }, theme);
      await page.route('**/preview-api/**', (route) =>
        route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify(
            new URL(route.request().url()).pathname.endsWith('/prayer_times')
              ? [15, 16].map((day) => ({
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
                  jummah_1_start: '13:05',
                  jummah_1_jamah: '13:20',
                  jummah_2_begins: '14:20',
                  jummah_2_jamah: '14:40',
                }))
              : [],
          ),
        }),
      );
      await page.goto('/');
      const shortcuts = page.getByRole('navigation', { name: 'Services and learning' });
      await expect(shortcuts.getByRole('link')).toHaveCount(3);
      await expect(shortcuts.locator('strong')).toHaveText([
        'Live radio',
        'Rijāl ul-Fajr',
        'My JIC',
      ]);
      expect(
        await shortcuts
          .locator('a')
          .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href'))),
      ).toEqual(['/radio', '/fajr-club', '/portal']);
      expect(
        await shortcuts.locator('a').evaluateAll((nodes) =>
          nodes.every((node) => {
            const rect = node.getBoundingClientRect();
            const title = node.querySelector('strong');
            return (
              rect.height >= 44 &&
              rect.height <= 80 &&
              title.scrollWidth <= title.clientWidth + 1 &&
              title.getBoundingClientRect().height <=
                parseFloat(getComputedStyle(title).lineHeight) + 1
            );
          }),
        ),
      ).toBe(true);
      const card = page.getByRole('complementary', { name: 'Daily prayer timetable' });
      await expect(card.getByRole('heading', { name: 'Today’s Salah', exact: true })).toBeVisible();
      const next = card.getByRole('region', { name: 'Next prayer', exact: true });
      await expect(next).toContainText('Dhuhr');
      await expect(next.locator('.prayer-clock')).toHaveText('1:45 PM');
      const mainActions = page.getByRole('navigation', { name: 'Main actions' });
      expect((await next.boundingBox()).y).toBeLessThan((await mainActions.boundingBox()).y);
      for (const [name] of primaryActions) {
        await expect(mainActions.getByRole('link', { name, exact: true })).toBeInViewport({
          ratio: 1,
        });
      }
      const friday = card.getByRole('navigation', { name: 'Prayer links' }).getByRole('link', {
        name: /Jummah Jamaat/,
      });
      await expect(friday.locator('.prayer-clock')).toHaveText(['1:20 PM', '2:40 PM']);
      await expect(friday).toHaveAccessibleName(/1st 1:20 PM, 2nd 2:40 PM/);
      await expect(friday).toHaveAttribute('href', '/prayer-times/jummah');
      await expect(card.getByRole('link', { name: 'Salah alerts', exact: true })).toHaveAttribute(
        'href',
        '/prayer-times/reminders',
      );
      await expect(
        card.getByRole('link', { name: 'Download timetable', exact: true }),
      ).toHaveAttribute('href', '/prayer-times/monthly#phone-wallpaper');
      const layout = await card.evaluate((node) => {
        const links = [...node.querySelectorAll('a')].map((link) => ({
          name: link.getAttribute('aria-label') || link.textContent,
          width: link.clientWidth,
          contentWidth: link.scrollWidth,
        }));
        return {
          height:
            node.getBoundingClientRect().height -
            node.querySelector('.jic-home-primary').getBoundingClientRect().height,
          links,
          fits: links.every((link) => link.contentWidth <= link.width + 1),
          pageFits: document.documentElement.scrollWidth <= innerWidth + 1,
        };
      });
      // The complete card now includes date controls, both time rows and sun times.
      expect(layout.height).toBeLessThanOrEqual(500);
      await expect(page.locator('#jic-prayer-dock')).toHaveCount(0);
      await expect(card.getByRole('columnheader')).toHaveCount(6);
      await expect(card.getByRole('rowheader')).toHaveText(['Begins', 'Jamaat']);
      expect(layout.fits, JSON.stringify(layout.links)).toBe(true);
      expect(layout.pageFits).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`slim-home-${theme}-${width}.png`) });
      await friday.click();
      await expect(page).toHaveURL('/prayer-times#jummah-times');
      await expect(page.getByRole('region', { name: 'Jummah prayer times' })).toBeVisible();
      if (width === 390 && theme === 'light') {
        await page.clock.setFixedTime(new Date('2026-10-16T12:30:00Z'));
        await page.goto('/');
        await expect(next).toContainText('Jummah 2');
        await expect(next.locator('.prayer-clock')).toHaveText('2:40 PM');
        await expect(friday.locator('.prayer-clock').first()).toHaveText('1:20 PM');
      }
    });
  }
}

for (const width of [320, 390]) {
  for (const theme of ['light', 'dark']) {
    test(`installed home shortcuts retain readable labels at ${width}px in ${theme}`, async ({
      page,
    }) => {
      await page.addInitScript((value) => {
        Object.defineProperty(navigator, 'standalone', { configurable: true, value: true });
        localStorage.setItem('jic-theme', value);
      }, theme);
      await openHome(page, width);
      await expect(page.locator('.jic-premium-home')).toHaveClass(/jic-app-home/);
      await expect(page.locator('html')).toHaveAttribute('data-installed-navigation', 'true');
      const shortcuts = page.getByRole('navigation', { name: 'Services and learning' });
      await expect(shortcuts.getByRole('link')).toHaveCount(6);
      await expect(shortcuts.locator('strong')).toHaveText([
        'Live radio',
        'Donate',
        'Learning',
        'Community Hub',
        'Rijāl ul-Fajr',
        'My JIC',
      ]);
      const layout = await shortcuts.getByRole('link').evaluateAll((nodes) =>
        nodes.map((node) => {
          const title = node.querySelector('strong');
          const bounds = node.getBoundingClientRect();
          return {
            label: title.textContent,
            height: bounds.height,
            width: bounds.width,
            fits:
              node.scrollWidth <= node.clientWidth + 1 &&
              title.scrollWidth <= title.clientWidth + 1,
            singleLine:
              title.getBoundingClientRect().height <=
              parseFloat(getComputedStyle(title).lineHeight) + 1,
          };
        }),
      );
      for (const shortcut of layout) {
        expect(shortcut.height, shortcut.label).toBeGreaterThanOrEqual(44);
        expect(shortcut.height, shortcut.label).toBeLessThanOrEqual(80);
        expect(shortcut.width, shortcut.label).toBeGreaterThanOrEqual(44);
        expect(shortcut.fits, shortcut.label).toBe(true);
        expect(shortcut.singleLine, shortcut.label).toBe(true);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      ).toBe(true);
      await shortcuts.getByRole('link', { name: 'Community Hub', exact: true }).click();
      await expect(page).toHaveURL('/services');
      await expect(page.locator('.community-hub')).toBeVisible();
    });
  }
}

for (const width of [320, 390, 1280]) {
  test(`What's on previews stay compact and open complete posters at ${width}px`, async ({
    page,
  }) => {
    await openHome(page, width);
    const cards = page.locator('.programme-feed-row');
    await expect(cards.first()).toBeVisible();
    await cards.first().scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        cards
          .first()
          .locator('img')
          .evaluate((image) => image.naturalWidth),
      )
      .toBeGreaterThan(0);
    const layout = await cards.evaluateAll((nodes) =>
      nodes.map((node) => {
        const poster = node.querySelector('.programme-feed-thumb');
        const copy = node.querySelector(':scope > div');
        return {
          height: node.getBoundingClientRect().height,
          sideBySide: poster.getBoundingClientRect().right <= copy.getBoundingClientRect().left + 1,
          contentFits: copy.scrollWidth <= copy.clientWidth + 1,
        };
      }),
    );
    for (const card of layout) {
      expect(card.height).toBeLessThan(300);
      expect(card.sideBySide).toBe(true);
      expect(card.contentFits).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    await cards
      .first()
      .getByRole('button', { name: /View .* poster/ })
      .click();
    const viewer = page.getByRole('dialog');
    await expect(viewer).toBeVisible();
    await expect(viewer.getByRole('link', { name: 'Open full-size poster' })).toBeVisible();
    await expect(viewer.locator('img')).toHaveCSS('object-fit', 'contain');
    await viewer.getByRole('button', { name: /Close/ }).click();
    await expect(viewer).toBeHidden();
  });
}

test('mobile prayer overview keeps a labelled full timetable link when times are unavailable', async ({
  page,
}) => {
  await openHome(page, 390);
  const card = page.getByRole('complementary', { name: 'Daily prayer timetable' });
  const overview = card.getByRole('link', { name: 'Full timetable', exact: true });
  await expect(overview).toBeVisible();
  await expect(overview).toHaveAttribute('href', '/prayer-times');
  await expect(card.getByRole('heading', { name: 'Today’s Salah', exact: true })).toBeVisible();
  await expect(card.getByRole('status')).toHaveText('No published timetable for today.');
  await expect(card.getByRole('table')).toHaveCount(0);
  await overview.click();
  await expect(page).toHaveURL('/prayer-times');
});

test('a compact announcement opens its complete text at a readable size', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  const body =
    'The centre will hold a community meeting on Friday.\nPlease arrive after the evening prayer to discuss the plans.';
  await page.route('**/preview-api/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(
        new URL(route.request().url()).pathname.endsWith('/page_content')
          ? [
              {
                content_key: 'programme_posters',
                content_value: JSON.stringify([
                  {
                    id: 'community-meeting',
                    kind: 'announcement',
                    title: 'Community meeting',
                    body,
                    images: [],
                    groups: ['home'],
                    to: '/contact',
                  },
                ]),
              },
            ]
          : [],
      ),
    }),
  );
  await page.goto('/');
  const mainActions = page.getByRole('navigation', { name: 'Main actions' });
  await expect(mainActions.getByRole('link')).toHaveCount(4);
  for (const [name] of primaryActions) {
    await expect(mainActions.getByRole('link', { name, exact: true })).toBeInViewport({ ratio: 1 });
  }
  const button = page.getByRole('button', { name: 'View Community meeting notice' });
  await expect(button).toBeVisible();
  await button.click();
  const viewer = page.getByRole('dialog', { name: 'Community meeting' });
  await expect(viewer).toBeVisible();
  await expect(viewer).toContainText(
    'Please arrive after the evening prayer to discuss the plans.',
  );
  await expect(viewer.locator('.jic-announcement-reading')).toHaveCSS('font-size', '16px');
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(button).toBeFocused();
});
