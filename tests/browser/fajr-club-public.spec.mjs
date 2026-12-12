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
      // Personal learning settings never gate public dates, joining or breakfast details.
      showJourney: true,
      showLearning: true,
      showBadges: true,
    });

    await expect(club).toContainText(/school holidays/i);
    await expect(club).toContainText(/parent or guardian.*stay/i);
    await expect(club.locator('#fajr-breakfast')).toContainText(
      'Breakfast for the children after Fajr on club mornings.',
    );
    await expect(club).not.toContainText(/no (JIC )?account (is )?(needed|required)/i);
    await expect(
      club.locator('.fajr-hero').getByRole('link', {
        name: /request.*account|sign in|my.*journey|my.*badges/i,
      }),
    ).toHaveCount(0);
    const signIn = club.locator('#fajr-attendance').getByRole('link', {
      name: 'Sign in',
      exact: true,
    });
    await expect(signIn).toBeVisible();
    expect(
      new URL(await signIn.getAttribute('href'), 'https://jic.example').searchParams.get('next'),
    ).toBe('/fajr-club#fajr-attendance');
    await expect(
      club.getByRole('heading', { name: /my journey|learn a little|my badges/i }),
    ).toHaveCount(0);
    await expect(club.getByRole('link', { name: 'Full timetable', exact: true })).toHaveAttribute(
      'href',
      '/prayer-times',
    );

    const join = club.getByRole('link', { name: 'Join us', exact: true });
    await expect(join).toHaveAttribute('href', '/forms/fajr-club-registration');
    await expect(
      club.getByRole('heading', { name: 'Dates to be confirmed', exact: true }),
    ).toBeVisible();
    await expect(club.locator('#fajr-mornings')).not.toContainText(
      /2026|every morning|daily breakfast/i,
    );

    const support = club.locator('#fajr-support');
    await expect(support).toContainText(
      'Donate towards breakfast, provide food or help on a club morning.',
    );
    await expect(
      support.getByRole('link', { name: 'Support breakfast', exact: true }),
    ).toHaveAttribute('href', '/forms/fajr-breakfast-support');
    await expect(support.locator('a[href="/donate"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    await join.click();
    await expect(page).toHaveURL('/forms/fajr-club-registration');
    expect(state.errors).toEqual([]);
    expect(state.writes).toEqual([]);
  });
}

test('saved family attendance guidance appears once in the club morning steps', async ({
  page,
}) => {
  const familyNote = 'Parents stay with children and collect breakfast from the side hall.';
  const { club, state } = await openClub(page, { familyNote });
  await expect(
    club.getByRole('list', { name: 'A club morning' }).getByText(familyNote, { exact: true }),
  ).toBeVisible();
  await expect(club.getByText(familyNote, { exact: true })).toHaveCount(1);
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});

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
      name: 'Support breakfast',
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

test('an unsafe breakfast support link falls back to the breakfast enquiry', async ({ page }) => {
  const { club, state } = await openClub(page, {
    supportUrl: 'javascript:alert(document.domain)',
  });
  const support = club.locator('#fajr-support');
  const contact = support.getByRole('link', {
    name: 'Support breakfast',
    exact: true,
  });
  await expect(contact).toHaveAttribute('href', '/forms/fajr-breakfast-support');
  await contact.click();
  await expect(page).toHaveURL('/forms/fajr-breakfast-support');
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});
