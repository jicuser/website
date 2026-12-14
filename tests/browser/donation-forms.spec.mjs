import { test, expect } from '@playwright/test';
import { DONATION_FORM_DEFINITIONS } from '../helpers/donationFormDefinitions.mjs';
import { CAMPAIGN_FORM_SCHEMA } from '../helpers/campaignFormDefinitions.mjs';
import { validateAnswers } from '../../supabase/functions/custom-forms/validation.mjs';
import { normalisePrayerLayoutOptions } from '../../src/features/prayer-spaces/layout.js';

const campaignId = '51000000-0000-4000-8000-000000000001';
const campaignFormSlug = `campaign-${campaignId.replaceAll('-', '')}-support`;
const campaign = {
  id: campaignId,
  slug: 'prayer-hall-fixture',
  title: 'Prayer hall fixture appeal',
  organiser: 'Fixture organiser',
  story: 'An approved fixture appeal used to check the separate campaign enquiry journey.',
  category: 'masjid',
  reference: 'JIC-FIXTURE',
  status: 'published',
  target_pence: 10000000,
  raised_pence: 35000,
  enquiry_form_slug: campaignFormSlug,
  enquiry_form_open: true,
};
const receipt = '51000000-0000-4000-8000-000000000099';
const forms = new Map(
  DONATION_FORM_DEFINITIONS.map((definition, index) => [
    definition.slug,
    {
      ...definition,
      id: `51000000-0000-4000-8000-${String(index + 10).padStart(12, '0')}`,
      version: 1,
    },
  ]),
);
forms.set(campaignFormSlug, {
  id: '51000000-0000-4000-8000-000000000020',
  slug: campaignFormSlug,
  title: `${campaign.title} — support enquiry`,
  description:
    'Ask the team about this appeal. This form does not take a payment or confirm a transfer.',
  version: 1,
  schema: CAMPAIGN_FORM_SCHEMA,
});

async function fixture(
  page,
  { failFirst = false, campaignChanges = {}, missing = [], fundingOverride } = {},
) {
  const activeCampaign = { ...campaign, ...campaignChanges };
  const state = { writes: [], errors: [], reads: [] };
  await page.addInitScript(() => sessionStorage.setItem('jic-salawat-shown', '1'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  page.on('pageerror', (error) => state.errors.push(error.message));
  // Block external hosts. Every form and finance response is local test data.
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
      data = [
        {
          content_key: 'prayer_space_appeal',
          content_value: JSON.stringify({
            layout: normalisePrayerLayoutOptions(),
            campaignSlug: campaign.slug,
            unitTargetPence: 100000,
          }),
        },
      ];
    if (path.endsWith('/get_my_account_access')) data = { features: {}, version: 0, links: [] };
    if (path.endsWith('/public_community_campaigns')) {
      const requested = request.postDataJSON()?.p_slug;
      data = !requested || requested === activeCampaign.slug ? [activeCampaign] : [];
    }
    if (path.endsWith('/public_prayer_space_funding')) {
      data = {
        campaign_id: campaign.id,
        catalog_ready: true,
        spaces: [{ space_id: 'B-006', target_pence: 100000, raised_pence: 35000, sponsors: [] }],
      };
      if (fundingOverride) data = await fundingOverride(data);
    }
    if (path.endsWith('/get_public_form')) {
      const { p_slug } = request.postDataJSON();
      state.reads.push(p_slug);
      data =
        missing.includes(p_slug) ||
        (p_slug === campaignFormSlug &&
          (activeCampaign.status !== 'published' || !activeCampaign.enquiry_form_open))
          ? null
          : forms.get(p_slug) || null;
    }
    if (path.endsWith('/custom-forms')) {
      const body = request.postDataJSON();
      state.writes.push(body);
      validateAnswers(forms.get(body.slug).schema, body.answers);
      status = failFirst && state.writes.length === 1 ? 503 : 200;
      data = status === 503 ? { error: 'Please try again.' } : { ok: true, id: receipt };
    }
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
  });
  return state;
}

async function allQuestions(page) {
  const form = page.locator('.smart-form');
  await form.getByRole('button', { name: 'Show all questions', exact: true }).click();
  return form;
}

