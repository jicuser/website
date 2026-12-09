import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  fundingContributionPreview,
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
const render = (funding, contributionPence) =>
  renderToStaticMarkup(
    React.createElement(SpaceDetail, {
      space: { id: 'B-006', width: 0.75, depth: 1.2 },
      layout: { height: 2.7 },
      funding,
      contributionPence,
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
    assert.match(html, /Progress not yet available/);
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

test('a contribution preview preserves exact pennies without changing confirmed funding', () => {
  const funding = Object.freeze({ targetPence: 75000, raisedPence: 25017 });
  const preview = fundingContributionPreview(funding, 10000);
  assert.deepEqual(preview, {
    amountPence: 10000,
    canProject: true,
    appliedPence: 10000,
    excessPence: 0,
    projectedPence: 35017,
    remainingPence: 39983,
    progress: 35017 / 75000,
    percent: '46',
  });
  assert.equal(funding.raisedPence, 25017);
  assert.equal(fundingVisualState(funding).status, 'partial');
  assert.equal(
    fundingContributionPreview({ targetPence: 100000, raisedPence: 0 }, 29000).percent,
    '29',
  );
});

test('a preview fills only the space remaining and keeps excess and confirmed completion separate', () => {
  const funding = { targetPence: 100000, raisedPence: 35000 };
  const preview = fundingContributionPreview(funding, 75000);
  assert.equal(preview.progress, 1);
  assert.equal(preview.appliedPence, 65000);
  assert.equal(preview.excessPence, 10000);
  assert.equal(preview.remainingPence, 0);
  const html = render(funding, 75000);
  assert.match(html, /aria-valuenow="100"/);
  assert.match(html, /data-funding-full="false"/);
  assert.match(html, /data-preview-full="true"/);
  assert.match(html, /Part funded/);
  assert.match(html, /35% funded/);
  assert.match(html, /100% with your gift/);
  assert.match(html, /£100 above this space/);
  assert.match(html, /No payment has been made/);
  assert.doesNotMatch(html, /Fully funded|Target reached/);
  const full = fundingContributionPreview({ ...funding, raisedPence: 100000 }, 10000);
  assert.equal(full.appliedPence, 0);
  assert.equal(full.progress, 1);
  assert.equal(full.excessPence, 10000);
});

test('the glass draws a distinct unpaid band above the real received amount', () => {
  const html = render({ targetPence: 100000, raisedPence: 35000 }, 20000);
  const confirmed = glassFillLevels({ height: 2.7, progress: 0.35 });
  const projected = glassFillLevels({ height: 2.7, progress: 0.55 });
  assert.ok(html.includes(`data-fill-top="${confirmed.surface}"`));
  assert.ok(html.includes(`data-preview-bottom="${confirmed.surface}"`));
  assert.ok(html.includes(`data-preview-top="${projected.surface}"`));
  assert.match(html, /data-confirmed-progress="0.35"/);
  assert.match(html, /data-preview-progress="0.55"/);
  assert.match(html, /aria-valuenow="55"/);
  assert.match(html, /£350 received toward £1,000. £650 remaining. With your £200/);
  assert.match(html, /£450 would remain/);
  assert.match(html, /jic-space-meter-received[^>]*style="width:35%"/);
  assert.match(html, /jic-space-meter-preview[^>]*style="left:35%;width:20/);
  assert.match(html, /stroke-dasharray="4 3"/);
});

test('unknown, loading or unavailable balances show the chosen amount without invented progress', () => {
  for (const funding of [
    null,
    {},
    { targetPence: 100000 },
    { raisedPence: 35000 },
    { targetPence: 100000, raisedPence: 35000, loading: true },
    { targetPence: 100000, raisedPence: 35000, error: 'Unavailable' },
  ]) {
    const preview = fundingContributionPreview(funding, 12345);
    assert.equal(preview.amountPence, 12345);
    assert.equal(preview.canProject, false);
    assert.equal(preview.progress, null);
    const html = render(funding, 12345);
    assert.match(html, /Your contribution/);
    assert.match(html, /£123.45/);
    assert.match(html, /data-preview-known="false"/);
    assert.doesNotMatch(html, /data-preview-top|data-preview-progress|% with your gift/);
    if (!fundingVisualState(funding).known)
      assert.doesNotMatch(html, /role="progressbar"|data-fill-top|£0|£1,000|% funded/);
  }
});

test('invalid or cleared amounts remove the preview while keeping received funding', () => {
  const funding = { targetPence: 100000, raisedPence: 35000 };
  for (const amount of [null, undefined, NaN, Infinity, -1, 0, 2.5, '10000', 100000001]) {
    const preview = fundingContributionPreview(funding, amount);
    assert.equal(preview.amountPence, null);
    assert.equal(preview.canProject, false);
    const html = render(funding, amount);
    assert.match(html, /aria-valuenow="35"/);
    assert.doesNotMatch(html, /data-preview-top|data-preview-progress|% with your gift/);
    assert.doesNotMatch(html, /(?:points|x1|x2|y1|y2|cy|cx)="[^"]*(?:NaN|Infinity)/);
  }
});

test('zero and nearly complete confirmed balances have accurate preview bounds', () => {
  const empty = render({ targetPence: 100000, raisedPence: 0 }, 1);
  assert.match(empty, /Ready to fund/);
  assert.match(empty, /&lt;1% with your gift/);
  assert.match(empty, /data-preview-bottom="0.045"/);
  assert.doesNotMatch(empty, /class="jic-funding-glass-liquid"/);
  const almost = render({ targetPence: 100000, raisedPence: 99999 }, 1);
  assert.match(almost, /Part funded/);
  assert.match(almost, /data-funding-full="false"/);
  assert.match(almost, /data-preview-full="true"/);
  assert.match(almost, /99% funded/);
});

test('a preview cannot supply missing confirmed progress to the glass directly', () => {
  for (const progress of [null, undefined, NaN, Infinity]) {
    const html = renderToStaticMarkup(
      React.createElement(FundingGlass, { progress, previewProgress: 0.5 }),
    );
    assert.match(html, /data-funding-known="false"/);
    assert.doesNotMatch(html, /data-preview-top|data-preview-progress/);
  }
});
