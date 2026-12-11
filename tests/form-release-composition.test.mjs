import test from 'node:test';
import assert from 'node:assert/strict';
import { id } from './helpers/formsDatabase.mjs';
import { donationFormsDatabase } from './helpers/donationFormsDatabase.mjs';
import { SERVICE_FORMS_MIGRATION } from './helpers/serviceFormDefinitions.mjs';
import {
  PROGRAMME_FORMS_MIGRATION,
  PROGRAMME_FORM_DEFINITIONS,
} from './helpers/programmeFormDefinitions.mjs';
import {
  DONATION_FORMS_MIGRATION,
  DONATION_FORM_DEFINITIONS,
} from './helpers/donationFormDefinitions.mjs';
import {
  CAMPAIGN_FORMS_MIGRATION,
  CAMPAIGN_FORM_SCHEMA,
} from './helpers/campaignFormDefinitions.mjs';
import { isFieldVisible } from '../supabase/functions/custom-forms/validation.mjs';

function exampleAnswers(schema) {
  const answers = {};
  for (const field of schema.fields) {
    if (!field.required || !isFieldVisible(field, answers)) continue;
    answers[field.id] = {
      text: 'Example enquiry',
      textarea: 'Please contact me about this.',
      phone: '07700 900123',
      email: 'example@example.test',
      select: field.options?.[0],
      multiselect: field.options?.slice(0, 1),
      checkbox: true,
      number: field.minimum ?? 1,
      date: '2026-12-20',
    }[field.type];
  }
  return answers;
}

