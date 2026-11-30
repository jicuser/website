import { test, expect } from '@playwright/test';
import { sitewideFixture } from './helpers/sitewideFixture.mjs';

test.use({ hasTouch: true });

async function openWordViewer(page, width = 390) {
  await page.setViewportSize({ width, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  const state = await sitewideFixture(page);
  await page.addInitScript(() => {
    if (window !== window.top || !['127.0.0.1', 'localhost'].includes(location.hostname)) return;
    localStorage.removeItem('jic.arabic.builder.v1');
    localStorage.removeItem('jic.arabic.builder.v2');
    localStorage.removeItem('jic.arabic.word-study.v1');
    localStorage.setItem('jic-theme', 'light');
  });
  await page.goto('/learning/arabic');
  const study = page.getByRole('region', { name: 'Explore one word', exact: true });
  const viewer = study.getByRole('region', { name: 'Word explorer', exact: true });
  const viewport = viewer.locator('.arabic-study-viewport');
  const world = viewer.locator('.arabic-study-world');
  const surface = viewer.getByRole('group', { name: 'Word explorer canvas', exact: true });
  await expect(study.locator('.arabic-guided-canvas .arabic-glyphs > .sr-only')).toHaveText(
    'هَذَا',
  );
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await viewer.getByRole('button', { name: 'Fit view', exact: true }).click();
  await expect(viewport).toBeVisible();
  await expect(viewer.locator('.arabic-study-inspector')).toHaveCount(0);
  return { state, study, viewer, viewport, world, surface };
}

const scaleOf = (viewport) => viewport.evaluate((element) => Number(element.dataset.studyScale));

const worldOffset = (world) =>
  world.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const frame = element.closest('.arabic-study-viewport').getBoundingClientRect();
    return { x: bounds.left - frame.left, y: bounds.top - frame.top, width: bounds.width };
  });

async function expectWorldFits(viewport) {
  await expect
    .poll(() =>
      viewport.evaluate((element) => {
        const frame = element.getBoundingClientRect();
        const content = element.querySelector('.arabic-study-world').getBoundingClientRect();
        return (
          content.left >= frame.left &&
          content.right <= frame.right &&
          content.top >= frame.top &&
          content.bottom <= frame.bottom
        );
      }),
    )
    .toBe(true);
}

async function tapInk(page, path) {
  await path.scrollIntoViewIfNeeded();
  // Use painted ink, rather than a synthetic event or the empty centre of an Arabic mark.
  const point = await path.evaluate((element) => {
    const box = element.getBBox();
    const matrix = element.getScreenCTM();
    for (let row = 1; row < 25; row += 1) {
      for (let column = 1; column < 25; column += 1) {
        const local = new DOMPoint(
          box.x + (box.width * column) / 25,
          box.y + (box.height * row) / 25,
        );
        if (!element.isPointInFill(local)) continue;
        const screen = local.matrixTransform(matrix);
        if (document.elementFromPoint(screen.x, screen.y) === element)
          return { x: screen.x, y: screen.y };
      }
    }
    return null;
  });
  expect(point, 'The source vowel must be directly tappable inside the viewer').not.toBeNull();
  await page.touchscreen.tap(point.x, point.y);
}

const frameMetrics = (viewer) =>
  viewer.evaluate((element) => ({
    pageHeight: document.documentElement.scrollHeight,
    pageWidth: document.documentElement.scrollWidth,
    screenWidth: innerWidth,
    height: element.getBoundingClientRect().height,
    viewportHeight: element.querySelector('.arabic-study-viewport').getBoundingClientRect().height,
  }));

const inspectorMetrics = (inspector) =>
  inspector.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const frame = element.closest('.arabic-study-viewport').getBoundingClientRect();
    return {
      inside:
        bounds.left >= frame.left &&
        bounds.right <= frame.right &&
        bounds.top >= frame.top &&
        bounds.bottom <= frame.bottom,
      width: bounds.width,
      height: bounds.height,
      maxHeight: frame.height * 0.45,
      transform: getComputedStyle(element).transform,
      overflowY: getComputedStyle(element).overflowY,
    };
  });

