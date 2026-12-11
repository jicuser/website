import { test, expect } from '@playwright/test';
import { DEFAULT_STAGES } from '../../src/features/projects/model.js';
import { SERVICE_FORM_DEFINITIONS } from '../helpers/serviceFormDefinitions.mjs';

test.use({ screenshot: 'off' });

async function fixture(page, content = {}) {
  const state = { errors: [], writes: [] };
  page.on('pageerror', (error) => state.errors.push(error.message));
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  await page.route('**/*', (route) =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );
  await page.route('**/preview-api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== 'GET' && !path.includes('/rpc/')) state.writes.push(path);
    let data = [];
    if (path.endsWith('/page_content'))
      data = Object.entries(content).map(([content_key, content_value]) => ({
        content_key,
        content_value,
      }));
    else if (path.endsWith('/get_public_form')) {
      const definition = SERVICE_FORM_DEFINITIONS.find(
        (form) => form.slug === request.postDataJSON().p_slug,
      );
      data = definition
        ? { ...definition, id: '60000000-0000-4000-8000-000000000001', version: 1 }
        : null;
    }
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
  });
  return state;
}

for (const [theme, width] of [
  ['light', 320],
  ['dark', 390],
]) {
  test(`unpublished project areas stay selectable without implying zero progress in ${theme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
    await page.addInitScript((value) => localStorage.setItem('jic-theme', value), theme);
    const state = await fixture(page);
    await page.goto('/projects');
    const summary = page.locator('.project-summary');
    await expect(summary).toHaveText('Explore the spaces that bring our community together.');
    const selector = page.getByRole('combobox', { name: 'Floor or area' });
    await expect(selector.getByRole('option')).toHaveCount(4);
    await expect(page.locator('.project-area-workspace:visible')).toHaveCount(1);
    await expect(page.getByText('Details not published', { exact: true })).toHaveCount(0);
    for (const stage of DEFAULT_STAGES) {
      await selector.selectOption(stage.id);
      await expect(page.locator(`#stage-${stage.id}`)).toBeVisible();
      await expect(page.locator('.project-area-workspace:visible')).toHaveCount(1);
      await expect(page.getByRole('heading', { name: stage.title, exact: true })).toBeVisible();
      await expect(selector).toHaveValue(stage.id);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    expect(state.errors).toEqual([]);
    expect(state.writes).toEqual([]);
  });
}

test('project completion denominator counts visible areas with explicitly published statuses', async ({
  page,
}) => {
  const stages = DEFAULT_STAGES.map((stage, index) => ({
    ...stage,
    status: ['completed', 'planned', 'update_pending', 'completed'][index],
    visible: index !== 3,
  }));
  const state = await fixture(page, { masjid_project_stages: JSON.stringify(stages) });
  await page.goto('/projects');
  await expect(page.locator('.project-summary')).toHaveText(
    '1 of 2 areas with published progress marked complete',
  );
  await expect(
    page.getByRole('combobox', { name: 'Floor or area' }).getByRole('option'),
  ).toHaveCount(3);
  await expect(page.locator('.project-status:visible')).toHaveText('Completed');
  await expect(page.locator('.project-area-workspace:visible')).toHaveCount(1);
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});

test('the main hall keeps the chosen space and contribution while browsing project areas', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await fixture(page);
  await page.goto('/projects');
  await page.getByRole('searchbox', { name: 'Find a prayer space' }).fill('D-010');
  await page
    .getByRole('button', { name: 'D-010. Prayer space. Select prayer space.', exact: true })
    .click();
  const panel = page.getByRole('complementary', { name: 'Selected prayer space', exact: true });
  await panel.getByRole('textbox', { name: 'Or choose your amount £', exact: true }).fill('37.50');
  await page.getByRole('button', { name: 'About this area', exact: true }).click();
  await expect(panel).toBeHidden();
  await page.getByRole('button', { name: 'Explore & fund', exact: true }).click();
  await expect(panel.locator('.jic-space-detail-id')).toHaveText('D-010');
  await expect(
    panel.getByRole('textbox', { name: 'Or choose your amount £', exact: true }),
  ).toHaveValue('37.50');
  const areas = page.getByRole('combobox', { name: 'Floor or area' });
  await areas.selectOption('wudu-area');
  await expect(page.locator('.project-area-workspace:visible')).toHaveCount(1);
  await expect(panel).toBeHidden();
  await areas.selectOption('main-prayer-hall');
  await expect(panel.locator('.jic-space-detail-id')).toHaveText('D-010');
  await expect(
    panel.getByRole('textbox', { name: 'Or choose your amount £', exact: true }),
  ).toHaveValue('37.50');
  await expect(page.getByRole('searchbox', { name: 'Find a prayer space' })).toHaveValue('D-010');
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});

test('thin youth and Madrassah pages explain the next step and preserve saved page content', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 850 });
  const state = await fixture(page, {
    'page:/youth/trips-events': JSON.stringify({
      title: 'Saved trips information',
      body: 'Published guidance from our youth team.',
    }),
  });
  for (const [path, description, label, destination] of [
    [
      '/youth/projects',
      'Ask about current projects and how to take part.',
      'Ask about youth projects',
      '/forms/youth-enquiry',
    ],
    [
      '/youth/activities',
      'Ask about current activities, ages and available places.',
      'Explore youth activities',
      '/youth',
    ],
    [
      '/youth/volunteering',
      'Tell us how you would like to help and when you are available.',
      'Ask about volunteering',
      '/get-involved/volunteer',
    ],
    [
      '/youth/classes-skills',
      'Classes and learning opportunities for young people.',
      'Explore classes & programmes',
      '/education/programmes',
    ],
    [
      '/madrassah/contact',
      'Classes, admissions and support for current pupils.',
      'Send a Madrassah enquiry',
      '/forms/madrassah-enquiry',
    ],
    [
      '/madrassah/policies',
      'Request the current policies and parent information from the Madrassah.',
      'Ask about Madrassah policies',
      '/madrassah/contact',
    ],
    [
      '/madrassah/student-portal',
      'Class information and support for pupils and parents.',
      'Contact Madrassah',
      '/madrassah/contact',
    ],
  ]) {
    await page.goto(path);
    await expect(page.locator('.managed-page-copy')).toContainText(description);
    const action = page.locator('main').getByRole('link', { name: label, exact: true });
    await expect(action).toHaveAttribute('href', destination);
    expect((await action.boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
  }
  await page.goto('/youth/trips-events');
  await expect(page.getByRole('heading', { name: 'Saved trips information' })).toBeVisible();
  await expect(page.locator('.managed-page-copy')).toContainText(
    'Published guidance from our youth team.',
  );
  const tripEnquiry = page
    .locator('main')
    .getByRole('link', { name: 'Ask about trips & events', exact: true });
  await expect(tripEnquiry).toHaveAttribute('href', '/forms/youth-enquiry');
  await tripEnquiry.click();
  await expect(page).toHaveURL('/forms/youth-enquiry');
  await expect(
    page.getByRole('heading', {
      name: SERVICE_FORM_DEFINITIONS.find((form) => form.slug === 'youth-enquiry').title,
      exact: true,
      level: 1,
    }),
  ).toBeVisible();
  await expect(page.locator('.smart-form')).toBeVisible();
  expect(state.errors).toEqual([]);
  expect(state.writes).toEqual([]);
});
