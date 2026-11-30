import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  fundingVisualState,
  glassFillLevels,
} from '../src/features/prayer-spaces/funding-visual.js';
import * as layout from '../src/features/prayer-spaces/layout.js';
import * as visual from '../src/features/prayer-spaces/funding-visual.js';
import * as giving from '../src/features/prayer-spaces/giving.js';

const require = createRequire(import.meta.url);
const defaultModule = (value) => ({ __esModule: true, default: value });
function component(file, imports) {
  const compiled = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: {
      jsx: ts.JsxEmit.React,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', compiled)(
    (name) => {
      assert.ok(name in imports, `Unresolved ${name}`);
      return imports[name];
    },
    mod,
    mod.exports,
  );
  return mod.exports.default;
}
const FundingGlass = component('../src/features/prayer-spaces/FundingGlass.jsx', {
  react: React,
  './layout': layout,
  './funding-visual': visual,
});
const SpaceDetail = component('../src/features/prayer-spaces/SpaceDetail.jsx', {
  react: React,
  'lucide-react': require('lucide-react'),
  './FundingGlass': defaultModule(FundingGlass),
  './funding-visual': visual,
  './giving': giving,
  './hall-viewer.css': {},
  './space-detail.css': {},
});
const render = (funding) =>
  renderToStaticMarkup(
    React.createElement(SpaceDetail, {
      space: { id: 'B-006', width: 0.75, depth: 1.2 },
      layout: { height: 2.7 },
      funding,
    }),
  );

test('an unknown public funding record stays neutral and never becomes an invented balance', () => {
  for (const value of [
    null,
    {},
    { targetPence: 100000 },
    { targetPence: 0, raisedPence: 0 },
    { targetPence: '100000', raisedPence: 35000 },
    { targetPence: 100000, raisedPence: NaN },
  ]) {
    const state = fundingVisualState(value);
    assert.equal(state.known, false);
    assert.equal(state.progress, null);
    const html = render(value);
    assert.match(html, /Funding not set/);
    assert.doesNotMatch(html, /role="progressbar"|data-fill-top|£0|£1,000/);
  }
});

test('verified funds fill the full floor-to-ceiling volume proportionally', () => {
  const empty = glassFillLevels({ height: 2.7, progress: 0 });
  const partial = glassFillLevels({ height: 2.7, progress: 0.35 });
  const full = glassFillLevels({ height: 2.7, progress: 1 });
  assert.equal(empty.surface, empty.base);
  assert.equal(full.surface, full.ceiling);
  assert.ok(
    Math.abs((partial.surface - partial.base) / (partial.ceiling - partial.base) - 0.35) < 1e-12,
  );
  const html = render({ targetPence: 100000, raisedPence: 35000, sponsors: [] });
  assert.match(html, /£350/);
  assert.match(html, /£650 to go/);
  assert.match(html, /35% funded/);
  assert.match(html, /aria-valuenow="35"/);
  assert.match(html, /Separate layers/);
  assert.doesNotMatch(html, /Bring layers together/);
});

test('the public detail never reveals an anonymous or unconsented name', () => {
  const html = render({
    targetPence: 100000,
    raisedPence: 35000,
    sponsors: [
      { displayName: 'Private donor name', anonymous: true },
      { displayName: 'Not opted in' },
      { displayName: 'The Ali Family', anonymous: false },
    ],
    assignment: { displayName: 'Private organiser name', anonymous: true },
  });
  assert.match(html, /Anonymous/);
  assert.match(html, /The Ali Family/);
  assert.doesNotMatch(html, /Private donor name|Not opted in|Private organiser name/);
  assert.match(html, /Fundraising led by/);
});

test('full and almost-full states do not confuse sponsorship with a reserved prayer place', () => {
  const almost = fundingVisualState({ targetPence: 100000, raisedPence: 99999 });
  assert.equal(almost.percent, '99');
  assert.equal(almost.status, 'partial');
  const html = render({
    targetPence: 100000,
    raisedPence: 100000,
    sponsors: [{ displayName: 'A family', anonymous: false }],
  });
  assert.match(html, /Fully funded/);
  assert.match(html, /Target reached/);
  assert.match(html, /data-funding-full="true"/);
  assert.match(html, /Every prayer space remains open to everyone/);
  assert.doesNotMatch(html, /£0 to go|reserved for/);
});

test('malformed progress cannot escape the glass or become non-finite SVG coordinates', () => {
  for (const progress of [-5, 6, Infinity, NaN, undefined]) {
    const html = renderToStaticMarkup(React.createElement(FundingGlass, { progress }));
    assert.doesNotMatch(html, /(?:points|x1|x2|y1|y2|cy|cx)="[^"]*(?:NaN|Infinity)/);
  }
  assert.equal(glassFillLevels({ height: 2.7, progress: -5 }).fraction, 0);
  assert.equal(glassFillLevels({ height: 2.7, progress: 6 }).fraction, 1);
  assert.equal(glassFillLevels({ height: 2.7, progress: NaN }).fraction, null);
});