for (const definition of DONATION_FORM_DEFINITIONS) {
  test(`${definition.slug} has its own public questions and fits on a phone`, async ({ page }) => {
    const state = await fixture(page);
    await page.goto(`/forms/${definition.slug}`);
    await expect(
      page.getByRole('heading', { name: definition.title, level: 1, exact: true }),
    ).toBeVisible();
    const form = await allQuestions(page);
    for (const field of definition.schema.fields.filter((item) => !item.show_when))
      await expect(form.locator(`[name="${field.id}"]`)).toHaveCount(1);
    await expect(form.locator('[name="transferred_on"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    expect(state.reads).toContain(definition.slug);
    expect(state.writes).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}

test('giving hub separates general, breakfast, project and Ramadan workflows and carries editable intent', async ({
  page,
}) => {
  const state = await fixture(page);
  await page.goto('/donate');
  const purpose = page.getByRole('navigation', { name: 'Choose a donation purpose', exact: true });
  for (const href of [
    '/fund-a-prayer-space',
    '/donate?purpose=fajr-breakfast#give',
    '/ramadan',
    '/projects',
  ])
    await expect(purpose.locator(`a[href="${href}"]`)).toBeVisible();
  const enquiry = page.getByRole('link', {
    name: 'Tell the team about your donation',
    exact: true,
  });
  await expect(enquiry).toHaveAttribute('href', '/forms/donation-enquiry?amount=20&frequency=once');
  await page.getByRole('button', { name: 'Monthly', exact: true }).click();
  await page.getByLabel('Donation amount in pounds').fill('45.50');
  await expect(enquiry).toHaveAttribute(
    'href',
    '/forms/donation-enquiry?amount=45.50&frequency=monthly',
  );
  await page.getByRole('button', { name: 'Ramadan daily', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Open Ramadan daily giving', exact: true }),
  ).toHaveAttribute('href', '/ramadan/daily-giving');
  await page.getByRole('button', { name: 'Monthly', exact: true }).click();
  await enquiry.click();
  const form = await allQuestions(page);
  await expect(form.locator('[name="amount"]')).toHaveValue('45.50');
  await expect(form.locator('[name="frequency"]')).toHaveValue('Monthly');
  await form.locator('[name="amount"]').fill('30');
  await expect(form.locator('[name="amount"]')).toHaveValue('30');
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('donation review retries without losing answers and confirms only the enquiry', async ({
  page,
}) => {
  const state = await fixture(page, { failFirst: true });
  await page.goto('/forms/donation-enquiry?amount=20&frequency=once&payment_status=received');
  const form = await allQuestions(page);
  await form.locator('[name="name"]').fill('Example donor');
  await form.locator('[name="phone"]').fill('07700 900123');
  await form.locator('[name="intention"]').selectOption('I have made a bank transfer');
  await form.locator('[name="purpose"]').fill('General support for JIC');
  await form.locator('[name="amount"]').fill('45.50');
  await form.locator('[name="transferred_on"]').fill('2026-12-11');
  await form.locator('[name="transfer_reference"]').fill('REPORTED-TRANSFER');
  await form.getByRole('button', { name: 'Review answers', exact: true }).click();
  await expect(form.locator('.smart-form-review')).toContainText('REPORTED-TRANSFER');
  expect(state.writes).toEqual([]);
  await form.getByRole('button', { name: 'Send enquiry', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Please try again.');
  await expect(form.locator('.smart-form-review')).toContainText('Example donor');
  await expect(page.getByRole('heading', { name: 'Thank you', exact: true })).toHaveCount(0);
  await form.getByRole('button', { name: 'Send enquiry', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Thank you', exact: true })).toBeVisible();
  await expect(page.getByText(`Reference: ${receipt}`, { exact: true })).toBeVisible();
  const summary = page.locator('.public-form-receipt-details');
  await expect(summary).toContainText('ForGeneral support for JIC');
  await expect(summary).toContainText('Reported amount£45.50');
  await expect(summary).toContainText('Payment statusTransfer reported, receipt not confirmed');
  await expect(page.locator('.public-custom-form')).toContainText('No payment has been taken.');
  await expect(page.locator('.public-custom-form')).toContainText(
    'check any reported transfer before recording it as received',
  );
  expect(state.writes).toHaveLength(2);
  expect(state.writes[0].idempotency_key).toBe(state.writes[1].idempotency_key);
  expect(state.writes[1]).toMatchObject({
    action: 'submit',
    slug: 'donation-enquiry',
    version: 1,
    answers: {
      name: 'Example donor',
      phone: '07700 900123',
      intention: 'I have made a bank transfer',
      purpose: 'General support for JIC',
      amount: '45.50',
      frequency: 'One off',
      transferred_on: '2026-12-11',
      transfer_reference: 'REPORTED-TRANSFER',
    },
  });
  expect(state.errors).toEqual([]);
});

test('a selected prayer space is carried as editable context without reserving or paying for it', async ({
  page,
}) => {
  test.setTimeout(45000);
  const state = await fixture(page);
  await page.goto('/fund-a-prayer-space?space=B-006#whole-space');
  const panel = page.getByRole('complementary', { name: 'Selected prayer space', exact: true });
  await expect(panel.locator('.jic-space-detail-id')).toHaveText('B-006');
  await panel.getByLabel('Or choose your amount').fill('125.50');
  await expect(
    panel.getByRole('link', { name: 'Ask about supporting this space', exact: true }),
  ).toHaveAttribute('href', '/forms/prayer-space-support?amount=125.50&space=B-006');
  await panel.getByRole('button', { name: 'Support this appeal', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Your contribution', exact: true });
  await expect(dialog).toContainText('Choosing a space does not reserve it.');
  const enquire = dialog.getByRole('link', { name: 'Send a prayer-space enquiry', exact: true });
  await expect(enquire).toHaveAttribute(
    'href',
    '/forms/prayer-space-support?amount=125.5&space=B-006',
  );
  await enquire.click();
  const form = await allQuestions(page);
  await expect(form.locator('[name="amount"]')).toHaveValue('125.5');
  await expect(form.locator('[name="space_id"]')).toHaveValue('B-006');
  await form.locator('[name="space_id"]').fill('B-007');
  await expect(form.locator('[name="space_id"]')).toHaveValue('B-007');
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('a funding refresh does not drop the reviewed space while someone uses their bank app', async ({
  page,
}) => {
  test.setTimeout(45000);
  let startRefresh;
  let finishRefresh;
  const refreshStarted = new Promise((resolve) => {
    startRefresh = resolve;
  });
  const released = new Promise((resolve) => {
    finishRefresh = resolve;
  });
  let delayRefresh = false;
  const state = await fixture(page, {
    fundingOverride: async (data) => {
      if (!delayRefresh) return data;
      startRefresh();
      await released;
      return { ...data, spaces: [] };
    },
  });
  try {
    await page.goto('/fund-a-prayer-space?space=B-006#whole-space');
    const panel = page.getByRole('complementary', { name: 'Selected prayer space', exact: true });
    await expect(panel.getByRole('button', { name: /Remaining amount/ })).toBeVisible();
    await panel.getByLabel('Or choose your amount').fill('125.50');
    await panel.getByRole('button', { name: 'Support this appeal', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Your contribution', exact: true });
    const enquiry = dialog.getByRole('link', { name: 'Send a prayer-space enquiry', exact: true });
    await expect(dialog).toContainText('Your selected space: B-006.');
    delayRefresh = true;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await refreshStarted;
    await expect(dialog).toContainText('Your selected space: B-006.');
    await expect(dialog).toContainText('JIC-FIXTURE');
    await expect(enquiry).toHaveAttribute(
      'href',
      '/forms/prayer-space-support?amount=125.5&space=B-006',
    );
    finishRefresh();
    await expect(dialog).toContainText('Matching to this space cannot be confirmed right now.');
    await expect(enquiry).toHaveAttribute(
      'href',
      '/forms/prayer-space-support?amount=125.5&space=B-006',
    );
    expect(state.writes).toEqual([]);
  } finally {
    finishRefresh();
  }
});

test('each building area points to its own support form', async ({ page }) => {
  test.setTimeout(45000);
  const state = await fixture(page);
  for (const [area, slug] of [
    ['wudu-area', 'wudu-area-support'],
    ['community-hall', 'community-hall-support'],
    ['madrassah-floor', 'madrassah-floor-support'],
  ]) {
    await page.goto(`/projects/${area}`);
    await expect(
      page
        .locator(`#stage-${area}`)
        .getByRole('link', { name: 'Ask the project team', exact: true }),
    ).toHaveAttribute('href', `/forms/${slug}`);
  }
  await page.goto('/projects?area=main-prayer-hall');
  await expect(
    page.locator('.project-footer-actions a[href="/forms/prayer-space-support"]'),
  ).toBeVisible();
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test('a campaign offers only its returned dedicated form and unavailable campaign forms stay closed', async ({
  page,
}) => {
  const state = await fixture(page);
  await page.goto(`/fundraise/${campaign.slug}`);
  const link = page.getByRole('link', { name: 'Send a campaign enquiry', exact: true });
  await expect(link).toHaveAttribute('href', `/forms/${campaignFormSlug}`);
  await link.click();
  await expect(
    page.getByRole('heading', { name: forms.get(campaignFormSlug).title, level: 1, exact: true }),
  ).toBeVisible();
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

for (const campaignChanges of [
  { status: 'closed', enquiry_form_open: false },
  { enquiry_form_open: false },
]) {
  test(`campaign form is unavailable when ${campaignChanges.status || 'staff close its form'}`, async ({
    page,
  }) => {
    const state = await fixture(page, { campaignChanges });
    await page.goto(`/fundraise/${campaign.slug}`);
    await expect(
      page.getByRole('heading', { level: 1, name: campaign.title, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Send a campaign enquiry', exact: true }),
    ).toHaveCount(0);
    await expect(page.locator('main')).toContainText(
      campaignChanges.status
        ? 'This campaign is closed.'
        : 'This campaign’s enquiry form is currently closed.',
    );
    await page.goto(`/forms/${campaignFormSlug}`);
    await expect(
      page.getByRole('heading', { name: /currently closed|unavailable/i }),
    ).toBeVisible();
    await expect(page.locator('.smart-form')).toHaveCount(0);
    expect(state.writes).toEqual([]);
    expect(state.errors).toEqual([]);
  });
}
