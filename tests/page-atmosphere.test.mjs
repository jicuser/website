import test from 'node:test';
import assert from 'node:assert/strict';
import {
  atmosphereState,
  defaultPageEffect,
  normalisePageEffect,
  pageEffectKey,
  supportsPageAtmosphere,
} from '../src/lib/pageAtmosphere.js';

test('page effects share canonical route keys and reject non-route input', () => {
  assert.equal(pageEffectKey('/home?preview=1#intro'), 'page-effect:/');
  assert.equal(pageEffectKey('/fajr-club/'), 'page-effect:/fajr-club');
  assert.equal(pageEffectKey('/pages/winter-class#details'), 'page-effect:/pages/winter-class');
  for (const value of [
    null,
    {},
    'https://example.org',
    '//example.org',
    '/../../admin',
    '/bad path',
  ]) {
    assert.equal(pageEffectKey(value), null);
  }
  assert.equal(defaultPageEffect('/fajr-club'), 'stars');
  assert.equal(defaultPageEffect('/ramadan'), 'lanterns');
  assert.equal(defaultPageEffect('/education'), 'none');
});

test('the editor only offers decoration for routes with a public header host', () => {
  for (const path of [
    '/fajr-club',
    '/ramadan',
    '/education',
    '/services/support',
    '/youth/activities',
    '/space',
    '/pages/winter-class',
    '/fundraise/roof-appeal',
  ]) {
    assert.equal(supportsPageAtmosphere(path), true, path);
  }
  for (const path of [
    '/',
    '/home',
    '/prayer-times',
    '/worship/quran',
    '/services/hall-booking',
    '/services/nikah',
    '/fundraise',
    '/fundraise/new',
    '/admin',
    null,
  ]) {
    assert.equal(supportsPageAtmosphere(path), false, path);
  }
});

test('unknown CMS effect values never create an executable or uncontrolled effect', () => {
  for (const value of ['<script>', 'javascript:alert(1)', { effect: 'snow' }, 'flash']) {
    assert.equal(normalisePageEffect(value), 'none');
  }
  assert.equal(normalisePageEffect(null, 'stars'), 'stars');
  assert.equal(normalisePageEffect('none', 'stars'), 'none');
});

test('off, pause, device reduced-motion and hidden tabs each stop ongoing animation', () => {
  assert.deepEqual(atmosphereState('snow', 'motion'), {
    effect: 'snow',
    visible: true,
    animated: true,
  });
  assert.deepEqual(atmosphereState('snow', 'off'), {
    effect: 'snow',
    visible: false,
    animated: false,
  });
  assert.deepEqual(atmosphereState('stars', 'still'), {
    effect: 'stars',
    visible: true,
    animated: false,
  });
  assert.equal(atmosphereState('lanterns', 'motion', true).animated, false);
  assert.equal(atmosphereState('lanterns', 'motion', false, true).animated, false);
  assert.deepEqual(atmosphereState('none', 'motion'), {
    effect: 'none',
    visible: false,
    animated: false,
  });
});
