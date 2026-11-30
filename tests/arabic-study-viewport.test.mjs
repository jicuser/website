import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STUDY_VIEW_LIMITS,
  clampStudyView,
  fitStudyView,
  normaliseStudyGeometry,
  panStudyView,
  revealStudyRect,
  studyViewBounds,
  studyVisibleArea,
  zoomStudyView,
} from '../src/features/arabic/arabicViewportModel.mjs';

const geometry = {
  width: 360,
  height: 320,
  contentWidth: 620,
  contentHeight: 240,
};
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 0.00001, `${actual} ≈ ${expected}`);
const contentPoint = (view, point, size) => ({
  x: (point.x - size.width / 2 - view.x) / view.scale,
  y: (point.y - size.height / 2 - view.y) / view.scale,
});

test('Fit contains a full sentence on a phone without enlarging smaller content', () => {
  const fitted = fitStudyView(geometry);
  near(fitted.scale, 328 / 620);
  assert.equal(fitted.x, 0);
  assert.equal(fitted.y, 0);
  assert.ok(geometry.contentHeight * fitted.scale <= geometry.height - 32);
  assert.equal(fitStudyView({ ...geometry, contentWidth: 200, contentHeight: 100 }).scale, 1);
});

test('pan bounds keep both edges reachable and never allow the world to be lost', () => {
  const bounds = studyViewBounds(geometry, 2);
  const right = panStudyView({ scale: 2, x: 0, y: 0 }, 100000, 100000, geometry);
  const left = panStudyView(right, -200000, -200000, geometry);
  assert.equal(right.x, bounds.maxX);
  assert.equal(right.y, bounds.maxY);
  assert.equal(left.x, bounds.minX);
  assert.equal(left.y, bounds.minY);
  const fitted = fitStudyView(geometry);
  assert.deepEqual(panStudyView(fitted, 100, -100, geometry), fitted);
});

test('zoom keeps the chosen letter under the pointer when away from a boundary', () => {
  const large = { ...geometry, contentWidth: 800, contentHeight: 800 };
  const current = { scale: 1, x: -20, y: 15 };
  const pointer = { x: 230, y: 115 };
  const before = contentPoint(current, pointer, large);
  const enlarged = zoomStudyView(current, 2, large, pointer);
  const after = contentPoint(enlarged, pointer, large);
  near(after.x, before.x);
  near(after.y, before.y);
  const restored = zoomStudyView(enlarged, 1, large, pointer);
  near(restored.x, current.x);
  near(restored.y, current.y);
});

test('mobile inspector leaves a clear upper canvas; desktop inspector leaves a clear left canvas', () => {
  const mobile = studyVisibleArea(360, 320, { left: 12, top: 184, width: 336 });
  assert.deepEqual(mobile, { left: 16, top: 16, right: 344, bottom: 174 });
  const desktop = studyVisibleArea(800, 360, { left: 508, top: 12, width: 280 });
  assert.deepEqual(desktop, { left: 16, top: 16, right: 498, bottom: 344 });
  const fitted = fitStudyView({ ...geometry, visible: mobile });
  assert.ok(fitted.y < 0);
  const bottom = geometry.height / 2 + fitted.y + (geometry.contentHeight * fitted.scale) / 2;
  assert.ok(bottom <= mobile.bottom);
});

test('keyboard focus is moved into the visible canvas without zooming', () => {
  const large = { ...geometry, contentWidth: 800, contentHeight: 800 };
  const current = { scale: 2, x: 0, y: 0 };
  const rect = { left: -30, right: 30, top: 280, bottom: 330 };
  const revealed = revealStudyRect(current, rect, large);
  assert.equal(revealed.scale, 2);
  assert.equal(revealed.x, 46);
  assert.equal(revealed.y, -26);
  const hiddenByInspector = {
    ...large,
    visible: studyVisibleArea(360, 320, { left: 12, top: 184, width: 336 }),
  };
  const adjusted = revealStudyRect(current, rect, hiddenByInspector);
  assert.equal(adjusted.y, -156);
});

test('resize clamps an existing zoomed view instead of leaving empty unreachable content', () => {
  const view = { scale: 1, x: 146, y: 0 };
  const wider = { ...geometry, width: 900, height: 500 };
  assert.deepEqual(clampStudyView(view, wider), { scale: 1, x: 0, y: 0 });
});

test('invalid measurements, movement and zoom inputs always produce finite safe coordinates', () => {
  const invalid = normaliseStudyGeometry({
    width: NaN,
    height: -2,
    contentWidth: Infinity,
    visible: { left: -40, right: -20 },
  });
  for (const value of Object.values(invalid).flatMap((value) =>
    typeof value === 'object' ? Object.values(value) : [value],
  ))
    assert.ok(Number.isFinite(value));
  for (const view of [
    fitStudyView(invalid),
    clampStudyView({ scale: Infinity, x: NaN, y: -Infinity }, geometry),
    zoomStudyView({ scale: 1, x: 0, y: 0 }, 100, geometry),
    zoomStudyView({ scale: 1, x: 0, y: 0 }, -100, geometry),
    panStudyView({ scale: 1, x: 0, y: 0 }, Infinity, NaN, geometry),
    revealStudyRect({ scale: 1, x: 0, y: 0 }, { left: NaN }, geometry),
  ]) {
    assert.ok(Object.values(view).every(Number.isFinite));
    assert.ok(view.scale >= STUDY_VIEW_LIMITS.minScale && view.scale <= STUDY_VIEW_LIMITS.maxScale);
  }
});
