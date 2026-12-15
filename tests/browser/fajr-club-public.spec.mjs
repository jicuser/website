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
    await expect(club.locator('#fajr-attendance').getByRole('link', { name: 'Request an account' })).toHaveAttribute('href', '/portal?mode=create&next=%2Ffajr-club%23fajr-attendance');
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

    const join = club.getByRole('link', { name: 'Join & collect badges', exact: true });
    await expect(join).toHaveAttribute('href', '/fajr-club#fajr-attendance');
    await expect(
      club.getByRole('heading', { name: 'Dates to be confirmed', exact: true }),
    ).toBeVisible();
    await expect(club.locator('#fajr-mornings')).not.toContainText(
      /2026|every morning|daily breakfast/i,
    );

    const support = club.locator('#fajr-support');
    await expect(support).toContainText(
      'Donate towards breakfast for the children.',
    );
    await expect(
      support.getByRole('link', { name: 'Donate towards breakfast', exact: true }),
    ).toHaveAttribute('href', '/donate?purpose=fajr-breakfast#give');
    await expect(support.locator('a[href="/donate"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    await join.click();
    await expect(page).toHaveURL('/fajr-club#fajr-attendance');
    await club.locator('#fajr-attendance').getByRole('link', { name: 'Request an account' }).click();
    await expect(page.getByRole('heading', { name: 'Request a JIC account' })).toBeVisible();
    expect(new URL(page.url()).searchParams.get('next')).toBe('/fajr-club#fajr-attendance');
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
  await expect(mornings.locator('a[href^="/forms/"], a[href^="/contact"]')).toHaveCount(0);
  expect(state.errors).toEqual([]);
});