test('programme and donor migrations compose with the campaign submission wrapper without widening access', async (t) => {
  const { db, as, rpc } = await donationFormsDatabase();
  t.after(() => db.close());
  await db.exec(SERVICE_FORMS_MIGRATION);
  const generic = await as(null, () => rpc('get_public_form', ['class-interest']), 'anon');
  const priorAnswers = exampleAnswers(generic.schema);
  const priorAttempt = id(9000);
  const priorReceipt = await as(
    null,
    () =>
      rpc('submit_custom_form', [
        generic.slug,
        1,
        priorAnswers,
        'd'.repeat(64),
        priorAttempt,
        null,
        [],
      ]),
    'service_role',
  );
  const priorRow = (await db.query('select * from form_submissions where id=$1', [priorReceipt]))
    .rows[0];

  for (const definition of PROGRAMME_FORM_DEFINITIONS) {
    const oldShared = [
      'fundamentals-of-arabic',
      'seekers-gateway',
      'youth-islamic-studies',
    ].includes(definition.page_slug);
    await db.query(
      `insert into site_pages(slug,title,placement,kind,registration,published,form_id,created_by)
      values($1,$2,$3,'course',$4,$5,$6,$7)`,
      [
        definition.page_slug,
        definition.title.replace(/ enquiry$/, ''),
        definition.page_slug === 'youth-islamic-studies'
          ? '/youth/classes-skills'
          : oldShared
            ? '/education/courses'
            : '/worship',
        definition.page_slug === 'youth-islamic-studies' ? 'interest' : 'none',
        definition.page_slug !== 'adhan-iqamah-course',
        oldShared ? generic.id : null,
        id(1),
      ],
    );
  }
  const campaignBody = {
    title: 'Composition check appeal',
    organiser: 'Fixture organiser',
    category: 'masjid',
    target_pence: 50000,
    story:
      'This isolated programme and donation migration fixture checks that the public form engine composes correctly.',
  };
  const campaign = await as(id(5), () =>
    rpc('save_community_campaign', [null, campaignBody, null]),
  );
  await as(id(7), () => rpc('review_community_campaign', [campaign, 'published', '', 1]));
  const signature = '(text,integer,jsonb,text,uuid,uuid,jsonb)';
  const engineBefore = (
    await db.query(
      `select prosrc,prosecdef,proconfig from pg_proc
    where oid=$1::regprocedure`,
      [`public.submit_custom_form${signature}`],
    )
  ).rows[0];

  // Apply in release order, to the same database and the same existing records.
  await db.exec(PROGRAMME_FORMS_MIGRATION);
  await db.exec(DONATION_FORMS_MIGRATION);
  await db.exec(CAMPAIGN_FORMS_MIGRATION);

  assert.deepEqual(
    (
      await db.query(
        `select prosrc,prosecdef,proconfig from pg_proc
    where oid=$1::regprocedure`,
        [`private.submit_custom_form_before_campaigns${signature}`],
      )
    ).rows[0],
    engineBefore,
  );
  for (const role of ['anon', 'authenticated', 'service_role']) {
    assert.equal(
      (
        await db.query("select has_function_privilege($1,$2,'EXECUTE') allowed", [
          role,
          `public.submit_custom_form${signature}`,
        ])
      ).rows[0].allowed,
      role === 'service_role',
    );
    assert.equal(
      (
        await db.query("select has_function_privilege($1,$2,'EXECUTE') allowed", [
          role,
          `private.submit_custom_form_before_campaigns${signature}`,
        ])
      ).rows[0].allowed,
      false,
    );
  }
  assert.equal(
    await as(
      null,
      () =>
        rpc('submit_custom_form', [
          generic.slug,
          1,
          priorAnswers,
          'd'.repeat(64),
          priorAttempt,
          null,
          [],
        ]),
      'service_role',
    ),
    priorReceipt,
  );
  assert.deepEqual(
    (await db.query('select * from form_submissions where id=$1', [priorReceipt])).rows[0],
    priorRow,
  );

  const publicDefinitions = PROGRAMME_FORM_DEFINITIONS.filter(
    (entry) => entry.page_slug !== 'adhan-iqamah-course',
  );
  for (const definition of publicDefinitions) {
    const page = await as(null, () => rpc('get_site_page', [definition.page_slug]), 'anon');
    assert.equal(
      page.registration,
      definition.page_slug === 'youth-islamic-studies' ? 'interest' : 'enquiry',
    );
    assert.deepEqual(
      { slug: page.form.slug, open: page.form.open },
      { slug: definition.slug, open: true },
    );
  }
  assert.equal(await as(null, () => rpc('get_site_page', ['adhan-iqamah-course']), 'anon'), null);
  assert.equal(
    await as(null, () => rpc('get_public_form', ['adhan-iqamah-course-enquiry']), 'anon'),
    null,
  );

  const campaignSlug = `campaign-${campaign.replaceAll('-', '')}-support`;
  const definitions = [
    ...publicDefinitions,
    ...DONATION_FORM_DEFINITIONS,
    { slug: campaignSlug, schema: CAMPAIGN_FORM_SCHEMA },
  ];
  for (const [index, definition] of definitions.entries()) {
    const form = await as(null, () => rpc('get_public_form', [definition.slug]), 'anon');
    assert.deepEqual(form.schema, definition.schema);
    const answers = exampleAnswers(form.schema);
    const attempt = id(9100 + index);
    const source = index.toString(16).padStart(64, '0');
    const submit = () =>
      as(
        null,
        () => rpc('submit_custom_form', [form.slug, 1, answers, source, attempt, null, []]),
        'service_role',
      );
    const receipt = await submit();
    assert.equal(await submit(), receipt);
    assert.equal(
      (await db.query('select custom_form_id from form_submissions where id=$1', [receipt])).rows[0]
        .custom_form_id,
      form.id,
    );
    assert.equal(
      (
        await db.query(
          'select count(*)::int n from work_tasks where form_id=$1 and assigned_to=$2',
          [receipt, id(1)],
        )
      ).rows[0].n,
      1,
    );
    assert.deepEqual(
      (await as(id(7), () => db.query('select * from form_submissions where id=$1', [receipt])))
        .rows,
      [],
    );
  }
  assert.equal((await db.query('select count(*)::int n from form_submissions')).rows[0].n, 12);
  assert.equal((await db.query('select count(*)::int n from community_payments')).rows[0].n, 0);

  await as(id(7), () => rpc('review_community_campaign', [campaign, 'closed', '', 2]));
  assert.equal(await as(null, () => rpc('get_public_form', [campaignSlug]), 'anon'), null);
  const visible = (
    await as(null, () => db.query('select slug from list_public_forms()'), 'anon')
  ).rows.map((row) => row.slug);
  assert.equal(visible.includes(campaignSlug), false);
  for (const definition of [...publicDefinitions, ...DONATION_FORM_DEFINITIONS])
    assert.ok(visible.includes(definition.slug));
  for (const definition of publicDefinitions)
    assert.equal(
      (await as(null, () => rpc('get_site_page', [definition.page_slug]), 'anon')).form.open,
      true,
    );

  const newCampaign = await as(id(5), () =>
    rpc('save_community_campaign', [
      null,
      { ...campaignBody, title: 'A newly approved fixture appeal' },
      null,
    ]),
  );
  await as(id(7), () => rpc('review_community_campaign', [newCampaign, 'published', '', 1]));
  assert.ok(
    await as(
      null,
      () => rpc('get_public_form', [`campaign-${newCampaign.replaceAll('-', '')}-support`]),
      'anon',
    ),
  );
});
