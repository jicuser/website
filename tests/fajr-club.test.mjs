import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_FAJR_CLUB,
  FAJR_LESSONS,
  earnedFajrBadges,
  fajrLink,
  londonFajrDate,
  nextFajrTimes,
  normaliseFajrProgress,
  readFajrClubConfig,
  updateFajrProgress,
  validFajrDate,
  validateFajrClubConfig,
  visibleFajrEvent,
} from '../src/features/fajr-club/model.js';

test('guest Fajr progress is a bounded, non-identifying schema with no prayer or attendance payload', () => {
  assert.deepEqual(
    normaliseFajrProgress(
      {
        version: 1,
        goal: 14,
        name: 'Private child',
        attendance: true,
        prayerRecord: {},
        days: ['2026-06-02', '2026-06-01', '2026-06-01', '2026-02-30', '2027-01-01'],
        lessons: ['dawn', 'unknown', 'dawn'],
      },
      '2026-06-02',
    ),
    { version: 1, goal: 14, days: ['2026-06-01', '2026-06-02'], lessons: ['dawn'] },
  );
  assert.deepEqual(normaliseFajrProgress('{broken', '2026-06-02', 14), {
    version: 1,
    goal: 14,
    days: [],
    lessons: [],
  });
  assert.equal(
    normaliseFajrProgress({ version: 99, days: ['2026-06-01'] }, '2026-06-02').days.length,
    0,
  );
});

test('a daily step is idempotent, undo affects today only, and gaps do not remove previous progress', () => {
  const first = updateFajrProgress(null, { type: 'step' }, '2026-06-01');
  assert.deepEqual(updateFajrProgress(first, { type: 'step' }, '2026-06-01'), first);
  const next = updateFajrProgress(first, { type: 'step' }, '2026-06-10');
  assert.deepEqual(next.days, ['2026-06-01', '2026-06-10']);
  const undo = updateFajrProgress(next, { type: 'undo' }, '2026-06-10');
  assert.deepEqual(undo.days, ['2026-06-01']);
  assert.equal(updateFajrProgress(undo, { type: 'goal', goal: 14 }, '2026-06-10').goal, 14);
  assert.equal(updateFajrProgress(undo, { type: 'goal', goal: 500 }, '2026-06-10').goal, 7);
  assert.deepEqual(updateFajrProgress(next, { type: 'reset' }, '2026-06-10').days, []);
});

test('only the two source-linked learning cards count, and badges require their actual local threshold', () => {
  let progress = normaliseFajrProgress(null, '2026-06-20');
  assert.equal(earnedFajrBadges(progress).length, 0);
  progress = updateFajrProgress(progress, { type: 'learn', id: 'invented' }, '2026-06-20');
  assert.deepEqual(progress.lessons, []);
  for (const lesson of FAJR_LESSONS)
    progress = updateFajrProgress(progress, { type: 'learn', id: lesson.id }, '2026-06-20');
  assert.deepEqual(
    earnedFajrBadges(progress).map((badge) => badge.id),
    ['curious-mind'],
  );
  for (let day = 1; day <= 6; day++)
    progress = updateFajrProgress(
      progress,
      { type: 'step' },
      `2026-06-${String(day).padStart(2, '0')}`,
    );
  assert.deepEqual(
    earnedFajrBadges(progress).map((badge) => badge.id),
    ['first-light', 'curious-mind'],
  );
  for (let day = 7; day <= 14; day++)
    progress = updateFajrProgress(
      progress,
      { type: 'step' },
      `2026-06-${String(day).padStart(2, '0')}`,
    );
  assert.deepEqual(
    earnedFajrBadges(progress).map((badge) => badge.id),
    ['first-light', 'curious-mind', 'growing-glow', 'dawn-explorer'],
  );
});

test('London calendar days remain correct at BST midnight and both DST transitions', () => {
  assert.equal(londonFajrDate(new Date('2026-06-01T23:30:00Z')), '2026-06-02');
  assert.equal(londonFajrDate(new Date('2026-01-01T23:30:00Z')), '2026-01-01');
  assert.equal(londonFajrDate(new Date('2026-03-29T00:59:00Z')), '2026-03-29');
  assert.equal(londonFajrDate(new Date('2026-03-29T01:01:00Z')), '2026-03-29');
  assert.equal(londonFajrDate(new Date('2026-10-25T00:30:00Z')), '2026-10-25');
  assert.equal(londonFajrDate(new Date('2026-10-25T01:30:00Z')), '2026-10-25');
  assert.equal(validFajrDate('2026-02-29'), false);
  assert.equal(validFajrDate('2028-02-29'), true);
});

test('the Fajr time card uses only the matching published date and moves to tomorrow after sunrise', () => {
  const today = {
    d_date: '2026-06-01',
    sunrise: '4:50 AM',
    fajr_begins: '03:00',
    fajr_jamah: '04:00',
  };
  const tomorrow = { ...today, d_date: '2026-06-02' };
  assert.equal(nextFajrTimes(today, tomorrow, new Date('2026-06-01T03:00:00Z')).row, today);
  assert.equal(nextFajrTimes(today, tomorrow, new Date('2026-06-01T04:00:00Z')).row, tomorrow);
  assert.equal(nextFajrTimes(today, null, new Date('2026-06-01T12:00:00Z')).row, today);
  assert.equal(nextFajrTimes(today, tomorrow, new Date('2026-06-03T00:00:00Z')).row, null);
  assert.equal(nextFajrTimes(null, tomorrow, new Date('2026-06-01T12:00:00Z')).row, null);
});

