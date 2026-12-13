import test from 'node:test';
import assert from 'node:assert/strict';
import { searchPages, SEARCH_PAGES } from '../src/lib/siteSearch.js';

test('public search finds local terms, multiword pages and social channels', () => {
  assert.ok(searchPages('salah').some((item) => item.path === '/prayer-times'));
  assert.ok(searchPages('friday khutbah').some((item) => item.path === '/prayer-times/jummah'));
  assert.ok(searchPages('instagram').some((item) => item.path === '/social-media#instagram'));
  for (const query of ['Arabic', 'sentence builder', 'fusha', 'تعلم العربية']) {
    assert.ok(
      searchPages(query).some((item) => item.path === '/learning/arabic'),
      query,
    );
  }
  assert.ok(searchPages('read learn').some((item) => item.path === '/worship'));
  for (const path of ['/learning/arabic', '/worship/quran', '/worship/daily-duas']) {
    assert.equal(SEARCH_PAGES.find((item) => item.path === path)?.section, 'Read & Learn', path);
  }
  assert.equal(
    SEARCH_PAGES.find((item) => item.path === '/education/courses')?.section,
    'Education',
  );
  assert.deepEqual(searchPages('  '), []);
  assert.equal(new Set(SEARCH_PAGES.map((item) => item.path)).size, SEARCH_PAGES.length);
  assert.ok(SEARCH_PAGES.every((item) => !/^\/(admin|tv)/.test(item.path)));
});
test('hostile search strings are treated literally, with no dynamic query execution', () => {
  for (const query of ["' OR 1=1 --", '<script>alert(1)</script>', '.*', 'a'.repeat(10000)]) {
    assert.deepEqual(searchPages(query), []);
  }
  const entries = [{ path: '/about', title: 'Café community', section: 'About' }];
  assert.equal(searchPages('cafe', entries)[0].path, '/about');
});

test('search points to public certificate help when digital issuing is off', () => {
  const results = searchPages('certificates');
  assert.ok(results.some((item) => item.path === '/services/certificates'));
  assert.ok(!results.some((item) => item.path.includes('next=%2Faccount%2Fcertificates')));
});
