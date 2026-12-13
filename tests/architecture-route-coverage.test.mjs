import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { matchPath } from 'react-router-dom';
import { ABOUT_PATHS } from '../src/content/aboutSections.js';
import { PAGE_ALIASES } from '../src/content/pageAliases.js';
import { PUBLIC_PAGES } from '../src/content/pageDirectory.js';
import { standaloneSections } from '../src/content/sectionRoutes.js';
import { EDITABLE_PAGES } from '../src/content/editablePages.js';
import { FOOTER_LINKS } from '../src/content/nav.js';
import { SEARCH_PAGES } from '../src/lib/siteSearch.js';
import { publicMetadataPaths, aliasMetadataPaths, isPrivatePage } from '../src/lib/pageMetadata.js';

test('every advertised navigation, search, CMS and public metadata target resolves to the router', async () => {
  const router = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const routePaths = [
    ...[...router.matchAll(/<Route\s+path="([^"*]+)"/g)].map(([, path]) =>
      path.startsWith('/') ? path : '/' + path,
    ),
    ...ABOUT_PATHS,
    ...Object.keys(PAGE_ALIASES),
    ...standaloneSections.filter(([path]) => path !== 'about/history').map(([path]) => '/' + path),
  ];
  const destinations = new Set([
    ...[...PUBLIC_PAGES, ...EDITABLE_PAGES, ...FOOTER_LINKS, ...SEARCH_PAGES].map(
      ({ path }) => path,
    ),
    ...publicMetadataPaths,
    ...aliasMetadataPaths,
    ...Object.values(PAGE_ALIASES),
  ]);
  for (const destination of destinations) {
    const path = destination.split(/[?#]/)[0];
    assert.ok(
      routePaths.some((pattern) => matchPath({ path: pattern, end: true }, path)),
      destination,
    );
  }
  assert.ok(publicMetadataPaths.every((path) => !isPrivatePage(path)));
});
