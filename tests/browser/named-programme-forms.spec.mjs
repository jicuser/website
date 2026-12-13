import { test, expect } from '@playwright/test';
import { PROGRAMME_FORM_DEFINITIONS } from '../helpers/programmeFormDefinitions.mjs';
import { SERVICE_FORM_DEFINITIONS } from '../helpers/serviceFormDefinitions.mjs';
import { isFieldVisible } from '../../supabase/functions/custom-forms/validation.mjs';

const id = (number) => `50000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const ownerId = id(1);
const receipt = id(99);
const timestamp = '2026-12-11T12:00:00Z';
const hiddenPage = 'adhan-iqamah-course';

function dataSet() {
  const forms = PROGRAMME_FORM_DEFINITIONS.map((definition, index) => ({
    ...definition,
    id: id(100 + index),
    version: 1,
    published_version: definition.page_slug === hiddenPage ? null : 1,
    enabled: definition.page_slug !== hiddenPage,
    updated_at: timestamp,
  }));
  const pages = forms.map((form, index) => ({
    id: id(200 + index),
    slug: form.page_slug,
    title: form.title.replace(/ enquiry$/, ''),
    body: `Published details for ${form.title.replace(/ enquiry$/, '')}.`,
    schedule: 'See the published programme details.',
    image_url: '',
    placement: ['fundamentals-of-arabic', 'seekers-gateway'].includes(form.page_slug)
      ? '/education/courses'
      : form.page_slug === 'youth-islamic-studies'
        ? '/youth/classes-skills'
        : '/worship',
    kind: form.page_slug === 'after-maghrib' ? 'event' : 'course',
    registration: form.page_slug === 'youth-islamic-studies' ? 'interest' : 'enquiry',
    form_id: form.id,
    form: { id: form.id, slug: form.slug, open: form.enabled },
    published: form.page_slug !== hiddenPage,
    updated_at: timestamp,
  }));
  forms.push({
    ...SERVICE_FORM_DEFINITIONS.find((definition) => definition.slug === 'class-interest'),
    id: id(190),
    version: 1,
    published_version: 1,
    enabled: true,
    updated_at: timestamp,
  });
  return { forms, pages };
}

async function fixture(
  page,
  { signedIn = false, pageOverrides = {}, closedForms = [], failFirst = false } = {},
) {
  const data = dataSet();
  for (const form of data.forms) if (closedForms.includes(form.slug)) form.enabled = false;
  for (const entry of data.pages) {
    Object.assign(entry, pageOverrides[entry.slug]);
    if (entry.form)
      entry.form.open = data.forms.find((form) => form.id === entry.form_id)?.enabled === true;
  }
  const state = {
    ...data,
    reads: [],
    submissions: [],
    pageWrites: [],
    otherWrites: [],
    errors: [],
  };
  page.on('pageerror', (error) => state.errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(
    ({ signedIn, ownerId }) => {
      if (window !== window.top || !['127.0.0.1', 'localhost'].includes(location.hostname)) return;
      sessionStorage.setItem('jic-salawat-shown', '1');
      if (signedIn)
        sessionStorage.setItem(
          'sb-127-auth-token',
          JSON.stringify({
            access_token: 'preview-token',
            refresh_token: 'local-test-only',
            token_type: 'bearer',
            expires_at: Math.floor(Date.now() / 1000) + 3600,
            user: { id: ownerId, email: 'editor@example.invalid' },
          }),
        );
    },
    { signedIn, ownerId },
  );
  // All data and writes are intercepted. These tests cannot send real enquiries.
  await page.route('**/*', (route) =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );
  await page.route('**/preview-api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const name = url.pathname.split('/').at(-1);
    const body = request.method() === 'POST' ? request.postDataJSON() : {};
    let value = [];
    if (name === 'get_my_account_access') value = { features: {}, version: 0, links: [] };
    else if (name === 'get_my_profile')
      value = signedIn
        ? {
            id: ownerId,
            display_name: 'Programme editor',
            is_owner: true,
            is_active: true,
            permissions: [],
            staff_kinds: [],
          }
        : null;
    else if (name === 'get_site_page')
      value = state.pages.find((entry) => entry.slug === body.p_slug && entry.published) || null;
    else if (name === 'list_site_pages')
      value = state.pages.filter(
        (entry) => entry.published && (!body.p_placement || entry.placement === body.p_placement),
      );
    else if (name === 'site_pages') value = state.pages;
    else if (name === 'page_content') value = url.searchParams.has('content_key') ? null : [];
    else if (name === 'get_public_form') {
      state.reads.push(body.p_slug);
      value =
        state.forms.find(
          (form) => form.slug === body.p_slug && form.enabled && form.published_version,
        ) || null;
    } else if (name === 'list_public_forms')
      value = state.forms.filter((form) => form.enabled && form.published_version);
    else if (name === 'admin_forms_overview')
      value = state.forms.map((form) => ({
        ...form,
        can_manage: true,
        new_count: 0,
        done_count: 0,
        open_actions: 0,
        people: [
          { user_id: ownerId, display_name: 'Programme editor', role: 'responsible', active: true },
        ],
        pages: state.pages.filter((entry) => entry.form_id === form.id),
      }));
    else if (name === 'save_site_page') {
      state.pageWrites.push(body);
      const saved = { ...body.p_page, updated_at: '2026-12-11T12:15:00Z' };
      delete saved.expected_updated_at;
      if (saved.registration === 'none') saved.form_id = null;
      const form = state.forms.find((entry) => entry.id === saved.form_id);
      saved.form = form
        ? { id: form.id, slug: form.slug, open: form.enabled && Boolean(form.published_version) }
        : null;
      const index = state.pages.findIndex((entry) => entry.id === saved.id);
      if (index >= 0) state.pages[index] = saved;
      else state.pages.push(saved);
      value = saved;
    } else if (name === 'custom-forms') {
      state.submissions.push(body);
      if (failFirst && state.submissions.length === 1)
        return route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'The enquiry could not be saved. Please try again.' }),
        });
      value = { ok: true, id: receipt };
    } else if (/^(save_|publish_|submit_)/.test(name) || url.pathname.includes('/functions/'))
      state.otherWrites.push({ name, body });
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(value) });
  });
  return state;
}

async function fillRequired(form, definition, overrides = {}) {
  const answers = {};
  for (const field of definition.schema.fields) {
    if (!isFieldVisible(field, answers) || (!field.required && !(field.id in overrides))) continue;
    const value =
      overrides[field.id] ??
      {
        text: 'Example learner',
        textarea: 'Please contact me about this programme.',
        phone: '07700 900123',
        email: 'learner@example.org',
        checkbox: true,
        select: field.options?.[0],
        multiselect: field.options?.slice(0, 1),
        number: field.minimum ?? 1,
        date: '2026-12-20',
      }[field.type];
    const input = form.locator(`[name="${field.id}"]`);
    if (field.type === 'checkbox') await input.setChecked(value);
    else if (['select', 'multiselect'].includes(field.type)) await input.selectOption(value);
    else await input.fill(String(value));
    answers[field.id] = value;
  }
  return answers;
}

for (const definition of PROGRAMME_FORM_DEFINITIONS.filter(
  (form) => form.page_slug !== hiddenPage,
)) {
  test(`${definition.page_slug} opens and submits its own named form`, async ({ page }) => {
    const failFirst = definition.page_slug === 'fundamentals-of-arabic';
    const state = await fixture(page, { failFirst });
    await page.goto(`/pages/${definition.page_slug}`);
    const programme = state.pages.find((entry) => entry.slug === definition.page_slug);
    await expect(
      page.getByRole('heading', { level: 1, name: programme.title, exact: true }),
    ).toBeVisible();
    const cta = page.getByRole('link', {
      name:
        programme.registration === 'interest' ? 'Register interest' : 'Ask about this programme',
      exact: true,
    });
    await expect(cta).toHaveAttribute(
      'href',
      `/forms/${definition.slug}?programme=${definition.page_slug}`,
    );
    await cta.click();
    await expect(
      page.getByRole('heading', { level: 1, name: definition.title, exact: true }),
    ).toBeVisible();
    const form = page.locator('.smart-form');
    await expect(form.locator('.public-form-context')).toHaveText(`Programme: ${programme.title}`);
    await form.getByRole('button', { name: 'Show all questions', exact: true }).click();
    await expect(form.locator('[name="course_interest"]')).toHaveCount(0);
    await expect(
      page.locator(`.public-custom-form a[href="/pages/${definition.page_slug}"]`),
    ).toBeVisible();
    const answers = await fillRequired(
      form,
      definition,
      definition.page_slug === 'youth-islamic-studies'
        ? {
            contact_type: 'Parent or guardian',
            learner_age_group: '11–15',
            learner_first_name: 'Example child',
            guardian_contact: true,
          }
        : {},
    );
    await form.getByRole('button', { name: 'Review answers', exact: true }).click();
    await expect(form.locator('.smart-form-review')).toBeVisible();
    expect(state.submissions).toEqual([]);
    await form.getByRole('button', { name: 'Send enquiry', exact: true }).click();
    if (failFirst) {
      await expect(page.getByRole('alert')).toContainText('Please try again.');
      await expect(page.getByRole('heading', { name: 'Thank you', exact: true })).toHaveCount(0);
      await expect(form.locator('.smart-form-review')).toContainText('Example learner');
      await form.getByRole('button', { name: 'Send enquiry', exact: true }).click();
    }
    await expect(page.getByRole('heading', { name: 'Thank you', exact: true })).toBeVisible();
    await expect(page.getByText(`Reference: ${receipt}`, { exact: true })).toBeVisible();
    await expect(
      page.getByText(
        'The team will follow up about this programme. Your enquiry does not confirm a place or take a payment.',
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: `Back to ${programme.title}`, exact: true }),
    ).toHaveAttribute('href', `/pages/${definition.page_slug}`);
    expect(state.submissions).toHaveLength(failFirst ? 2 : 1);
    expect(state.submissions.at(-1)).toMatchObject({
      action: 'submit',
      slug: definition.slug,
      version: 1,
      answers,
    });
    expect(state.submissions.at(-1).answers.course_interest).toBeUndefined();
    if (failFirst)
      expect(state.submissions[0].idempotency_key).toBe(state.submissions[1].idempotency_key);
    expect(state.reads).toContain(definition.slug);
    expect(state.reads).not.toContain('class-interest');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    expect(state.errors).toEqual([]);
    expect(state.otherWrites).toEqual([]);
  });
}

test('closed forms, hidden Adhan and explicit no-registration pages do not expose a working form CTA', async ({
  page,
}) => {
  const state = await fixture(page, {
    closedForms: ['after-maghrib-enquiry'],
    pageOverrides: { 'open-quran-circle': { registration: 'none' } },
  });
  await page.goto('/pages/after-maghrib');
  await expect(
    page.getByText('This programme’s online enquiry form is currently unavailable.', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(page.locator('a[href^="/forms/after-maghrib-enquiry"]')).toHaveCount(0);
  await page.goto('/forms/after-maghrib-enquiry');
  await expect(page.getByRole('heading', { name: /currently closed/ })).toBeVisible();
  await expect(page.locator('.smart-form')).toHaveCount(0);
  await page.goto('/pages/open-quran-circle');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Open Qur’an Circle', exact: true }),
  ).toBeVisible();
  await expect(page.locator('a[href^="/forms/open-quran-circle-enquiry"]')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Programme enquiries', exact: true })).toHaveCount(
    0,
  );
  await page.goto(`/pages/${hiddenPage}`);
  await expect(
    page.getByRole('heading', { name: 'This page is not available.', exact: true }),
  ).toBeVisible();
  await page.goto(`/forms/${hiddenPage}-enquiry`);
  await expect(page.getByRole('heading', { name: /currently closed/ })).toBeVisible();
  await expect(page.locator('.smart-form')).toHaveCount(0);
  expect(state.submissions).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('a published class preselects its own subject in the shared enquiry', async ({ page }) => {
  const slug = 'fundamentals-of-arabic';
  const state = await fixture(page, {
    pageOverrides: {
      [slug]: {
        registration: 'none',
        form_id: id(190),
        form: { id: id(190), slug: 'class-interest', open: true },
      },
    },
  });
  const programme = state.pages.find((entry) => entry.slug === slug);
  await page.goto(`/pages/${slug}`);
  await page.getByRole('link', { name: 'Ask about this programme', exact: true }).click();
  const form = page.locator('.smart-form');
  await expect(form.locator('.public-form-context')).toHaveText(`Programme: ${programme.title}`);
  await form.getByRole('button', { name: 'Show all questions', exact: true }).click();
  await expect(form.locator('[name="course_interest"]')).toHaveValue(programme.title);
  expect(state.submissions).toEqual([]);
  await page.goto('/forms/class-interest?programme=seekers-gateway');
  await expect(form.locator('.public-form-context')).toHaveCount(0);
  await form.getByRole('button', { name: 'Show all questions', exact: true }).click();
  await expect(form.locator('[name="course_interest"]')).toHaveValue('');
});

test('a mismatched programme query cannot relabel another programme’s form or inject a subject answer', async ({
  page,
}) => {
  const state = await fixture(page);
  const definition = PROGRAMME_FORM_DEFINITIONS[0];
  await page.goto(`/forms/${definition.slug}?programme=seekers-gateway`);
  await expect(
    page.getByRole('heading', { level: 1, name: definition.title, exact: true }),
  ).toBeVisible();
  await expect(
    page.locator('.public-custom-form a[href="/pages/fundamentals-of-arabic"]'),
  ).toBeVisible();
  await expect(page.locator('.public-custom-form a[href="/pages/seekers-gateway"]')).toHaveCount(0);
  const form = page.locator('.smart-form');
  await form.getByRole('button', { name: 'Show all questions', exact: true }).click();
  await expect(form.locator('[name="course_interest"]')).toHaveCount(0);
  expect(state.submissions).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('an explicit optional programme enquiry previews without writing and remains linked after saving', async ({
  page,
}) => {
  const target = PROGRAMME_FORM_DEFINITIONS[0];
  const state = await fixture(page, {
    signedIn: true,
    pageOverrides: { [target.page_slug]: { registration: 'none', form_id: null, form: null } },
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/admin?section=content&view=pages');
  const programme = state.pages.find((entry) => entry.slug === target.page_slug);
  const formDefinition = state.forms.find((entry) => entry.slug === target.slug);
  await page.getByRole('button', { name: `Edit ${programme.title}`, exact: true }).click();
  await page.getByLabel('Registration', { exact: true }).selectOption('enquiry');
  await page.getByLabel('Linked form', { exact: true }).selectOption(formDefinition.id);
  const preview = page.frameLocator('iframe[title="Added page website preview"]');
  const cta = preview.getByRole('link', { name: 'Ask about this programme', exact: true });
  await expect(cta).toHaveAttribute('href', `/forms/${target.slug}?programme=${target.page_slug}`);
  expect(state.pageWrites).toEqual([]);
  expect(state.submissions).toEqual([]);
  await cta.click();
  await expect(preview.getByRole('status').filter({ hasText: 'Preview link:' })).toBeVisible();
  const iframe = page
    .frames()
    .find((frame) => frame.url().includes(`/pages/${target.page_slug}?preview=1`));
  const draft = await iframe.evaluate(() => window.__jicPagePreview.page);
  expect(draft.registration).toBe('enquiry');
  expect(draft.form).toEqual({ slug: target.slug, open: true });
  expect(draft).not.toHaveProperty('schema');
  await page.getByRole('button', { name: 'Save page changes', exact: true }).click();
  await expect(
    page.getByText('Page saved and visible on the website.', { exact: true }),
  ).toBeVisible();
  expect(state.pageWrites).toHaveLength(1);
  expect(state.pageWrites[0].p_page).toMatchObject({
    registration: 'enquiry',
    form_id: formDefinition.id,
    published: true,
  });
  await expect(page.getByLabel('Registration', { exact: true })).toHaveValue('enquiry');
  await expect(page.getByLabel('Linked form', { exact: true })).toHaveValue(formDefinition.id);
  await page.getByLabel('Registration', { exact: true }).selectOption('none');
  await expect(
    preview.getByRole('link', { name: 'Ask about this programme', exact: true }),
  ).toHaveCount(0);
  expect(state.pageWrites).toHaveLength(1);
  await page.getByRole('button', { name: 'Save page changes', exact: true }).click();
  await expect.poll(() => state.pageWrites.length).toBe(2);
  expect(state.pageWrites[1].p_page).toMatchObject({ registration: 'none', form_id: null });
  expect(state.forms.find((entry) => entry.slug === target.slug).enabled).toBe(true);
  expect(state.submissions).toEqual([]);
  expect(state.errors).toEqual([]);
  expect(state.otherWrites).toEqual([]);
});

test('a programme decoration draft survives its nested form editor and is protected when opening responses', async ({
  page,
}) => {
  const target = PROGRAMME_FORM_DEFINITIONS[0];
  const state = await fixture(page, { signedIn: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/admin?section=content&view=pages');
  const programme = state.pages.find((entry) => entry.slug === target.page_slug);
  await page.getByRole('button', { name: `Edit ${programme.title}`, exact: true }).click();
  const decoration = page.getByRole('combobox', { name: 'Background detail', exact: true });
  await expect(decoration).toBeEnabled();
  await decoration.selectOption('snow');
  const preview = page.frameLocator('iframe[title="Added page website preview"]');
  await expect(preview.locator('.jic-hero-atmosphere[data-effect="snow"]')).toBeVisible();
  await page
    .getByRole('button', { name: '+ Create this programme’s own form', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Create form', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Content page editor', exact: true })).toBeHidden();
  const dialogs = [];
  page.once('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.accept();
  });
  await page.getByRole('button', { name: 'Close editor', exact: true }).click();
  await expect(decoration).toHaveValue('snow');
  await expect(page.getByText('Unsaved decoration', { exact: true })).toBeVisible();
  await expect(preview.locator('.jic-hero-atmosphere[data-effect="snow"]')).toBeVisible();
  expect(dialogs).toEqual(['Discard unsaved form changes?']);
  page.once('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });
  await page.getByRole('link', { name: 'Open form & responses', exact: true }).click();
  await expect(page).toHaveURL('/admin?section=content&view=pages');
  await expect(decoration).toHaveValue('snow');
  expect(dialogs.at(-1)).toBe('Discard unsaved page changes and open this form?');
  expect(state.pageWrites).toEqual([]);
  expect(state.submissions).toEqual([]);
  expect(state.otherWrites).toEqual([]);
  expect(state.errors).toEqual([]);
});