test('no JIC dates are fabricated, optional session publishing requires confirmed essentials and past events expire', () => {
  const empty = readFajrClubConfig('');
  assert.equal(visibleFajrEvent(empty, '2026-06-01'), null);
  assert.throws(
    () => validateFajrClubConfig({ ...empty, event: { ...empty.event, enabled: true } }),
    /confirmed/,
  );
  const confirmed = {
    ...empty,
    event: {
      ...empty.event,
      enabled: true,
      title: 'Family morning',
      venue: 'Main hall',
      details: 'Parents attend with children. Meet after the published Fajr Jama’ah.',
      startDate: '2026-06-01',
      endDate: '2026-06-14',
    },
  };
  const clean = validateFajrClubConfig(confirmed);
  assert.equal(visibleFajrEvent(clean, '2026-06-01').title, 'Family morning');
  assert.equal(visibleFajrEvent(clean, '2026-06-14').title, 'Family morning');
  assert.equal(visibleFajrEvent(clean, '2026-06-15'), null);
  assert.throws(
    () =>
      validateFajrClubConfig({
        ...confirmed,
        event: { ...confirmed.event, endDate: '2026-05-31' },
      }),
    /end date/,
  );
  assert.throws(
    () =>
      validateFajrClubConfig({
        ...confirmed,
        event: { ...confirmed.event, startDate: '2026-02-30' },
      }),
    /real session dates/,
  );
});

test('registration links reject script, protocol-relative, credential and control-character destinations', () => {
  for (const value of [
    'javascript:alert(1)',
    '//evil.example',
    '/\\evil.example',
    'http://example.org',
    'https://user:pass@example.org',
    'https://example.org/\u0000bad',
    'data:text/html,hello',
  ])
    assert.equal(fajrLink(value), '');
  assert.equal(fajrLink('/forms/family-morning'), '/forms/family-morning');
  assert.equal(fajrLink('https://example.org/register'), 'https://example.org/register');
  assert.throws(
    () =>
      validateFajrClubConfig({
        ...DEFAULT_FAJR_CLUB,
        event: { ...DEFAULT_FAJR_CLUB.event, registrationUrl: '//evil.example' },
      }),
    /secure/,
  );
  const clean = readFajrClubConfig({
    ...DEFAULT_FAJR_CLUB,
    donorNames: ['Hidden'],
    event: { ...DEFAULT_FAJR_CLUB.event, registrationUrl: 'javascript:alert(1)' },
  });
  assert.equal(clean.event.registrationUrl, '');
  assert.equal('donorNames' in clean, false);
});

test('older saved Fajr pages gain breakfast details without resetting their existing content or private settings', () => {
  const legacy = {
    title: 'Our holiday mornings',
    defaultGoal: 14,
    showJourney: false,
    showLearning: false,
    showBadges: false,
    event: {
      enabled: true,
      title: 'Winter mornings',
      startDate: '2026-12-21',
      endDate: '2026-12-24',
      venue: 'JIC',
      details: 'Meet at the main entrance before jama’ah.',
    },
  };
  const loaded = readFajrClubConfig(JSON.stringify(legacy));
  const saved = validateFajrClubConfig({ ...loaded, supportUrl: '/contact' });
  assert.equal(saved.title, legacy.title);
  assert.equal(saved.defaultGoal, 14);
  assert.equal(saved.showJourney, false);
  assert.equal(saved.showLearning, false);
  assert.equal(saved.showBadges, false);
  assert.equal(saved.breakfastText, DEFAULT_FAJR_CLUB.breakfastText);
  assert.equal(saved.supportText, DEFAULT_FAJR_CLUB.supportText);
  assert.equal(saved.event.startDate, legacy.event.startDate);
  assert.equal(saved.event.details, legacy.event.details);
  assert.equal(saved.supportUrl, '/contact');
});

test('breakfast support has no invented payment destination and rejects unsafe or oversized saved content', () => {
  assert.equal(readFajrClubConfig(null).supportUrl, '');
  for (const supportUrl of [
    'javascript:alert(1)',
    '//evil.example',
    '/\\evil.example',
    'https://user:pass@example.org',
    'https://example.org/\u0000bad',
    'http://example.org',
    '/'.repeat(1001),
  ]) {
    assert.equal(readFajrClubConfig({ supportUrl }).supportUrl, '');
    assert.throws(
      () => validateFajrClubConfig({ ...DEFAULT_FAJR_CLUB, supportUrl }),
      /secure.*breakfast support link/,
    );
  }
  assert.equal(
    validateFajrClubConfig({ ...DEFAULT_FAJR_CLUB, supportUrl: 'https://example.org/breakfast' })
      .supportUrl,
    'https://example.org/breakfast',
  );
  assert.throws(
    () => validateFajrClubConfig({ ...DEFAULT_FAJR_CLUB, breakfastText: 'x'.repeat(501) }),
    /breakfast text.*500/,
  );
  assert.throws(
    () => validateFajrClubConfig({ ...DEFAULT_FAJR_CLUB, supportText: '' }),
    /support text/,
  );
});

test('breakfast donations require an explicitly configured valid payment reference', () => {
  assert.equal(readFajrClubConfig(null).breakfastReference, '');
  assert.equal(readFajrClubConfig({ supportUrl: '/contact' }).breakfastReference, '');
  assert.equal(readFajrClubConfig({ breakfastReference: 'FAJR-TEST' }).breakfastReference, 'FAJR-TEST');
  for (const breakfastReference of ['invalid/reference', 'x'.repeat(19), '<script>']) {
    assert.equal(readFajrClubConfig({ breakfastReference }).breakfastReference, '');
    assert.throws(() => validateFajrClubConfig({ ...DEFAULT_FAJR_CLUB, breakfastReference }), /approved breakfast reference/);
  }
});
