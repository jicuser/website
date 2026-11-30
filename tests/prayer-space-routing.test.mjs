import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPrayerSpaceLanding,
  prayerSpaceShortLinkTarget,
  shouldShowPrayerSpaceLanding,
} from '../src/lib/prayerSpaceRoutes.js';
import { isPageVisible, pageVisibilityKey } from '../src/lib/pageVisibility.js';
import { pageMetadata } from '../src/lib/pageMetadata.js';
import { ADMIN_SECTIONS } from '../src/content/adminNavigation.js';

const content =
  (values = {}) =>
  (key, fallback) =>
    values[key] ?? fallback;

test('the appeal becomes the website landing only when explicitly enabled and visible', () => {
  assert.equal(isPrayerSpaceLanding('/', content(), false), false);
  const enabled = content({ prayer_space_appeal: JSON.stringify({ landingEnabled: true }) });
  assert.equal(isPrayerSpaceLanding('/', enabled, false), true);
  assert.equal(isPrayerSpaceLanding('/home', enabled, false), false);
  assert.equal(isPrayerSpaceLanding('/fund-a-prayer-space', enabled, false), false);
  assert.equal(
    isPrayerSpaceLanding('/', enabled, true),
    false,
    'Installed app keeps its usual home',
  );
  assert.equal(
    isPrayerSpaceLanding(
      '/',
      content({
        prayer_space_appeal: JSON.stringify({ landingEnabled: true }),
        'page-visibility:/fund-a-prayer-space': 'false',
      }),
      false,
    ),
    false,
    'A hidden appeal cannot take over the website',
  );
  assert.equal(
    isPrayerSpaceLanding(
      '/',
      content({
        prayer_space_appeal: JSON.stringify({ landingEnabled: 'true' }),
      }),
      false,
    ),
    false,
  );
  assert.equal(
    shouldShowPrayerSpaceLanding({
      pathname: '/',
      landingEnabled: true,
      appealVisible: false,
      installed: false,
    }),
    false,
  );
});

test('short links keep one valid space ID and known section anchors without layout overrides', () => {
  assert.deepEqual(
    prayerSpaceShortLinkTarget(
      '?space=A-023&width=30&depth=50&height=8&unitWidth=1&unitDepth=2&rowPitch=3',
      '#explore-spaces',
    ),
    {
      pathname: '/fund-a-prayer-space',
      search: '?space=A-023',
      hash: '#explore-spaces',
    },
  );
  for (const search of [
    '',
    '?space=a-001',
    '?space=A-1',
    '?space=A-001&space=A-002',
    '?space=../admin',
    `?space=A-001&padding=${'x'.repeat(2000)}`,
  ]) {
    assert.equal(prayerSpaceShortLinkTarget(search, '#arbitrary').search, '');
    assert.equal(prayerSpaceShortLinkTarget(search, '#arbitrary').hash, '');
  }
  assert.equal(prayerSpaceShortLinkTarget('', '#space-design').hash, '#space-design');
  assert.deepEqual(
    prayerSpaceShortLinkTarget('?space=B-006&width=40&unitTargetPence=1', '#whole-space'),
    {
      pathname: '/fund-a-prayer-space',
      search: '?space=B-006',
      hash: '#whole-space',
    },
    'A shared selection opens the full glass detail without accepting campaign or layout overrides',
  );
});

test('the main website remains reachable and short links share the appeal visibility setting', () => {
  const hidden = content({
    'page-visibility:/': 'false',
    'page-visibility:/fund-a-prayer-space': 'false',
  });
  assert.equal(isPageVisible(hidden, '/home'), true);
  assert.equal(isPageVisible(hidden, '/home/'), true);
  assert.equal(isPageVisible(hidden, '/space'), false);
  assert.equal(pageVisibilityKey('/space?space=A-001'), pageVisibilityKey('/fund-a-prayer-space'));
});

test('landing metadata honors saved copy and regular home shares its canonical identity', () => {
  const home = pageMetadata('/');
  const regularHome = pageMetadata('/home');
  assert.equal(regularHome.title, home.title);
  assert.equal(regularHome.url, home.url);
  assert.equal(pageMetadata('/space').url, pageMetadata('/fund-a-prayer-space').url);
  const appeal = pageMetadata('/', {
    title: 'A prayer space for everyone',
    description: 'Help create a welcoming hall.',
    image: '/images/prayer-spaces/hall-proposed.webp',
  });
  assert.equal(appeal.title, 'A prayer space for everyone | Jamatia Islamic Centre');
  assert.equal(appeal.description, 'Help create a welcoming hall.');
  assert.equal(appeal.url, 'https://www.jicmasjid.org/');
  assert.match(appeal.image, /hall-proposed\.webp$/);
});

test('staff have one dedicated content-permission entry for the prayer-space appeal', () => {
  const entries = ADMIN_SECTIONS.filter((item) => item.id === 'prayer_space');
  assert.equal(entries.length, 1);
  assert.equal(entries[0].name, 'Prayer-space appeal');
  assert.equal(entries[0].permission, 'content');
  assert.equal(entries[0].group, 'Projects & fundraising');
});
