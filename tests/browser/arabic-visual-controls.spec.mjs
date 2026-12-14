import { test, expect } from '@playwright/test';
import { sitewideFixture } from './helpers/sitewideFixture.mjs';

// Keep the direct glyph-tap checks valid even under a non-phone CI project.
test.use({ hasTouch: true });

async function openWordStudy(page, width) {
  await page.setViewportSize({ width, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  const state = await sitewideFixture(page);
  await page.addInitScript(() => {
    sessionStorage.setItem('jic-salawat-shown', '1');
    localStorage.removeItem('jic.arabic.builder.v1');
    localStorage.removeItem('jic.arabic.builder.v2');
    localStorage.removeItem('jic.arabic.word-study.v1');
    localStorage.setItem('jic-theme', 'light');
  });
  await page.goto('/learning/arabic');
  await expect(page.getByRole('heading', { level: 1, name: /Learn Arabic/ })).toBeVisible();
  await expect(
    page
      .getByRole('navigation', { name: 'Arabic learning tools' })
      .getByRole('button', { name: 'A word', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  const study = page.getByRole('region', { name: 'Explore one word', exact: true });
  const canvas = study.locator('.arabic-guided-canvas');
  await expectSentence(canvas, 'هَذَا', 'hādhā', 'This');
  return { state, study, canvas };
}

async function openPlayground(page, width) {
  const { state } = await openWordStudy(page, width);
  await page
    .getByRole('navigation', { name: 'Arabic learning tools' })
    .getByRole('button', { name: 'A sentence', exact: true })
    .click();
  // The hierarchy builder is the direct workspace child. The optional,
  // separate SentenceBuilder lives under More sentence patterns.
  const builder = page.locator('#arabic-workspace > .arabic-builder');
  await expect(builder).toHaveCount(1);
  await expect(builder).toBeVisible();
  const explorer = builder.getByRole('region', { name: 'Sentence structure', exact: true });
  const result = explorer.locator('.arabic-structure-sentence');
  await expectSentence(result, 'هَذَا بَيْتِي', 'hādhā baytī', 'This is my house');
  return { state, builder, explorer, result };
}

async function expectSentence(result, arabic, latin, english) {
  // The accessible original and the visible pronunciation/meaning must agree.
  // Do not import the grammar engine here: these are independent learner examples.
  await expect(result.locator('.arabic-glyphs > .sr-only')).toHaveText(arabic);
  await expect(result.locator('.arabic-pronunciation')).toHaveText(latin);
  await expect(result.locator('.arabic-translation')).toHaveText(english);
  await expect(result.locator('[data-renderer-fallback]')).toHaveCount(0);
}

async function expectPhoneFit(page) {
  const size = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  expect(size.content, 'The phone page should not need sideways scrolling').toBeLessThanOrEqual(
    size.viewport + 1,
  );
}

async function expectInlineChoices(page, builder, title) {
  const choices = builder.getByRole('region', { name: title, exact: true });
  await expect(choices).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  const layout = await choices.evaluate((element) => {
    const panel = element.closest('.arabic-study-inspector');
    const view = element.closest('.arabic-study-viewport');
    if (!panel || !view) return null;
    const box = panel.getBoundingClientRect();
    const bounds = view.getBoundingClientRect();
    return {
      inside:
        box.left >= bounds.left &&
        box.right <= bounds.right &&
        box.top >= bounds.top &&
        box.bottom <= bounds.bottom,
      height: box.height,
      viewportHeight: innerHeight,
    };
  });
  expect(layout, 'Choices must use the unscaled viewer inspector').not.toBeNull();
  expect(layout.inside, 'Choices remain inside the bounded Arabic viewer').toBe(true);
  expect(layout.height, 'The choice panel should not fill the phone screen').toBeLessThan(
    layout.viewportHeight * 0.7,
  );
  await expectPhoneFit(page);
  return choices;
}

async function expectMarkConnection(result, part, mark) {
  const layer = result.locator('.arabic-connection-layer');
  const ink = result.locator(
    `.arabic-script .arabic-glyph-ink[data-part="${part}"][data-mark="${mark}"]`,
  );
  await expect(layer).toHaveAttribute('data-connection-part', part);
  await expect(layer).toHaveAttribute(
    'data-connection-source-index',
    await ink.getAttribute('data-source-index'),
  );
  const sourceIndex = await ink.getAttribute('data-source-index');
  await expect(result).toHaveAttribute('data-focus-source-index', sourceIndex);
  const closeup = result
    .locator('xpath=ancestor::section[contains(@class, "arabic-structure-explorer")]')
    .locator('.arabic-structure-mark-note .arabic-glyph-closeup');
  await expect(closeup).toBeVisible();
  await expect(closeup).toHaveAttribute('data-focus-source-index', sourceIndex);
  // Result text commits before the measured SVG overlay settles. Read both
  // rectangles in the same frame and wait for the real ink to be enclosed.
  await expect
    .poll(
      () =>
        result.evaluate(
          (element, { part, mark }) => {
            const glyph = element.querySelector(
              `.arabic-script .arabic-glyph-ink[data-part="${part}"][data-mark="${mark}"]`,
            );
            const circle = element.querySelector('.arabic-connection-ring');
            if (!glyph || !circle) return false;
            const inkBox = glyph.getBoundingClientRect();
            const ringBox = circle.getBoundingClientRect();
            return (
              ringBox.left < inkBox.left &&
              ringBox.top < inkBox.top &&
              ringBox.right > inkBox.right &&
              ringBox.bottom > inkBox.bottom
            );
          },
          { part, mark },
        ),
      { message: 'The settled ring must enclose the selected vowel ink' },
    )
    .toBe(true);
  expect(await layer.evaluate((element) => getComputedStyle(element).pointerEvents)).toBe('none');
}

const markPath = (result, part, mark) =>
  result.locator(`.arabic-script [data-part="${part}"][data-mark="${mark}"] path`).first();

async function selectNode(explorer, id) {
  const control = explorer.locator(`button[data-structure-node="${id}"]`);
  await control.focus();
  await control.press('Enter');
  return control;
}

async function chooseFamily(choices, family) {
  await choices
    .getByRole('group', { name: 'Beginning families', exact: true })
    .getByRole('button', { name: family, exact: true })
    .click();
}

async function inkInfo(path) {
  await expect(path).toBeVisible();
  return path.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return {
      fill: getComputedStyle(element).fill,
      outlineLength: element.getTotalLength(),
      width: bounds.width,
      height: bounds.height,
      centreY: bounds.top + bounds.height / 2,
    };
  });
}

async function tapVisibleInk(page, path) {
  await path.scrollIntoViewIfNeeded();
  // A mark can have a hole in its middle. Find a painted point rather than
  // dispatching a synthetic click or forcing a click through another control.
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
  expect(point, 'The coloured Arabic mark must have visible, directly tappable ink').not.toBeNull();
  await page.touchscreen.tap(point.x, point.y);
}

async function expectGuidedMark(study, sourceIndex, part, mark) {
  const canvas = study.locator('.arabic-guided-canvas');
  const layer = canvas.locator('.arabic-connection-layer');
  const ink = canvas.locator(
    `.arabic-script .arabic-glyph-ink[data-source-index="${sourceIndex}"]`,
  );
  await expect(ink).toHaveAttribute('data-part', part);
  await expect(ink).toHaveAttribute('data-mark', mark);
  await expect(layer).toHaveAttribute('data-connection-part', part);
  await expect(layer).toHaveAttribute('data-connection-source-index', String(sourceIndex));
  const note = study.locator('.arabic-guided-note');
  await expect(note).toHaveAttribute('data-focus-source-index', String(sourceIndex));
  await expect(note.locator('.arabic-glyph-closeup')).toHaveAttribute(
    'data-focus-source-index',
    String(sourceIndex),
  );
  await expect
    .poll(
      () =>
        canvas.evaluate((element, sourceIndex) => {
          const glyph = element.querySelector(
            `.arabic-script .arabic-glyph-ink[data-source-index="${sourceIndex}"]`,
          );
          const ring = element.querySelector('.arabic-connection-ring');
          if (!glyph || !ring) return false;
          const inkBox = glyph.getBoundingClientRect();
          const ringBox = ring.getBoundingClientRect();
          return (
            inkBox.width > 0 &&
            inkBox.height > 0 &&
            ringBox.left < inkBox.left &&
            ringBox.top < inkBox.top &&
            ringBox.right > inkBox.right &&
            ringBox.bottom > inkBox.bottom
          );
        }, sourceIndex),
      { message: 'The guided word ring must enclose the tapped original mark, not its whole word' },
    )
    .toBe(true);
  expect(await layer.evaluate((element) => getComputedStyle(element).pointerEvents)).toBe('none');
}

for (const width of [390, 320]) {
  test(`guided pointing words keep fixed sounds and exact vowel focus at ${width}px`, async ({
    page,
  }, info) => {
    const { state, study, canvas } = await openWordStudy(page, width);
    await expect(page.locator('#arabic-workspace > .arabic-builder')).toHaveCount(0);
    await expect(
      study.getByRole('group', { name: 'Word types', exact: true }).getByRole('button', {
        name: 'Pointing',
        exact: true,
      }),
    ).toHaveAttribute('aria-pressed', 'true');
    const pointing = study.getByRole('group', { name: 'Choose a pointing word', exact: true });
    await pointing.getByRole('button', { name: 'hādhihi: feminine', exact: true }).click();
    await expectSentence(canvas, 'هَذِهِ', 'hādhihi', 'This');

    // The final i is a fixed sound in hādhihi, not an invented owner or case.
    const finalKasra = canvas
      .locator('.arabic-script .arabic-glyph-ink[data-source-index="5"] path')
      .first();
    const kasraInk = await inkInfo(finalKasra);
    const letterInk = await inkInfo(
      canvas.locator('.arabic-script .arabic-glyph-ink[data-source-index="4"] path').first(),
    );
    expect(kasraInk.fill).not.toBe(letterInk.fill);
    await tapVisibleInk(page, finalKasra);
    await expectGuidedMark(study, 5, 'pointing:2:context', 'kasra');
    const note = study.locator('.arabic-guided-note');
    await expect(note).toHaveAttribute('data-guided-explanation', 'short-vowel');
    await expect(note).toContainText('fixed pointing word');
    await expect(note).toContainText('not a changing noun-case ending');
    await expectSentence(canvas, 'هَذِهِ', 'hādhihi', 'This');
    await expect(study.getByRole('button', { name: /^Whose\?/ })).toHaveCount(0);

    const inside = study.getByRole('button', { name: 'Look inside', exact: true });
    await inside.click();
    const inspection = study.getByRole('region', { name: 'Look inside the word', exact: true });
    await expect(
      inspection.getByRole('button', { name: 'Reading parts', exact: true }),
    ).toBeVisible();
    await expect(
      inspection.getByRole('button', { name: 'Meaningful parts', exact: true }),
    ).toHaveCount(0);
    await inspection.getByRole('button', { name: 'Letters & vowels', exact: true }).click();
    const sounds = inspection.getByRole('group', {
      name: 'Letters and vowels in this word',
      exact: true,
    });
    await expect(sounds.locator('button[data-guided-source-index]')).toHaveCount(6);
    await expect(sounds.locator('[data-guided-source-index="5"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await sounds.locator('[data-guided-source-index="3"]').focus();
    await sounds.locator('[data-guided-source-index="3"]').press('Enter');
    await expectGuidedMark(study, 3, 'pointing:1:context', 'kasra');
    await expectSentence(canvas, 'هَذِهِ', 'hādhihi', 'This');
    await expectPhoneFit(page);
    await page.keyboard.press('Escape');
    await expect(inspection).toHaveCount(0);
    await expect(inside).toBeFocused();

    await study
      .getByRole('group', { name: 'Near or far', exact: true })
      .getByRole('button', { name: 'That', exact: true })
      .click();
    await expectSentence(canvas, 'تِلْكَ', 'tilka', 'That');
    await expect(canvas.locator('.arabic-connection-layer')).toHaveCount(0);
    await pointing.getByRole('button', { name: 'dhālika: masculine', exact: true }).click();
    await expectSentence(canvas, 'ذَلِكَ', 'dhālika', 'That');
    await study
      .getByRole('group', { name: 'Near or far', exact: true })
      .getByRole('button', { name: 'This', exact: true })
      .click();
    await expectSentence(canvas, 'هَذَا', 'hādhā', 'This');
    await expectPhoneFit(page);

    // A feminine, far-away pointing word must keep that agreement when the
    // learner moves from its fixed spelling to a complete sentence.
    await pointing.getByRole('button', { name: 'hādhihi: feminine', exact: true }).click();
    await study
      .getByRole('group', { name: 'Near or far', exact: true })
      .getByRole('button', { name: 'That', exact: true })
      .click();
    await study.getByRole('button', { name: 'Use in a sentence', exact: true }).click();
    await expect(
      page
        .getByRole('navigation', { name: 'Arabic learning tools' })
        .getByRole('button', { name: 'A sentence', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    const sentenceResult = page.locator(
      '#arabic-workspace > .arabic-builder .arabic-structure-explorer .arabic-structure-sentence',
    );
    await expectSentence(
      sentenceResult,
      'تِلْكَ مَدْرَسَتِي',
      'tilka madrasatī',
      'That is my school',
    );
    await expectPhoneFit(page);
    expect(state.errors).toEqual([]);
    await page.screenshot({ path: info.outputPath('guided-pointing-word.png'), fullPage: true });
  });

  test(`real Arabic vowels keep their own colours and open inline choices at ${width}px`, async ({
    page,
  }, info) => {
    const { state, builder, explorer, result } = await openPlayground(page, width);
    await selectNode(explorer, 'part:owner');
    await builder
      .getByRole('region', { name: 'Whose?', exact: true })
      .getByRole('button', { name: /^Our\b/ })
      .click();
    await expectSentence(result, 'هَذَا بَيْتُنَا', 'hādhā baytunā', 'This is our house');

    const stemTa = result.locator('.arabic-script [data-part="stem"][data-character="ت"]');
    const dammaPath = markPath(result, 'case', 'damma');
    const damma = await inkInfo(dammaPath);
    const stemFill = await stemTa
      .locator('path')
      .first()
      .evaluate((path) => getComputedStyle(path).fill);
    const taBounds = await stemTa.boundingBox();
    expect(damma.outlineLength).toBeGreaterThan(0);
    expect(damma.width).toBeGreaterThan(0);
    expect(damma.height).toBeGreaterThan(0);
    expect(damma.fill, 'The actual ḍamma must not inherit the blue of its joined letter').not.toBe(
      stemFill,
    );
    expect(damma.centreY).toBeLessThan(taBounds.y + taBounds.height / 2);
    expect(damma.fill).toBe(
      await result
        .locator('.arabic-pronunciation')
        .getByText('u', { exact: true })
        .evaluate((element) => getComputedStyle(element).color),
    );

    await tapVisibleInk(page, dammaPath);
    const choices = await expectInlineChoices(page, builder, 'The beginning sets the ending');
    await expectMarkConnection(result, 'case', 'damma');
    await chooseFamily(choices, 'Actions');
    await expectSentence(result, 'هَذَا بَيْتُنَا', 'hādhā baytunā', 'This is our house');
    await choices.getByRole('button', { name: /^I saw\b/ }).click();
    await expectSentence(result, 'رَأَيْتُ بَيْتَنَا', 'raʾaytu baytanā', 'I saw our house');
    const fatha = await inkInfo(markPath(result, 'case', 'fatha'));
    expect(fatha.fill).not.toBe(damma.fill);
    expect(fatha.fill).not.toBe(stemFill);
    expect(fatha.outlineLength).toBeGreaterThan(0);
    await expectMarkConnection(result, 'case', 'fatha');

    await chooseFamily(choices, 'Location');
    await expectSentence(result, 'رَأَيْتُ بَيْتَنَا', 'raʾaytu baytanā', 'I saw our house');
    await choices.getByRole('button', { name: /^In\b/ }).click();
    await expectSentence(result, 'فِي بَيْتِنَا', 'fī baytinā', 'In our house');
    const kasra = await inkInfo(markPath(result, 'case', 'kasra'));
    const updatedTa = await stemTa.boundingBox();
    expect(kasra.fill).not.toBe(fatha.fill);
    expect(kasra.fill).not.toBe(damma.fill);
    expect(kasra.fill).not.toBe(stemFill);
    expect(kasra.centreY, 'Kasra should be below the letter it belongs to').toBeGreaterThan(
      updatedTa.y + updatedTa.height / 2,
    );
    await expect(choices.getByRole('button', { name: /^In\b/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expectInlineChoices(page, builder, 'The beginning sets the ending');
    await expectMarkConnection(result, 'case', 'kasra');
    expect(state.errors).toEqual([]);
    await page.screenshot({ path: info.outputPath('vowel-choices.png'), fullPage: true });
  });

  test(`his becomes hi after in, with owner choices, word search and Escape at ${width}px`, async ({
    page,
  }, info) => {
    const { state, builder, explorer, result } = await openPlayground(page, width);
    await selectNode(explorer, 'part:owner');
    const owners = await expectInlineChoices(page, builder, 'Whose?');
    await owners.getByRole('button', { name: /^His\b/ }).click();
    await expectSentence(result, 'هَذَا بَيْتُهُ', 'hādhā baytuhu', 'This is his house');
    await expect(owners.getByRole('button', { name: /^Their · two people/ })).toHaveCount(0);
    await owners.getByRole('button', { name: 'More people & no owner', exact: true }).click();
    await expect(owners.getByRole('button', { name: /^Their · two people/ })).toBeVisible();
    await expectInlineChoices(page, builder, 'Whose?');
    await owners.getByRole('button', { name: 'Common choices', exact: true }).click();
    await expect(owners.getByRole('button', { name: /^His\b/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await selectNode(explorer, 'word:context:0');
    const beginnings = await expectInlineChoices(page, builder, 'Choose a beginning');
    await chooseFamily(beginnings, 'Location');
    await beginnings.getByRole('button', { name: /^In\b/ }).click();
    await expectSentence(result, 'فِي بَيْتِهِ', 'fī baytihi', 'In his house');
    const caseKasra = await inkInfo(markPath(result, 'case', 'kasra'));
    const ownerKasra = await inkInfo(markPath(result, 'owner', 'kasra'));
    expect(caseKasra.fill).toBe(ownerKasra.fill);
    await expect(markPath(result, 'case', 'damma')).toHaveCount(0);
    await expect(markPath(result, 'owner', 'damma')).toHaveCount(0);

    await selectNode(explorer, 'word:noun');
    await expect(explorer.locator('button[data-structure-node="part:owner"]')).toHaveAccessibleName(
      'Change part: His',
    );
    const croppedOwnerKasra = explorer
      .locator('button[data-structure-node="part:owner"]')
      .locator('.arabic-structure-crop-ink[data-mark="kasra"] path')
      .first();
    await tapVisibleInk(page, croppedOwnerKasra);
    await expect(builder.getByRole('region', { name: 'Whose?', exact: true })).toBeVisible();
    await expectMarkConnection(result, 'owner', 'kasra');
    const wordPicker = explorer.locator('button[data-structure-node="part:stem"]');
    await wordPicker.focus();
    await wordPicker.press('Enter');
    const words = await expectInlineChoices(page, builder, 'Choose a word');
    const search = words.getByRole('searchbox', { name: 'Find an Arabic word', exact: true });
    await search.fill('not-a-word');
    await expect(
      words.getByText('No match yet. Try “house”, “book” or “school”.', { exact: true }),
    ).toBeVisible();
    await search.fill('school');
    await words.getByRole('button', { name: /^School\b/ }).click();
    await expectSentence(result, 'فِي مَدْرَسَتِهِ', 'fī madrasatihi', 'In his school');
    await page.keyboard.press('Escape');
    await expect(words).toHaveCount(0);
    await expect(wordPicker).toBeFocused();
    await expect(wordPicker).toHaveAttribute('aria-expanded', 'false');
    await expect(wordPicker).toHaveAccessibleName('Change part: School');
    await expectSentence(result, 'فِي مَدْرَسَتِهِ', 'fī madrasatihi', 'In his school');
    await expectPhoneFit(page);
    expect(state.errors).toEqual([]);
    await page.screenshot({ path: info.outputPath('his-house-to-school.png'), fullPage: true });
  });

  test(`sentence edits compare before and after without changing the other noun at ${width}px`, async ({
    page,
  }, info) => {
    const { state } = await openPlayground(page, width);
    await page.getByText('More sentence patterns', { exact: true }).click();
    await expect(
      page
        .getByRole('navigation', { name: 'Arabic learning tools' })
        .getByRole('button', { name: 'A sentence', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    // Keep all comparisons scoped to the additional sentence patterns, rather
    // than the primary hierarchy builder, which remains visible above them.
    const patterns = page.locator(
      '#arabic-workspace > .arabic-patterns-host > .arabic-patterns-disclosure',
    );
    const studio = patterns.locator(':scope > .arabic-sentence-studio');
    await expect(studio).toHaveCount(1);
    await expect(
      studio.getByRole('heading', { name: 'Make a sentence', exact: true }),
    ).toBeVisible();
    const builder = studio.locator(':scope > .arabic-builder');
    await expect(builder).toHaveCount(1);
    const result = builder.locator('.arabic-sentence-world > .arabic-result');
    await expectSentence(
      result,
      'كِتَابُنَا فِي بَيْتِهِ',
      'kitābunā fī baytihi',
      'Our book is in his house.',
    );

    await result.getByRole('button', { name: 'Change place owner: His', exact: true }).click();
    const owners = await expectInlineChoices(page, builder, 'Whose place?');
    await owners.getByRole('button', { name: /^Her\b/ }).click();
    await expectSentence(
      result,
      'كِتَابُنَا فِي بَيْتِهَا',
      'kitābunā fī baytihā',
      'Our book is in her house.',
    );
    const comparison = studio.getByRole('region', { name: 'See what changed', exact: true });
    await expect(comparison).toBeVisible();
    await expect(comparison.locator('.arabic-change-latin')).toHaveText([
      'kitābunā fī baytihi',
      'kitābunā fī baytihā',
    ]);

    await tapVisibleInk(page, markPath(result, 'place:case', 'kasra'));
    const beginnings = await expectInlineChoices(page, builder, 'In, from or to?');
    await beginnings.getByRole('button', { name: /^From…/ }).click();
    await expectSentence(
      result,
      'كِتَابُنَا مِنْ بَيْتِهَا',
      'kitābunā min baytihā',
      'Our book is from her house.',
    );
    await expect(markPath(result, 'subject:case', 'damma')).toBeVisible();
    await expect(markPath(result, 'place:case', 'kasra')).toBeVisible();
    await expect(comparison.locator('.arabic-change-latin')).toHaveText([
      'kitābunā fī baytihā',
      'kitābunā min baytihā',
    ]);

    // Closing the patterns or studying a word must not erase this edited sentence.
    const patternsToggle = patterns.locator(':scope > summary');
    await patternsToggle.click();
    await expect(studio).toBeHidden();
    await patternsToggle.click();
    await expect(studio).toBeVisible();
    await expectSentence(
      result,
      'كِتَابُنَا مِنْ بَيْتِهَا',
      'kitābunā min baytihā',
      'Our book is from her house.',
    );

    const learningTools = page.getByRole('navigation', { name: 'Arabic learning tools' });
    await learningTools.getByRole('button', { name: 'A word', exact: true }).click();
    await expect(studio).toBeHidden();
    await learningTools.getByRole('button', { name: 'A sentence', exact: true }).click();
    await expect(studio).toBeVisible();
    await expectSentence(
      result,
      'كِتَابُنَا مِنْ بَيْتِهَا',
      'kitābunā min baytihā',
      'Our book is from her house.',
    );
    await expectPhoneFit(page);
    expect(state.errors).toEqual([]);
    await page.screenshot({ path: info.outputPath('sentence-comparison.png'), fullPage: true });
  });
}

test('a tapped verb ending keeps its own vowel focus when the person also has a prefix', async ({
  page,
}) => {
  const { builder, explorer, result, state } = await openPlayground(page, 390);
  await page
    .getByRole('group', { name: 'Build a thing or an action', exact: true })
    .getByRole('button', { name: 'Say an action', exact: true })
    .click();
  await explorer.getByRole('button', { name: 'When?', exact: true }).click();
  await builder
    .getByRole('region', { name: 'When?', exact: true })
    .getByRole('button', { name: /^Now \/ usually/ })
    .click();
  await selectNode(explorer, 'part:prefix');
  const people = builder.getByRole('region', { name: 'Who?', exact: true });
  await people.getByRole('button', { name: /^You · one woman/ }).click();
  await expectSentence(result, 'تَكْتُبِينَ', 'taktubīna', 'You write');
  const ending = markPath(result, 'ending', 'kasra');
  await tapVisibleInk(page, ending);
  await expect(people).toBeVisible();
  await expectMarkConnection(result, 'ending', 'kasra');
  await tapVisibleInk(page, ending);
  await expect(people).toBeVisible();
  await expectMarkConnection(result, 'ending', 'kasra');
  await people.getByRole('button', { name: /^He\b/ }).click();
  await expectSentence(result, 'يَكْتُبُ', 'yaktubu', 'He writes');
  await expect(explorer.locator('.arabic-structure-mark-note')).toHaveCount(0);
  await expectPhoneFit(page);
  expect(state.errors).toEqual([]);
});

test('a 320px visitor sees the written pronunciation is the guide even without a device voice', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window.speechSynthesis, 'getVoices', { value: () => [] });
  });
  const { canvas } = await openWordStudy(page, 320);
  const listen = canvas.getByRole('button', {
    name: 'Listen to the Arabic with your device voice',
  });
  await expect(listen).toHaveAccessibleDescription(
    'Device audio may differ from the written pronunciation.',
  );
  await expect(
    canvas.getByText('Device audio may differ from the written pronunciation.'),
  ).toBeVisible();
  await listen.click();
  await expect(canvas.getByRole('status')).toContainText('No Arabic voice is available');
  await expect(canvas.locator('.arabic-pronunciation')).toHaveText('hādhā');
  await expectPhoneFit(page);
});