for (const [destination, href] of [
  ['secure external link', 'https://example.org/children-breakfast'],
  ['website path', '/contact?topic=children-breakfast'],
]) {
  test(`confirmed mornings retain dates but ignore the old ${destination}`, async ({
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
    await expect(mornings.locator('a[href^="/forms/"], a[href^="/contact"]')).toHaveCount(0);
    await expect(club.locator('#fajr-breakfast')).toContainText(
      'A simple breakfast for children after Fajr on the advertised club mornings.',
    );

    const support = club.locator('#fajr-support');
    await expect(support).toContainText('Donate towards breakfast for the children.');
    const supportLink = support.getByRole('link', {
      name: 'Donate towards breakfast',
      exact: true,
    });
    await expect(supportLink).toHaveAttribute('href', '/donate?purpose=fajr-breakfast#give');
    expect(state.errors).toEqual([]);
    expect(state.writes).toEqual([]);
  });
}

test('an unsafe breakfast support link cannot override the donation route', async ({ page }) => {
  const { club, state } = await openClub(page, {
    supportUrl: 'javascript:alert(document.domain)',
  });
  const support = club.locator('#fajr-support');
  const contact = support.getByRole('link', {
    name: 'Donate towards breakfast',
    exact: true,
  });
  await expect(contact).toHaveAttribute('href', '/donate?purpose=fajr-breakfast#give');
  await contact.click();
  await expect(page).toHaveURL('/donate?purpose=fajr-breakfast#give');
  await expect(page.getByRole('status').filter({ hasText: 'Breakfast donation details have not been published yet.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Tell the team about your donation' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'JIC bank transfer details' })).toHaveCount(0);
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});

test('a published breakfast reference shows bank instructions without taking payment', async ({
  page,
}) => {
  const { club, state } = await openClub(page, { breakfastReference: 'FAJR-TEST' });
  await club.locator('#fajr-support').getByRole('link', { name: 'Donate towards breakfast' }).click();
  await expect(page.getByRole('region', { name: 'JIC bank transfer details' })).toContainText(
    'FAJR-TEST',
  );
  await expect(page.getByText('Nothing is charged here.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: /pay now|checkout/i })).toHaveCount(0);
  expect(state.writes).toEqual([]);
});

test('an invitation opens with the exact published Fajr date, time and family guidance on a phone', async ({
  page,
}) => {
  const breakfastNote = 'Children’s breakfast follows the prayer.';
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.setFixedTime(new Date('2026-12-10T05:00:00Z'));
  const state = await sitewideFixture(page, {
    content: {
      fajr_club_page: JSON.stringify({
        familyNote: 'A parent or guardian stays with each child. Enter at the side door.',
        breakfastText: breakfastNote,
        event: { ...confirmedMorning, endDate: '' },
      }),
    },
    tables: {
      prayer_times: [
        { d_date: '2026-12-10', fajr_begins: '06:18', fajr_jamah: '06:45' },
        { d_date: '2026-12-20', fajr_begins: '06:35', fajr_jamah: '07:15' },
      ],
    },
  });

  await page.goto('/fajr-club/invite');
  const invite = page.getByRole('region', { name: 'Rijāl ul-Fajr', exact: true });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  for (const text of [
    'Sunday, 20 Dec 2026',
    '7:15 AM',
    'A parent or guardian stays with each child. Enter at the side door.',
    breakfastNote,
  ]) {
    await expect(invite.getByText(text, { exact: true })).toBeInViewport({ ratio: 0.98 });
  }
  await expect(invite).not.toContainText(/6:45 AM|6:35 AM/);
  await expect(invite.getByRole('link', { name: 'Join & collect badges' })).toHaveAttribute(
    'href',
    '/fajr-club#fajr-attendance',
  );
  await expect(invite.getByRole('link', { name: /sign in|create an account/i })).toHaveCount(0);
  await page.goto('/fajr-club');
  await expect(page.getByText(breakfastNote, { exact: true })).toBeVisible();
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});

test('the invitation never presents an expired date or personal-link query as the next club morning', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.setFixedTime(new Date('2026-12-24T05:00:00Z'));
  const state = await sitewideFixture(page, {
    content: {
      fajr_club_page: JSON.stringify({ event: confirmedMorning }),
    },
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data) => {
        window.jicSharedInvite = data;
      },
    });
  });

  await page.goto('/fajr-club/invite/?checkin=example&code=example');
  const invite = page.getByRole('region', { name: 'Rijāl ul-Fajr', exact: true });
  await expect(invite.getByText('Dates to be confirmed', { exact: true })).toBeInViewport({
    ratio: 0.98,
  });
  await expect(invite).not.toContainText(/20 Dec 2026|23 Dec 2026|7:15 AM/);
  await expect(invite.getByText('Children’s breakfast on club mornings.', { exact: true })).toBeVisible();
  await expect(invite.getByRole('link', { name: 'Join & collect badges' })).toHaveAttribute(
    'href',
    '/fajr-club#fajr-attendance',
  );

  await invite.getByRole('button', { name: 'Share invitation', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Share invitation', exact: true }).click();
  expect(await page.evaluate(() => window.jicSharedInvite)).toMatchObject({
    url: 'https://www.jicmasjid.org/fajr-club/invite',
  });
  expect(await page.evaluate(() => window.jicSharedInvite.files)).toBeUndefined();
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});

test('a holiday date window does not imply one start time or that every morning is staffed', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-10T05:00:00Z'));
  await sitewideFixture(page, {
    content: {
      fajr_club_page: JSON.stringify({
        event: {
          ...confirmedMorning,
          details: 'The club meets on 20 and 23 December only.',
        },
      }),
    },
    tables: { prayer_times: [{ d_date: '2026-12-20', fajr_jamah: '07:15' }] },
  });
  await page.goto('/fajr-club/invite');
  const invite = page.getByRole('region', { name: 'Rijāl ul-Fajr', exact: true });
  await expect(invite).toContainText('20 Dec 2026');
  await expect(invite).toContainText('23 Dec 2026');
  await expect(invite).toContainText('The club meets on 20 and 23 December only.');
  await expect(invite).not.toContainText(/7:15 AM|every morning/i);
  await expect(
    invite.getByRole('link', { name: 'Check Fajr times for your date' }),
  ).toHaveAttribute('href', '/prayer-times/monthly');
});
