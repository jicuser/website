import { test, expect } from '@playwright/test';
import { SERVICE_FORM_DEFINITIONS } from '../helpers/serviceFormDefinitions.mjs';

// These are the actual published definitions seeded by the migration, not a
// second hand-written schema that could make an incomplete form look healthy.
const forms = new Map(
  SERVICE_FORM_DEFINITIONS.map((definition, index) => [
    definition.slug,
    {
      ...definition,
      id: `40000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      version: 1,
    },
  ]),
);
const receipt = '40000000-0000-4000-8000-000000000099';

async function fixture(
  page,
  { content = {}, missing = [], failFirst = false, sitePages = {} } = {},
) {
  const state = { reads: [], writes: [], errors: [] };
  await page.addInitScript(() => {
    if (window !== window.top || !['127.0.0.1', 'localhost'].includes(location.hostname)) return;
    sessionStorage.setItem('jic-salawat-shown', '1');
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  page.on('pageerror', (error) => state.errors.push(error.message));
  // No test can contact the real database or send a real enquiry.
  await page.route('**/*', (route) =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );
  await page.route('**/preview-api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let data = [];
    let status = 200;
    if (path.endsWith('/page_content'))
      data = Object.entries(content).map(([content_key, content_value]) => ({
        content_key,
        content_value,
      }));
    if (path.endsWith('/get_my_account_access')) data = { features: {}, version: 0, links: [] };
    if (path.endsWith('/get_site_page')) data = sitePages[request.postDataJSON().p_slug] || null;
    if (path.endsWith('/get_public_form')) {
      const { p_slug } = request.postDataJSON();
      state.reads.push(p_slug);
      data = missing.includes(p_slug) ? null : forms.get(p_slug) || null;
    }
    if (path.endsWith('/custom-forms')) {
      state.writes.push(request.postDataJSON());
      status = failFirst && state.writes.length === 1 ? 503 : 200;
      data = status === 503 ? { error: 'Please try again.' } : { ok: true, id: receipt };
    }
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
  });
  return state;
}

for (const definition of SERVICE_FORM_DEFINITIONS) {
  test(`${definition.slug} opens the published questions without an account`, async ({ page }) => {
    const state = await fixture(page);
    await page.goto(`/forms/${definition.slug}`);
    await expect(
      page.getByRole('heading', { level: 1, name: definition.title, exact: true }),
    ).toBeVisible();
    const form = page.locator('.smart-form');
    await form.getByRole('button', { name: 'Show all questions', exact: true }).click();
    await expect(form.getByRole('button', { name: 'Review answers', exact: true })).toBeVisible();
    for (const field of definition.schema.fields.filter((field) => !field.show_when)) {
      await expect(form.locator(`[name="${field.id}"]`)).toHaveCount(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    expect(state.reads).toContain(definition.slug);
    expect(state.writes).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}

test('service pages offer their specific enquiry instead of losing the visitor in general contact', async ({
  page,
}) => {
  test.setTimeout(45000);
  const state = await fixture(page);
  const destinations = [
    ['/education/courses', 'Register class interest', 'class-interest'],
    ['/services/quran-classes', 'Register class interest', 'class-interest'],
    ['/youth', 'Send enquiry', 'youth-enquiry'],
    ['/services/support', 'Send a community enquiry', 'community-enquiry'],
    ['/services/marriage-family', 'Ask to speak with the Imam', 'imam-enquiry'],
    ['/services/skills-careers', 'Ask about skills & careers at JIC', 'skills-careers-enquiry'],
  ];
  for (const [path, label, slug] of destinations) {
    await page.goto(path);
    if (path === '/education/courses') {
      await expect(page.locator('a[href="/forms/class-interest"]')).toBeHidden();
      await page.getByText('Other class enquiries', { exact: true }).click();
    }
    const section =
      path === '/services/support' ||
      path === '/services/marriage-family' ||
      path === '/services/skills-careers'
        ? page.getByRole('region', { name: 'Ask the JIC team', exact: true })
        : page;
    await expect(section.getByRole('link', { name: label, exact: true })).toHaveAttribute(
      'href',
      `/forms/${slug}`,
    );
  }
  for (const path of [
    '/youth/projects',
    '/youth/activities',
    '/youth/trips-events',
    '/youth/classes-skills',
  ]) {
    await page.goto(path);
    await expect(page.locator('main a[href="/forms/youth-enquiry"]')).toBeVisible();
  }
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

for (const [path, slug] of [
  ['/get-involved/volunteer', 'volunteer-enquiry'],
  ['/services/certificates', 'certificate-request'],
]) {
  test(`${path} embeds its own form`, async ({ page }) => {
    const state = await fixture(page);
    await page.goto(path);
    await expect(page.locator('.smart-form')).toBeVisible();
    expect(state.reads).toContain(slug);
    expect(state.reads).not.toContain('contact-us');
    expect(state.writes).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}

test('Fajr badge joining and breakfast donations are reachable while dates await confirmation', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-10T05:00:00Z'));
  const state = await fixture(page, {
    content: {
      fajr_club_page: JSON.stringify({ title: 'Fajr form coverage', event: { enabled: false } }),
    },
  });
  await page.goto('/fajr-club');
  await expect(page.getByRole('heading', { level: 1, name: 'Fajr form coverage' })).toBeVisible();
  const mornings = page.locator('#fajr-mornings');
  await expect(
    mornings.getByRole('heading', { name: 'Dates to be confirmed', exact: true }),
  ).toBeVisible();
  const registration = page.getByRole('link', { name: 'Join & collect badges', exact: true });
  await expect(registration).toHaveAttribute('href', '/fajr-club#fajr-attendance');
  await expect(page.locator('a[href="/forms/fajr-club-registration"], a[href="/forms/fajr-breakfast-support"]')).toHaveCount(0);
  await registration.click();
  await expect(page).toHaveURL('/fajr-club#fajr-attendance');
  const badges = page.locator('#fajr-attendance');
  await expect(badges.getByRole('link', { name: 'Request an account', exact: true })).toBeVisible();
  await expect(badges.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
  await page.locator('#fajr-support a[href="/donate?purpose=fajr-breakfast#give"]').click();
  await expect(page).toHaveURL('/donate?purpose=fajr-breakfast#give');
  await expect(page.getByRole('heading', { level: 1, name: 'Donate towards breakfast' })).toBeVisible();
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('a missing published service form explains closure and offers contact without claiming receipt', async ({
  page,
}) => {
  const state = await fixture(page, { missing: ['volunteer-enquiry'] });
  await page.goto('/forms/volunteer-enquiry');
  await expect(page.getByRole('heading', { name: /currently closed|unavailable/i })).toBeVisible();
  await expect(
    page
      .locator('.public-custom-form')
      .getByRole('link', { name: 'Contact the centre', exact: true }),
  ).toHaveAttribute('href', '/contact');
  await expect(page.locator('.smart-form')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Thank you', exact: true })).toHaveCount(0);
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('volunteer enquiry keeps answers after a failed send, omits a changed age branch and retries once', async ({
  page,
}) => {
  const state = await fixture(page, { failFirst: true });
  await page.goto('/get-involved/volunteer');
  const form = page.locator('.smart-form');
  await form.getByRole('button', { name: 'Show all questions', exact: true }).click();
  await form.getByLabel('Your name (adult or parent/guardian)').fill('Example volunteer');
  await form.getByLabel('Phone number').fill('0121 000 0000');
  await form.getByLabel('Who is this enquiry for?').selectOption('As a parent or guardian');
  await form.getByLabel('Young person’s age group').selectOption('16–17');
  await form
    .getByLabel('What would you like to help with?')
    .selectOption(['Children’s breakfast', 'Website, design or media']);
  await form.getByLabel('When are you usually available?').fill('Saturday mornings');
  await form.getByLabel('Who is this enquiry for?').selectOption('For myself (18 or over)');
  await expect(form.getByLabel('Young person’s age group')).toHaveCount(0);
  await form.getByRole('button', { name: 'Review answers', exact: true }).click();
  await expect(form.locator('.smart-form-review')).toContainText('Saturday mornings');
  await expect(form.locator('.smart-form-review')).not.toContainText('16–17');
  expect(state.writes).toEqual([]);
  await form.getByRole('button', { name: 'Send enquiry', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Please try again.');
  await expect(page.getByRole('heading', { name: 'Thank you', exact: true })).toHaveCount(0);
  await expect(form.locator('.smart-form-review')).toContainText('Example volunteer');
  await form
    .getByRole('button', { name: 'Edit When are you usually available?', exact: true })
    .click();
  await expect(form.getByLabel('When are you usually available?')).toHaveValue('Saturday mornings');
  await form.getByRole('button', { name: 'Review answers', exact: true }).click();
  await form.getByRole('button', { name: 'Send enquiry', exact: true }).evaluate((button) => {
    button.click();
    button.click();
  });
  await expect(page.getByRole('heading', { name: 'Thank you', exact: true })).toBeVisible();
  await expect(page.getByText(`Reference: ${receipt}`, { exact: true })).toBeVisible();
  expect(state.writes).toHaveLength(2);
  expect(state.writes[0].idempotency_key).toBe(state.writes[1].idempotency_key);
  expect(state.writes[1]).toMatchObject({
    action: 'submit',
    slug: 'volunteer-enquiry',
    version: 1,
    answers: {
      name: 'Example volunteer',
      phone: '0121 000 0000',
      contact_type: 'For myself (18 or over)',
      interests: ['Children’s breakfast', 'Website, design or media'],
      availability: 'Saturday mornings',
    },
  });
  expect(state.writes[1].answers.age_band).toBeUndefined();
  expect(state.errors).toEqual([]);
});

test('Fajr family enquiries require valid child numbers and an accompanying adult before a receipt', async ({
  page,
}) => {
  const state = await fixture(page);
  await page.goto('/forms/fajr-club-registration');
  const form = page.locator('.smart-form');
  await form.getByRole('button', { name: 'Show all questions', exact: true }).click();
  await form.getByLabel('Parent or guardian name').fill('Example parent');
  await form.getByLabel('Phone number').fill('0121 000 0000');
  await form.getByLabel('How many children would attend?').fill('11');
  await form.getByLabel('Children’s age groups').selectOption(['5–7', '8–10']);
  await form.getByLabel('Which announced dates or school holiday?').fill('Winter school holidays');
  const review = () => form.getByRole('button', { name: 'Review answers', exact: true }).click();
  await review();
  await expect(form.getByRole('alert')).toContainText('How many children');
  expect(state.writes).toEqual([]);
  await form.getByLabel('How many children would attend?').fill('2');
  await review();
  await expect(form.getByRole('alert')).toContainText('accompanying adult');
  expect(state.writes).toEqual([]);
  await form
    .getByLabel(
      'I am the parent or guardian and an accompanying adult will stay with the children throughout.',
    )
    .check();
  await review();
  await expect(form.locator('.smart-form-review')).toContainText('Winter school holidays');
  await form.getByRole('button', { name: 'Send enquiry', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Thank you', exact: true })).toBeVisible();
  await expect(page.getByText(`Reference: ${receipt}`, { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      'The team will confirm dates and availability. Parents and guardians stay with their children.',
      { exact: true },
    ),
  ).toBeVisible();
  expect(state.writes).toHaveLength(1);
  expect(state.writes[0]).toMatchObject({
    action: 'submit',
    slug: 'fajr-club-registration',
    version: 1,
    answers: {
      parent_name: 'Example parent',
      phone: '0121 000 0000',
      children: 2,
      age_bands: ['5–7', '8–10'],
      preferred_dates: 'Winter school holidays',
      adult_stays: true,
    },
  });
  expect(state.errors).toEqual([]);
});

test('an optional class enquiry preserves its verified programme context without requiring registration', async ({
  page,
}) => {
  const programme = {
    slug: 'adult-quran-reading',
    title: 'Adult Quran reading',
    placement: '/education/courses',
    body: 'Enquire about suitability and availability.',
    registration: 'none',
    form: { slug: 'class-interest', open: true },
  };
  const state = await fixture(page, { sitePages: { [programme.slug]: programme } });
  await page.goto(`/pages/${programme.slug}`);
  await expect(
    page.getByRole('heading', { level: 1, name: programme.title, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Registration information', exact: true }),
  ).toHaveCount(0);
  const enquiry = page.getByRole('region', { name: 'Programme enquiries', exact: true });
  const link = enquiry.getByRole('link', { name: 'Ask about this programme', exact: true });
  await expect(link).toHaveAttribute('href', '/forms/class-interest?programme=adult-quran-reading');
  await link.click();
  const form = page.locator('.smart-form');
  await form.getByRole('button', { name: 'Show all questions', exact: true }).click();
  await expect(form.getByLabel('Which class or subject interests you?')).toHaveValue(
    programme.title,
  );
  await expect(
    page.getByRole('link', { name: `← Back to ${programme.title}`, exact: true }),
  ).toHaveAttribute('href', `/pages/${programme.slug}`);
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('no-registration pages keep unrelated, closed or removed forms hidden', async ({ page }) => {
  const base = {
    placement: '/education/courses',
    registration: 'none',
    body: 'Programme information.',
  };
  const sitePages = {
    'unrelated-form': {
      ...base,
      slug: 'unrelated-form',
      title: 'Unrelated form',
      form: { slug: 'volunteer-enquiry', open: true },
    },
    'closed-enquiry': {
      ...base,
      slug: 'closed-enquiry',
      title: 'Closed enquiry',
      form: { slug: 'class-interest', open: false },
    },
    'removed-enquiry': { ...base, slug: 'removed-enquiry', title: 'Removed enquiry', form: null },
  };
  const state = await fixture(page, { sitePages });
  for (const programme of Object.values(sitePages)) {
    await page.goto(`/pages/${programme.slug}`);
    await expect(
      page.getByRole('heading', { level: 1, name: programme.title, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Programme enquiries', exact: true }),
    ).toHaveCount(0);
    await expect(page.locator('main a[href^="/forms/"]')).toHaveCount(0);
  }
  // An arbitrary query string must not attach a different programme's title.
  await page.goto('/forms/class-interest?programme=unrelated-form');
  const form = page.locator('.smart-form');
  await form.getByRole('button', { name: 'Show all questions', exact: true }).click();
  await expect(form.getByLabel('Which class or subject interests you?')).toHaveValue('');
  await expect(
    page.getByRole('link', { name: '← Back to Unrelated form', exact: true }),
  ).toHaveCount(0);
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});
