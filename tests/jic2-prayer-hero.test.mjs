import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the public prayer-space hero explains the full floor-to-ceiling sponsored volume', () => {
  const page = readFileSync(new URL('../src/features/prayer-spaces/PrayerSpacePage.jsx', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../src/features/prayer-spaces/PrayerSpaceHomeSection.jsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/features/prayer-spaces/prayer-spaces.css', import.meta.url), 'utf8');
  assert.match(home, /export function HallWirePreview/);
  assert.match(page, /<HallWirePreview layout=\{layout\}/);
  assert.match(page, /Carpet to ceiling/);
  assert.match(page, /measurements (?:still )?to be confirmed|measurements to be confirmed/i);
  assert.match(page, /href="#explore-spaces"/);
  assert.match(css, /\.ps-hero-visuals\s*\{/);
  assert.match(css, /@media\s*\(max-width:\s*680px\)/);
});

test('the hero reuses the real hall layout without creating fake donations or availability', () => {
  const page = readFileSync(new URL('../src/features/prayer-spaces/PrayerSpacePage.jsx', import.meta.url), 'utf8');
  assert.match(page, /const layout = useMemo\(\(\) => createPrayerLayout\(config\.layout\)/);
  assert.doesNotMatch(page, /fakeSponsor|dummyRaised|hardcodedCampaign/);
});

test('the highlighted sponsorship is a vertical floor-to-ceiling volume, not just a carpet patch', () => {
  const home = readFileSync(new URL('../src/features/prayer-spaces/PrayerSpaceHomeSection.jsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/features/prayer-spaces/prayer-space-home.css', import.meta.url), 'utf8');
  assert.match(home, /rectanglePoints\(example, layout\.height\)/);
  assert.match(home, /className="jic-hall-wire-example-volume"/);
  assert.match(home, /className="jic-hall-wire-example-roof"/);
  assert.match(css, /\.jic-hall-wire-example-volume\s*\{/);
});
