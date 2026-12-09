import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import ts from 'typescript';
import * as surahs from '../src/content/quranSurahs.js';
import * as juzs from '../src/content/quranJuz.js';
import * as plan from '../src/lib/quranPlan.js';
import * as reader from '../src/lib/quranReader.js';
import * as accountExperience from '../src/features/access/accountExperience.js';

const require = createRequire(import.meta.url);
const compiled = ts.transpileModule(
  readFileSync(new URL('../src/components/worship/QuranReader.jsx', import.meta.url), 'utf8'),
  {
    compilerOptions: {
      jsx: ts.JsxEmit.React,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  },
).outputText;
const childId = 'a0000000-0000-4000-8000-000000000001';

// Exercise the actual JSX navigation handlers without mounting a browser or issuing requests.
function readerTree(search, account = true) {
  let params = new URLSearchParams(search);
  const imports = {
    react: {
      ...React,
      useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
      useMemo: (factory) => factory(),
      useRef: (value) => ({ current: value }),
      useEffect: () => {},
    },
    'lucide-react': require('lucide-react'),
    'react-router-dom': {
      Link: () => null,
      useSearchParams: () => [params, (value) => (params = new URLSearchParams(value))],
    },
    '@/content/quranSurahs': surahs,
    '@/content/quranJuz': juzs,
    '@/lib/quranPlan': plan,
    '@/lib/quranReader': { ...reader, getReaderStorage: () => null },
    '@/context/AuthContext': {
      useAuth: () => ({ user: account ? { id: 'owner' } : null, profile: { is_active: account } }),
    },
    '@/features/access/accountExperience': accountExperience,
    '@/features/portal/useMemberJourney': () => ({ active: account, data: {}, loading: false }),
    './ReadingControls': () => null,
    '@/styles/worship-readers.css': {},
    '@/styles/quran-reader.css': {},
    '@/styles/journey-design.css': {},
    '@/styles/journey-learning.css': {},
  };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', compiled)(
    (name) => {
      assert.ok(name in imports, `Unresolved import ${name}`);
      return imports[name];
    },
    module,
    module.exports,
  );
  const tree = module.exports.default();
  const elements = [];
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== 'object') return;
    elements.push(node);
    visit(node.props?.children);
  };
  visit(tree);
  return { elements, params: () => params };
}

test('changing juz retains the selected family profile and clears the previous daily range', () => {
  const page = readerTree(
    `surah=2&ayah=142&endSurah=2&endAyah=252&day=2&days=30&plan=personal&person=${childId}`,
  );
  const selector = page.elements.find((node) => node.props?.['aria-label'] === 'Juz');
  selector.props.onChange({ target: { value: '30' } });
  assert.equal(page.params().get('person'), childId);
  assert.equal(page.params().get('juz'), '30');
  assert.equal(page.params().has('day'), false);
  assert.equal(page.params().has('surah'), false);
  assert.deepEqual(plan.parseQuranReaderLocation(page.params()).current, { surah: 78, ayah: 1 });
  assert.equal(plan.parseQuranReaderLocation(page.params()).plan, null);
});

test('surah navigation retains family scope while self and guest juz navigation stay unscoped', () => {
  const child = readerTree(`surah=2&person=${childId}`);
  child.elements
    .find((node) => node.props?.['aria-label'] === 'Surah')
    .props.onChange({ target: { value: '36' } });
  assert.equal(child.params().get('person'), childId);
  assert.equal(child.params().get('surah'), '36');
  for (const account of [true, false]) {
    const own = readerTree('surah=2', account);
    own.elements
      .find((node) => node.props?.['aria-label'] === 'Juz')
      .props.onChange({ target: { value: '2' } });
    assert.equal(own.params().has('person'), false);
    assert.equal(own.params().get('juz'), '2');
  }
});