test('word viewer camera supports zoom, reset, Fit and keyboard pan without taking page gestures', async ({
  page,
}) => {
  const { state, viewer, viewport, world, surface } = await openWordViewer(page);
  const reset = viewer.getByRole('button', { name: 'Reset view to 100%', exact: true });
  const zoomIn = viewer.getByRole('button', { name: 'Zoom in', exact: true });
  const pan = viewer.getByRole('button', { name: 'Pan view', exact: true });
  await expect(surface).toHaveCSS('touch-action', 'auto');
  await expect(pan).toHaveAttribute('aria-pressed', 'false');

  await reset.click();
  await expect.poll(() => scaleOf(viewport)).toBe(1);
  const fullSize = await worldOffset(world);
  await zoomIn.click();
  await expect.poll(() => scaleOf(viewport)).toBe(1.25);
  await expect.poll(async () => (await worldOffset(world)).width).toBeGreaterThan(fullSize.width);
  await viewer.getByRole('button', { name: 'Zoom out', exact: true }).click();
  await expect.poll(() => scaleOf(viewport)).toBe(1);

  await surface.focus();
  await surface.press('Equal');
  await expect.poll(() => scaleOf(viewport)).toBe(1.25);
  await surface.press('Minus');
  await expect.poll(() => scaleOf(viewport)).toBe(1);
  await zoomIn.click();
  await zoomIn.click();
  await expect.poll(() => scaleOf(viewport)).toBe(1.5625);
  await pan.click();
  await expect(pan).toHaveAttribute('aria-pressed', 'true');
  await expect(surface).toHaveCSS('touch-action', 'none');
  await surface.focus();
  const beforePan = await worldOffset(world);
  await surface.press('ArrowLeft');
  await expect.poll(async () => (await worldOffset(world)).x).toBeLessThan(beforePan.x - 1);
  await surface.press('ArrowRight');
  await expect
    .poll(async () => Math.abs((await worldOffset(world)).x - beforePan.x))
    .toBeLessThan(1);
  await surface.press('Escape');
  await expect(pan).toHaveAttribute('aria-pressed', 'false');
  await expect(surface).toHaveCSS('touch-action', 'auto');

  await viewer.getByRole('button', { name: 'Fit view', exact: true }).click();
  await expect.poll(() => scaleOf(viewport)).toBeLessThanOrEqual(1);
  await expectWorldFits(viewport);
  await zoomIn.click();
  await surface.focus();
  await surface.press('Home');
  await expectWorldFits(viewport);
  await reset.click();
  await expect.poll(() => scaleOf(viewport)).toBe(1);
  expect(state.errors).toEqual([]);
});

for (const width of [390, 320]) {
  test(`source vowel opens an unscaled bounded inspector without growing the ${width}px page`, async ({
    page,
  }) => {
    const { state, study, viewer, viewport } = await openWordViewer(page, width);
    const source = study.locator(
      '.arabic-guided-canvas .arabic-glyph-ink[data-source-index="1"][data-mark="fatha"]',
    );
    await expect(source).toHaveCount(1);
    const before = await frameMetrics(viewer);
    const originalScale = await scaleOf(viewport);
    await tapInk(page, source.locator('path').first());
    const inspector = viewer.locator('.arabic-study-inspector');
    const explanation = inspector.locator('.arabic-guided-note');
    await expect(explanation).toHaveAttribute('data-focus-source-index', '1');
    await expect(explanation).toHaveAttribute('data-guided-explanation', 'short-vowel');
    await expect(explanation.locator('.arabic-glyph-closeup')).toBeVisible();
    await expect.poll(() => scaleOf(viewport)).toBe(originalScale);
    const detail = await inspectorMetrics(inspector);
    expect(detail.inside, 'Inspection must stay inside the existing viewer').toBe(true);
    expect(detail.height).toBeLessThanOrEqual(detail.maxHeight + 1);
    expect(detail.transform, 'Explanation text must not be scaled with the source word').toBe(
      'none',
    );
    expect(detail.overflowY).toBe('auto');
    const after = await frameMetrics(viewer);
    expect(after.height).toBe(before.height);
    expect(after.viewportHeight).toBe(before.viewportHeight);
    expect(after.pageHeight, 'Opening a detail must not append more page content').toBe(
      before.pageHeight,
    );
    expect(after.pageWidth).toBeLessThanOrEqual(after.screenWidth + 1);

    // Camera zoom affects the Arabic source, while its explanation remains the same reading size.
    await viewer.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect.poll(() => scaleOf(viewport)).toBeGreaterThan(originalScale);
    const zoomedDetail = await inspectorMetrics(inspector);
    expect(zoomedDetail.inside).toBe(true);
    expect(zoomedDetail.width).toBe(detail.width);
    expect(zoomedDetail.height).toBe(detail.height);
    expect((await frameMetrics(viewer)).pageHeight).toBe(before.pageHeight);
    await explanation.getByRole('button', { name: 'Close word explanation', exact: true }).click();
    await expect(inspector).toHaveCount(0);
    expect((await frameMetrics(viewer)).height).toBe(before.height);
    expect(state.errors).toEqual([]);
  });
}

test('closing a word detail restores keyboard focus to its rebuilt letter choices', async ({
  page,
}) => {
  const { state, study, viewer } = await openWordViewer(page);
  const inside = study.getByRole('button', { name: 'Look inside', exact: true });
  await inside.click();
  const choices = study.getByRole('region', { name: 'Look inside the word', exact: true });
  await choices.getByRole('button', { name: 'Letters & vowels', exact: true }).click();
  const letter = choices.locator('button[data-guided-source-index="0"]');
  await letter.focus();
  await letter.press('Enter');
  const explanation = viewer.locator('.arabic-guided-note');
  await expect(explanation).toHaveAttribute('data-focus-source-index', '0');
  await expect(explanation.locator('strong[tabindex="-1"]')).toBeFocused();
  await explanation.getByRole('button', { name: 'Close word explanation', exact: true }).click();
  await expect(explanation).toHaveCount(0);
  await expect(choices).toBeVisible();
  await expect(letter).toBeFocused();
  await letter.press('Escape');
  await expect(viewer.locator('.arabic-study-inspector')).toHaveCount(0);
  await expect(inside).toBeFocused();
  expect(state.errors).toEqual([]);
});
