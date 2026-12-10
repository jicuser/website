import { test, expect } from '@playwright/test';
import { sitewideFixture } from './helpers/sitewideFixture.mjs';

const confirmedMorning = {
  enabled: true,
  title: 'Winter holiday Fajr morning',
  startDate: '2026-12-20',
  endDate: '2026-12-23',
  venue: 'Jamatia Islamic Centre',
  details: 'Published holiday morning details from the JIC team.',
  registrationUrl: '/contact?topic=holiday-fajr',
  registrationLabel: 'Ask about these mornings',
};

async function openClub(page, config = {}) {
  await page.clock.setFixedTime(new Date('2026-12-10T05:00:00Z'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = await sitewideFixture(page, {
    content: {
      fajr_club_page: JSON.stringify({ title: 'Holiday Rijal ul Fajir', ...config }),
    },
  });
  await page.goto('/fajr-club');
  const club = page.locator('.fajr-club-page');
  // Wait for saved content so negative checks cannot pass against the initial defaults.
  await expect(club.getByRole('heading', { level: 1 })).toHaveText('Holiday Rijal ul Fajir');
  return { club, state };
}

for (const [layout, viewport] of [
  ['mobile', { width: 390, height: 844 }],
  ['desktop', { width: 1440, height: 1000 }],
]) {
  test(`families can find holiday Fajr details without an account on ${layout}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const { club, state } = await openClub(page, {
      // Existing personal-journey settings must not turn the public page into an account funnel.
      showJourney: true,
      showLearning: true,
      showBadges: true,
    });

    await expect(club).toContainText(/school holidays/i);
    await expect(club).toContainText(/parent or guardian.*stay/i);
    await expect(club).toContainText(/breakfast.*children only/i);
    await expect(club).toContainText(/no (JIC )?account (is )?(needed|required)/i);
    await expect(
      club.getByRole('link', { name: /request.*account|sign in|my.*journey|my.*badges/i }),
    ).toHaveCount(0);
    await expect(
      club.getByRole('heading', { name: /my journey|learn a little|my badges/i }),
    ).toHaveCount(0);
    await expect(club.getByRole('link', { name: 'Full timetable', exact: true })).toHaveAttribute(
      'href',
      '/prayer-times',
    );

    await club.getByRole('link', { name: 'See holiday dates', exact: true }).click();
    await expect(page).toHaveURL('/fajr-club#fajr-mornings');
    await expect(
      club.getByRole('heading', { name: 'Dates to be confirmed', exact: true }),
    ).toBeVisible();
    await expect(club.locator('#fajr-mornings')).not.toContainText(
      /2026|every morning|daily breakfast/i,
    );

    const support = club.locator('#fajr-support');
    await expect(support).toContainText(/voluntary/i);
    await expect(
      support.getByRole('link', { name: 'Speak to the JIC team', exact: true }),
    ).toHaveAttribute('href', '/contact');
    await expect(support.locator('a[href="/donate"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    expect(state.errors).toEqual([]);
    expect(state.writes).toEqual([]);
  });
}

test('expired holiday dates are replaced with a confirmation notice', async ({ page }) => {
  const { club, state } = await openClub(page, {
    event: {
      ...confirmedMorning,
      title: 'Previous holiday mornings',
      startDate: '2026-10-26',
      endDate: '2026-10-30',
    },
  });
  const mornings = club.locator('#fajr-mornings');
  await expect(mornings.getByRole('heading', { name: 'Dates to be confirmed' })).toBeVisible();
  await expect(mornings).not.toContainText('Previous holiday mornings');
  await expect(mornings).not.toContainText('26 Oct 2026');
  await expect(mornings.getByRole('link', { name: 'Ask about these mornings' })).toHaveCount(0);
  expect(state.errors).toEqual([]);
});

for (const [destination, href] of [
  ['secure external link', 'https://example.org/children-breakfast'],
  ['website path', '/contact?topic=children-breakfast'],
]) {
  test(`confirmed mornings show published details and the configured ${destination}`, async ({
    page,
  }) => {
    const { club, state } = await openClub(page, {
      event: confirmedMorning,
      breakfastText: 'A simple breakfast for children after Fajr on the advertised club mornings.',
      supportText: 'Small voluntary donations help us arrange the children’s breakfast.',
      supportUrl: href,
    });
    const mornings = club.locator('#fajr-mornings');
    await expect(
      mornings.getByRole('heading', { name: confirmedMorning.title, exact: true }),
    ).toBeVisible();
    await expect(mornings).toContainText('20 Dec 2026');
    await expect(mornings).toContainText('23 Dec 2026');
    await expect(mornings).toContainText(confirmedMorning.venue);
    await expect(mornings).toContainText(confirmedMorning.details);
    await expect(mornings.getByRole('heading', { name: 'Dates to be confirmed' })).toHaveCount(0);
    await expect(
      mornings.getByRole('link', { name: confirmedMorning.registrationLabel }),
    ).toHaveAttribute('href', confirmedMorning.registrationUrl);
    await expect(club.locator('#fajr-breakfast')).toContainText(
      'A simple breakfast for children after Fajr on the advertised club mornings.',
    );

    const support = club.locator('#fajr-support');
    await expect(support).toContainText(
      'Small voluntary donations help us arrange the children’s breakfast.',
    );
    const supportLink = support.getByRole('link', {
      name: 'Help with children’s breakfast',
      exact: true,
    });
    await expect(supportLink).toHaveAttribute('href', href);
    if (href.startsWith('https:')) {
      await expect(supportLink).toHaveAttribute('target', '_blank');
      await expect(supportLink).toHaveAttribute('rel', /noopener/);
    }
    expect(state.errors).toEqual([]);
    expect(state.writes).toEqual([]);
  });
}

test('an unsafe breakfast support link falls back to contacting the team', async ({ page }) => {
  const { club, state } = await openClub(page, {
    supportUrl: 'javascript:alert(document.domain)',
  });
  const support = club.locator('#fajr-support');
  const contact = support.getByRole('link', { name: 'Speak to the JIC team', exact: true });
  await expect(contact).toHaveAttribute('href', '/contact');
  await expect(support.getByRole('link', { name: 'Help with children’s breakfast' })).toHaveCount(
    0,
  );
  await contact.click();
  await expect(page).toHaveURL('/contact');
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});
