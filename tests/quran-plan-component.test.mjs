import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as surahs from '../src/content/quranSurahs.js';
import * as plan from '../src/lib/quranPlan.js';

const require = createRequire(import.meta.url);
let storageReads = 0;
const storage = {
  getItem() {
    storageReads += 1;
    return JSON.stringify({ completedDays: [1, 2, 3] });
  },
};
const compiled = ts.transpileModule(
  readFileSync(new URL('../src/components/worship/QuranReadingPlan.jsx', import.meta.url), 'utf8'),
  {
    compilerOptions: {
      jsx: ts.JsxEmit.React,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  },
).outputText;
const imports = {
  react: React,
  'lucide-react': require('lucide-react'),
  'react-router-dom': {
    Link: ({ to, ...props }) => React.createElement('a', { href: to, ...props }),
  },
  '@/content/quranSurahs': surahs,
  '@/lib/quranPlan': plan,
  '@/lib/quranReader': { getReaderStorage: () => storage },
  '@/styles/quran-plan.css': {},
};
const mod = { exports: {} };
new Function('require', 'module', 'exports', compiled)(
  (name) => {
    assert.ok(name in imports, `Unresolved import ${name}`);
    return imports[name];
  },
  mod,
  mod.exports,
);
const QuranReadingPlan = mod.exports.default;
const render = (props) => renderToStaticMarkup(React.createElement(QuranReadingPlan, props));

test('controlled family plans never read a guest device journal and show only that profile', () => {
  storageReads = 0;
  const child = render({
    progress: {},
    title: 'Child reading plan',
    onProgressChange() {},
    saveLabel: 'Saved to this child’s profile.',
  });
  assert.equal(storageReads, 0);
  assert.match(child, /aria-valuenow="0"/);
  assert.match(child, /Child reading plan/);
  assert.match(child, /Saved to this child/);
  const parent = render({
    progress: { activeDays: 60, plans: { 60: [2, 4, 6] } },
    allowPace: true,
    onProgressChange() {},
  });
  assert.equal(storageReads, 0);
  assert.match(parent, /aria-valuemax="60"/);
  assert.match(parent, /aria-valuenow="3"/);
});

test('guest plans retain device progress and link to exact daily verse boundaries', () => {
  storageReads = 0;
  const html = render({ seasonKey: 'ramadan', currentDay: 2 });
  assert.equal(storageReads, 1);
  assert.match(html, /aria-valuenow="3"/);
  assert.match(html, /Al-Baqara 142–252/);
  assert.match(
    html,
    /surah=2&amp;ayah=142&amp;endSurah=2&amp;endAyah=252&amp;day=2&amp;days=30&amp;plan=ramadan/,
  );
  assert.match(html, /Progress is saved on this device/);
  assert.match(html, /aria-pressed="true"[^>]*><svg[^]*?Completed/);
});

test('invalid current-day props stay inside the chosen plan and controlled read-only mode cannot imply a save', () => {
  assert.match(render({ currentDay: 1.5 }), /Day 1/);
  assert.match(render({ currentDay: Infinity }), /Day 30/);
  const html = render({ progress: {}, currentDay: -5 });
  assert.match(html, /class="jic-quran-plan-complete"[^>]*disabled=""/);
});
