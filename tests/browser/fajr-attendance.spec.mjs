import { test, expect } from '@playwright/test';
import { sitewideFixture, staffId } from './helpers/sitewideFixture.mjs';

const sessionId = '20000000-0000-4000-8000-000000000001';
const seasonId = '20000000-0000-4000-8000-000000000002';
const recordId = '20000000-0000-4000-8000-000000000003';
const token = 'a'.repeat(32);
const season = {
  id: seasonId,
  title: 'Winter mornings',
  starts_on: '2026-12-19',
  ends_on: '2027-01-03',
  prize_note: '',
  enabled: true,
  version: 1,
};
const session = {
  id: sessionId,
  season_id: seasonId,
  date: '2026-12-19',
  open: true,
  closes_at: '2026-12-19T08:30:00Z',
};

async function attendanceFixture(page, { signedIn = true, fail = false, staff = false } = {}) {
  await page.clock.setFixedTime(new Date('2026-12-19T07:30:00Z'));
  const state = await sitewideFixture(page, {
    signedIn,
    owner: staff,
    tables: {
      get_my_profile: {
        id: staffId,
        display_name: 'Example child',
        is_active: true,
        is_owner: staff,
        permissions: [],
        staff_kinds: [],
        member_kind: 'member',
      },
    },
  });
  state.records = [];
  state.submits = [];
  await page.route('**/preview-api/rest/v1/rpc/*', async (route) => {
    const request = route.request();
    const rpc = new URL(request.url()).pathname.split('/').at(-1);
    const body = request.postDataJSON();
    if (rpc === 'read_fajr_attendance')
      return route.fulfill({
        json: {
          display_name: 'Example child',
          profiles: [{ id: 'self', display_name: 'My attendance' }],
          seasons: [season],
          sessions: [session],
          attendance: state.records,
        },
      });
    if (rpc === 'record_fajr_attendance') {
      state.submits.push(body);
      if (fail)
        return route.fulfill({
          status: 400,
          json: { message: 'This check-in code has expired. Scan the current code at the masjid.' },
        });
      if (!state.records.length)
        state.records.push({
          id: recordId,
          session_id: sessionId,
          status: body.p_token ? 'verified' : 'pending',
          source: body.p_token ? 'qr' : 'self',
          version: 1,
        });
      return route.fulfill({ json: state.records[0] });
    }
    if (rpc === 'issue_fajr_pass')
      return route.fulfill({
        json: { token, expires_at: '2026-12-19T07:40:00Z', display_name: 'Example child' },
      });
    if (rpc === 'manage_fajr_attendance')
      return route.fulfill({
        json: {
          seasons: [season],
          sessions: [session],
          attendance: [
            {
              id: recordId,
              session_id: sessionId,
              season_id: seasonId,
              date: session.date,
              display_name: 'Example child',
              status: 'pending',
              source: 'self',
              version: 1,
            },
          ],
        },
      });
    if (rpc === 'open_fajr_session')
      return route.fulfill({
        json: {
          session_id: sessionId,
          token,
          token_expires_at: '2026-12-19T07:32:00Z',
          closes_at: session.closes_at,
        },
      });
    return route.fallback();
  });
  return state;
}

for (const width of [390, 1280])
  test(`Fajr check-in saves a verified badge at ${width}px and retry never displays a duplicate`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const state = await attendanceFixture(page);
    await page.goto(`/fajr-club?checkin=${sessionId}&code=${token}`);
    const attendance = page.locator('#fajr-attendance');
    await expect(attendance.getByRole('heading', { name: 'Attendance badges' })).toBeVisible();
    await attendance.getByRole('button', { name: 'Confirm check-in', exact: true }).click();
    await expect(attendance.locator('.fajr-attendance-badge')).toHaveCount(1);
    await expect(attendance.getByRole('status')).toContainText('Attendance verified');
    await attendance.getByRole('button', { name: 'Confirm check-in', exact: true }).click();
    await expect(attendance.locator('.fajr-attendance-badge')).toHaveCount(1);
    expect(
      state.submits.every(
        (body) =>
          body.p_subject === 'self' && body.p_session === sessionId && body.p_token === token,
      ),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    expect(state.errors).toEqual([]);
  });

test('self-recorded attendance stays pending and does not display a verified badge', async ({
  page,
}) => {
  const state = await attendanceFixture(page);
  await page.goto('/fajr-club');
  const attendance = page.locator('#fajr-attendance');
  await attendance.getByRole('combobox', { name: 'Club morning' }).selectOption(sessionId);
  await attendance.getByRole('button', { name: 'Send for review' }).click();
  await expect(attendance.locator('.fajr-attendance-notice[role="status"]')).toHaveText(
    'Attendance sent to the club team for review.',
  );
  await expect(attendance.locator('.fajr-attendance-badge')).toHaveCount(0);
  expect(state.submits).toHaveLength(1);
  expect(state.submits[0].p_token).toBeUndefined();
  await expect(attendance).toContainText('1 awaiting review');
});

