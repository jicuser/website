import test from 'node:test';
import assert from 'node:assert/strict';
import { QURAN_JUZ } from '../src/content/quranJuz.js';
import {
  QURAN_TOTAL_AYAHS,
  verseOrdinal,
  verseFromOrdinal,
  juzForVerse,
  quranPortion,
  makeQuranPlan,
  quranRangeLabel,
  quranReadHref,
  parseQuranReaderLocation,
  loadQuranPlanProgress,
  saveQuranPlanProgress,
  quranPlanStorageKey,
  normaliseQuranPlanProgress,
  updateQuranPlanProgress,
} from '../src/lib/quranPlan.js';

test('Quran Foundation juz boundaries cover the canonical surah verse counts exactly', () => {
  assert.equal(QURAN_TOTAL_AYAHS, 6236);
  assert.equal(QURAN_JUZ.length, 30);
  let next = 1;
  for (const juz of QURAN_JUZ) {
    assert.equal(juz.firstOrdinal, next);
    assert.equal(verseOrdinal(juz.start), juz.firstOrdinal);
    assert.equal(verseOrdinal(juz.end), juz.lastOrdinal);
    assert.deepEqual(verseFromOrdinal(juz.firstOrdinal), juz.start);
    assert.equal(juzForVerse(juz.start), juz.number);
    assert.equal(juzForVerse(juz.end), juz.number);
    next = juz.lastOrdinal + 1;
  }
  assert.equal(next, 6237);
  assert.deepEqual(QURAN_JUZ[1].start, { surah: 2, ayah: 142 });
  assert.deepEqual(QURAN_JUZ[29].start, { surah: 78, ayah: 1 });
  assert.deepEqual(QURAN_JUZ[29].end, { surah: 114, ayah: 6 });
});

test('every offered daily plan covers each complete verse once without gaps or overlap', () => {
  for (const days of [29, 30, 60, 90]) {
    const plan = makeQuranPlan(days);
    assert.equal(plan.length, days);
    let next = 1;
    for (const portion of plan) {
      assert.equal(portion.firstOrdinal, next);
      assert.ok(portion.verseCount > 0);
      assert.equal(
        portion.segments.reduce((count, part) => count + part.endAyah - part.startAyah + 1, 0),
        portion.verseCount,
      );
      assert.equal(verseOrdinal(portion.start), portion.firstOrdinal);
      assert.equal(verseOrdinal(portion.end), portion.lastOrdinal);
      next = portion.lastOrdinal + 1;
    }
    assert.equal(next, 6237);
  }
  makeQuranPlan(30).forEach((portion, index) => {
    assert.deepEqual(portion.start, QURAN_JUZ[index].start);
    assert.deepEqual(portion.end, QURAN_JUZ[index].end);
  });
  assert.equal(makeQuranPlan(-1).length, 30);
});

test('daily read links retain exact boundaries across surahs and only matching portions mark completion', () => {
  const portion = makeQuranPlan(30)[0];
  const href = quranReadHref(portion, { day: 1, dayCount: 30, seasonKey: 'ramadan-2027' });
  const parsed = parseQuranReaderLocation(href.split('?')[1]);
  assert.deepEqual(parsed.current, { surah: 1, ayah: 1 });
  assert.deepEqual(parsed.range.end, { surah: 2, ayah: 141 });
  assert.deepEqual(parsed.plan, { day: 1, dayCount: 30, seasonKey: 'ramadan-2027' });
  const continuing = parseQuranReaderLocation(`${href.split('?')[1]}&atSurah=2&atAyah=1`);
  assert.deepEqual(continuing.current, { surah: 2, ayah: 1 });
  assert.deepEqual(continuing.range.start, { surah: 1, ayah: 1 });
  assert.deepEqual(parseQuranReaderLocation(`${href.split('?')[1]}&atSurah=114&atAyah=6`).current, {
    surah: 1,
    ayah: 1,
  });
  const truncated = href.replace('endAyah=141', 'endAyah=140');
  assert.equal(parseQuranReaderLocation(truncated.split('?')[1]).plan, null);
  assert.match(quranRangeLabel(portion), /Al-Faatiha 1 – Al-Baqara 141/);
});

test('juz selection and invalid external verse references never produce invalid Quran references', () => {
  const juz = parseQuranReaderLocation('?juz=30');
  assert.deepEqual(juz.current, { surah: 78, ayah: 1 });
  assert.deepEqual(juz.range.end, { surah: 114, ayah: 6 });
  for (const bad of [
    '?surah=999&ayah=99',
    '?surah=1&ayah=8',
    '?juz=-1',
    '?surah=2.5&ayah=1',
    '?surah=NaN',
  ]) {
    assert.deepEqual(parseQuranReaderLocation(bad).current, { surah: 1, ayah: 1 });
  }
  assert.equal(verseOrdinal({ surah: 1, ayah: 8 }), null);
  assert.equal(verseFromOrdinal(6237), null);
  assert.equal(verseFromOrdinal(0), null);
  assert.equal(quranPortion({ surah: 2, ayah: 10 }, { surah: 1, ayah: 7 }), null);
  assert.equal(parseQuranReaderLocation('?surah=2&ayah=142&endSurah=1&endAyah=7').range, null);
});

test('device progress is bounded, partitioned by season and pace, and tolerates unavailable storage', () => {
  const memory = new Map();
  const storage = {
    getItem: (key) => memory.get(key),
    setItem: (key, value) => memory.set(key, value),
  };
  assert.equal(saveQuranPlanProgress(storage, 'personal', 30, [1, 1, 2, 0, 31, '3']), true);
  assert.deepEqual(loadQuranPlanProgress(storage, 'personal', 30), [1, 2]);
  assert.deepEqual(loadQuranPlanProgress(storage, 'personal', 60), []);
  assert.deepEqual(loadQuranPlanProgress(storage, 'another-profile', 30), []);
  storage.setItem(quranPlanStorageKey('personal', 30), '{broken');
  assert.deepEqual(loadQuranPlanProgress(storage, 'personal', 30), []);
  assert.equal(saveQuranPlanProgress(null, 'personal', 30, [1]), false);
  assert.deepEqual(
    loadQuranPlanProgress(
      {
        getItem() {
          throw new Error('blocked');
        },
      },
      'personal',
      30,
    ),
    [],
  );
});

test('controlled member progress only uses the supplied profile and preserves different reading paces', () => {
  const empty = normaliseQuranPlanProgress(undefined);
  assert.deepEqual(empty, { activeDays: 30, plans: { 29: [], 30: [], 60: [], 90: [] } });
  const parent = updateQuranPlanProgress(empty, { dayCount: 30, day: 2, complete: true });
  const child = normaliseQuranPlanProgress({});
  assert.deepEqual(child.plans[30], []);
  assert.deepEqual(parent.plans[30], [2]);
  assert.deepEqual(empty.plans[30], []);
  const next = updateQuranPlanProgress(parent, { dayCount: 60, day: 9, complete: true });
  assert.equal(next.activeDays, 60);
  assert.deepEqual(next.plans[30], [2]);
  assert.deepEqual(next.plans[60], [9]);
  assert.deepEqual(
    updateQuranPlanProgress(next, { dayCount: 60, day: 9, complete: false }).plans[60],
    [],
  );
  assert.deepEqual(
    normaliseQuranPlanProgress({ activeDays: 500, plans: { 30: [30, 31, -1, 2, 2] } }).plans[30],
    [2, 30],
  );
});