test('an expired scan shows recovery instructions without awarding a badge', async ({ page }) => {
  await attendanceFixture(page, { fail: true });
  await page.goto(`/fajr-club?checkin=${sessionId}&code=${token}`);
  const attendance = page.locator('#fajr-attendance');
  await attendance.getByRole('button', { name: 'Confirm check-in', exact: true }).click();
  await expect(attendance.getByRole('alert')).toContainText('expired');
  await expect(attendance.locator('.fajr-attendance-badge')).toHaveCount(0);
});

test('a denied child profile can return to own attendance without displaying the previous badges', async ({
  page,
}) => {
  const state = await attendanceFixture(page);
  const childId = '20000000-0000-4000-8000-000000000004';
  const reads = [];
  await page.route('**/preview-api/rest/v1/rpc/read_fajr_attendance', async (route) => {
    const subject = route.request().postDataJSON().p_subject;
    reads.push(subject);
    if (subject === childId)
      return route.fulfill({
        status: 400,
        json: { message: 'This child’s Fajr account access is unavailable.' },
      });
    return route.fulfill({
      json: {
        display_name: 'Example parent',
        profiles: [
          { id: 'self', display_name: 'My attendance' },
          { id: childId, display_name: 'Linked child' },
        ],
        seasons: [season],
        sessions: [session],
        attendance: [{ id: recordId, session_id: sessionId, status: 'verified', version: 1 }],
      },
    });
  });
  await page.goto('/fajr-club');
  const attendance = page.locator('#fajr-attendance');
  await expect(attendance.locator('.fajr-attendance-badge')).toHaveCount(1);
  await attendance.getByRole('combobox', { name: 'Profile', exact: true }).selectOption(childId);
  await expect(attendance.getByRole('alert')).toContainText('Attendance is unavailable');
  await expect(attendance.locator('.fajr-attendance-badge')).toHaveCount(0);
  await expect(attendance).not.toContainText('Example parent');
  await attendance.getByRole('button', { name: 'My attendance', exact: true }).click();
  await expect(attendance.getByRole('combobox', { name: 'Profile', exact: true })).toHaveValue(
    'self',
  );
  await expect(attendance.locator('.fajr-attendance-badge')).toHaveCount(1);
  await expect(attendance).toContainText('Example parent');
  await expect(attendance.getByRole('alert')).toHaveCount(0);
  expect(reads.filter((subject, index) => subject !== reads[index - 1])).toEqual([
    'self',
    childId,
    'self',
  ]);
  expect(state.submits).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('the personal pass uses a local QR and native dialog keyboard controls', async ({ page }) => {
  const state = await attendanceFixture(page);
  await page.goto('/fajr-club');
  await page.locator('#fajr-attendance').getByRole('button', { name: 'Show my pass' }).click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('img', { name: 'Personal check-in pass for club staff' }),
  ).toHaveAttribute('src', /^data:image\/png/);
  await expect(dialog).toContainText('Expires in 10 minutes');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(state.errors).toEqual([]);
});

test('the public invitation opens the designed poster dialog on request', async ({ page }) => {
  const state = await attendanceFixture(page, { signedIn: false });
  await page.goto('/fajr-club/invite');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Share invitation', exact: true }).click();
  const poster = dialog.getByRole('img', {
    name: 'Rijāl ul-Fajr. Men of Fajr. Join us for Fajr at Jamatia Islamic Centre.',
    exact: true,
  });
  await expect(poster).toHaveAttribute('src', '/social/fajr-club-invite.svg');
  await expect(dialog.getByRole('img')).toHaveCount(1);
  await expect(dialog.getByRole('link', { name: 'Download', exact: true })).toHaveAttribute(
    'href',
    '/social/fajr-club-invite.png',
  );
  await expect(dialog.getByRole('button', { name: 'Share invitation' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(state.errors).toEqual([]);
});

test('staff opens a check-in screen without exposing the register inside it', async ({ page }) => {
  const state = await attendanceFixture(page, { staff: true });
  await page.goto('/admin?section=fajr_club');
  const manager = page.locator('.fajr-attendance-manager');
  await manager.getByRole('button', { name: 'Display new code' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Fajr check-in' })).toBeVisible();
  await expect(dialog.getByRole('img', { name: 'Masjid Fajr check-in QR code' })).toHaveAttribute(
    'src',
    /^data:image\/png/,
  );
  await expect(dialog).not.toContainText('Example child');
  expect(state.errors).toEqual([]);
});
