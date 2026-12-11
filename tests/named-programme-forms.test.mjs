import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { formsDatabase, id } from './helpers/formsDatabase.mjs';
import { SERVICE_FORMS_MIGRATION } from './helpers/serviceFormDefinitions.mjs';
import {
  PROGRAMME_FORM_DEFINITIONS,
  PROGRAMME_FORMS_MIGRATION,
} from './helpers/programmeFormDefinitions.mjs';
import {
  isFieldVisible,
  validateAnswers,
  validateSchema,
} from '../supabase/functions/custom-forms/validation.mjs';

const source = 'd'.repeat(64);
const hiddenSlug = 'adhan-iqamah-course';
const oldSharedPages = new Set([
  'fundamentals-of-arabic',
  'seekers-gateway',
  'youth-islamic-studies',
]);
const formSlugs = PROGRAMME_FORM_DEFINITIONS.map((definition) => definition.slug);
const exampleAnswers = (definition) => {
  const answers = {};
  for (const field of definition.schema.fields) {
    if (!field.required || !isFieldVisible(field, answers)) continue;
    answers[field.id] = {
      text: 'Example learner',
      textarea: 'Please advise me about this programme.',
      phone: '07700 900123',
      email: 'learner@example.org',
      checkbox: true,
      select: field.options?.[0],
      multiselect: field.options?.slice(0, 1),
      number: field.minimum ?? 1,
      date: '2026-12-20',
    }[field.type];
  }
  return answers;
};

async function database() {
  const state = await formsDatabase();
  await state.db.exec(
    await readFile(
      new URL('../supabase/migrations/20261023193349_unified_form_workflow.sql', import.meta.url),
      'utf8',
    ),
  );
  await state.db.exec(SERVICE_FORMS_MIGRATION);
  const generic = (await state.db.query("select * from custom_forms where slug='class-interest'"))
    .rows[0];
  for (const definition of PROGRAMME_FORM_DEFINITIONS) {
    const placement =
      definition.page_slug === 'youth-islamic-studies'
        ? '/youth/classes-skills'
        : oldSharedPages.has(definition.page_slug)
          ? '/education/courses'
          : '/worship';
    await state.db.query(
      'insert into site_pages(slug,title,body,schedule,placement,kind,registration,published,form_id,created_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [
        definition.page_slug,
        definition.title.replace(/ enquiry$/, ''),
        'Existing programme information.',
        'Keep the published schedule.',
        placement,
        definition.page_slug === 'after-maghrib' ? 'event' : 'course',
        definition.page_slug === 'youth-islamic-studies' ? 'interest' : 'none',
        definition.page_slug !== hiddenSlug,
        oldSharedPages.has(definition.page_slug) ? generic.id : null,
        id(1),
      ],
    );
  }
  await state.db.exec(
    "insert into site_pages(slug,title,placement,kind,registration,published) values('unrelated-worship','Unrelated worship information','/worship','page','none',true)",
  );
  return { ...state, generic };
}

test('six named forms have distinct appropriate questions and collect no payments or uploads', () => {
  assert.deepEqual(formSlugs, [
    'fundamentals-of-arabic-enquiry',
    'seekers-gateway-enquiry',
    'youth-islamic-studies-enquiry',
    'open-quran-circle-enquiry',
    'after-maghrib-enquiry',
    'adhan-iqamah-course-enquiry',
  ]);
  for (const definition of PROGRAMME_FORM_DEFINITIONS) {
    validateSchema(definition.schema);
    const answers = exampleAnswers(definition);
    assert.deepEqual(validateAnswers(definition.schema, answers), answers);
    assert.equal(
      definition.schema.fields.some((field) => ['file', 'image'].includes(field.type)),
      false,
    );
    assert.equal(
      definition.schema.fields.some((field) =>
        ['course_interest', 'payment', 'amount'].includes(field.id),
      ),
      false,
    );
  }
  assert.equal(
    new Set(PROGRAMME_FORM_DEFINITIONS.map((form) => JSON.stringify(form.schema))).size,
    6,
  );
});

test('named programme forms separate current enquiries while preserving programme states and earlier responses', async (t) => {
  const { db, as, rpc, generic } = await database();
  t.after(() => db.close());
  const pagesBefore = (await db.query('select * from site_pages order by slug')).rows;
  const oldForms = (await db.query('select * from custom_forms order by slug')).rows;
  const originalAnswers = {
    name: 'Earlier learner',
    phone: '07700 900123',
    contact_type: 'For myself (18 or over)',
    course_interest: 'Fundamentals of Arabic',
    availability: 'Evenings',
  };
  const earlierReceipt = await as(
    null,
    () =>
      rpc('submit_custom_form', ['class-interest', 1, originalAnswers, source, id(600), null, []]),
    'service_role',
  );
  const earlierRow = (
    await db.query('select * from form_submissions where id=$1', [earlierReceipt])
  ).rows[0];
  const earlierTasks = (
    await db.query('select * from work_tasks where form_id=$1', [earlierReceipt])
  ).rows;
  await db.exec(PROGRAMME_FORMS_MIGRATION);

  await t.test(
    'five published programmes have unique named forms; hidden Adhan stays draft and unavailable',
    async () => {
      const dedicated = (
        await db.query('select * from custom_forms where slug=any($1::text[]) order by slug', [
          formSlugs,
        ])
      ).rows;
      assert.equal(dedicated.length, 6);
      assert.equal(new Set(dedicated.map((form) => form.id)).size, 6);
      for (const definition of PROGRAMME_FORM_DEFINITIONS) {
        const form = dedicated.find((candidate) => candidate.slug === definition.slug);
        assert.deepEqual(form.schema, definition.schema);
        const page = (
          await db.query('select * from site_pages where slug=$1', [definition.page_slug])
        ).rows[0];
        assert.equal(page.form_id, form.id);
        assert.equal(
          page.registration,
          definition.page_slug === 'youth-islamic-studies' ? 'interest' : 'enquiry',
        );
        const visible = await as(null, () => rpc('get_public_form', [form.slug]), 'anon');
        if (definition.page_slug === hiddenSlug) {
          assert.equal(form.published_version, null);
          assert.equal(form.enabled, false);
          assert.equal(page.published, false);
          assert.equal(visible, null);
          assert.equal(
            await as(null, () => rpc('get_site_page', [definition.page_slug]), 'anon'),
            null,
          );
          assert.equal(
            (
              await db.query(
                'select count(*)::int as total from custom_form_versions where form_id=$1',
                [form.id],
              )
            ).rows[0].total,
            0,
          );
        } else {
          assert.equal(form.published_version, 1);
          assert.equal(form.enabled, true);
          assert.equal(visible.title, definition.title);
          const publicPage = await as(
            null,
            () => rpc('get_site_page', [definition.page_slug]),
            'anon',
          );
          assert.equal(publicPage.form.slug, definition.slug);
          assert.equal(publicPage.form.open, true);
        }
        assert.deepEqual(
          (
            await db.query(
              'select user_id,role from custom_form_staff where form_id=$1 order by role',
              [form.id],
            )
          ).rows,
          [
            { user_id: id(1), role: 'manager' },
            { user_id: id(1), role: 'responsible' },
          ],
        );
      }
      const publicForms = (
        await as(null, () => db.query('select * from list_public_forms()'), 'anon')
      ).rows;
      assert.equal(
        publicForms.some((form) => form.slug === `${hiddenSlug}-enquiry`),
        false,
      );
    },
  );

  await t.test(
    'earlier shared-form definitions, responses and tasks are not moved or rewritten',
    async () => {
      assert.deepEqual(
        (
          await db.query(
            'select * from custom_forms where not (slug=any($1::text[])) order by slug',
            [formSlugs],
          )
        ).rows,
        oldForms,
      );
      assert.deepEqual(
        (await db.query('select * from form_submissions where id=$1', [earlierReceipt])).rows[0],
        earlierRow,
      );
      assert.deepEqual(
        (await db.query('select * from work_tasks where form_id=$1', [earlierReceipt])).rows,
        earlierTasks,
      );
      assert.equal(earlierRow.custom_form_id, generic.id);
      for (const original of pagesBefore) {
        const actual = (await db.query('select * from site_pages where id=$1', [original.id]))
          .rows[0];
        if (original.slug === 'unrelated-worship') assert.deepEqual(actual, original);
        else
          assert.deepEqual(
            {
              ...actual,
              form_id: original.form_id,
              registration: original.registration,
              updated_at: original.updated_at,
            },
            original,
          );
      }
    },
  );

  await t.test(
    'each public programme saves to its own inbox with tasks and retry-safe receipts',
    async () => {
      for (const [index, definition] of PROGRAMME_FORM_DEFINITIONS.entries()) {
        if (definition.page_slug === hiddenSlug) continue;
        const answers = exampleAnswers(definition);
        const args = [definition.slug, 1, answers, source, id(610 + index), null, []];
        const receipt = await as(null, () => rpc('submit_custom_form', args), 'service_role');
        const row = (
          await db.query(
            'select s.*,f.slug from form_submissions s join custom_forms f on f.id=s.custom_form_id where s.id=$1',
            [receipt],
          )
        ).rows[0];
        assert.equal(row.slug, definition.slug);
        assert.equal(row.schema_snapshot.title, definition.title);
        assert.deepEqual(row.payload, answers);
        assert.equal(
          await as(null, () => rpc('submit_custom_form', args), 'service_role'),
          receipt,
        );
        assert.equal(
          (
            await db.query('select count(*)::int as total from work_tasks where form_id=$1', [
              receipt,
            ])
          ).rows[0].total,
          1,
        );
      }
      const overview = await as(id(1), () => rpc('admin_forms_overview'));
      assert.equal(
        overview.filter(
          (form) =>
            formSlugs.includes(form.slug) && form.new_count === 1 && form.open_actions === 1,
        ).length,
        5,
      );
      await as(
        null,
        () => assert.rejects(() => db.query('select * from form_submissions'), /permission denied/),
        'anon',
      );
      assert.equal(
        (await as(id(5), () => db.query('select * from form_submissions'))).rows.length,
        0,
      );
    },
  );

  await t.test(
    'parent questions and consent are validated without assuming programme age eligibility',
    async () => {
      const definition = PROGRAMME_FORM_DEFINITIONS.find(
        (form) => form.page_slug === 'youth-islamic-studies',
      );
      const parent = {
        ...exampleAnswers(definition),
        contact_type: 'Parent or guardian',
        learner_age_group: '11–15',
        learner_first_name: 'Example child',
      };
      assert.throws(() => validateAnswers(definition.schema, parent), /required/);
      await as(
        null,
        () =>
          assert.rejects(
            () =>
              rpc('submit_custom_form', [definition.slug, 1, parent, source, id(680), null, []]),
            /Required field/,
          ),
        'service_role',
      );
      assert.deepEqual(validateAnswers(definition.schema, { ...parent, guardian_contact: true }), {
        ...parent,
        guardian_contact: true,
      });
      const adult = { ...exampleAnswers(definition), guardian_contact: true };
      assert.throws(() => validateAnswers(definition.schema, adult), /hidden/);
    },
  );

  await t.test(
    'explicit enquiry survives authorized page edits while none still removes its link',
    async () => {
      let page = (await db.query("select * from site_pages where slug='fundamentals-of-arabic'"))
        .rows[0];
      const formId = page.form_id;
      const saved = await as(id(1), () =>
        rpc('save_site_page', [
          { ...page, body: 'Updated programme copy.', expected_updated_at: page.updated_at },
        ]),
      );
      assert.equal(saved.registration, 'enquiry');
      assert.equal(saved.form_id, formId);
      await as(id(5), () =>
        assert.rejects(
          () => rpc('save_site_page', [{ ...saved, expected_updated_at: saved.updated_at }]),
          /Content permission/,
        ),
      );
      await as(id(1), () =>
        assert.rejects(
          () => rpc('save_site_page', [{ ...page, expected_updated_at: page.updated_at }]),
          /changed in another session/,
        ),
      );
      await as(id(1), () =>
        assert.rejects(
          () =>
            rpc('save_site_page', [
              { ...saved, registration: 'unknown-mode', expected_updated_at: saved.updated_at },
            ]),
          /site_pages_registration_check/,
        ),
      );
      page = await as(id(1), () =>
        rpc('save_site_page', [
          { ...saved, registration: 'none', expected_updated_at: saved.updated_at },
        ]),
      );
      assert.equal(page.form_id, null);
      assert.equal(page.registration, 'none');
      assert.equal(
        (await db.query('select enabled from custom_forms where id=$1', [formId])).rows[0].enabled,
        true,
      );
    },
  );

  await t.test(
    'the existing atomic workflow can provision a future named programme enquiry',
    async () => {
      const created = await as(id(1), () =>
        rpc('save_form_workflow', [
          {
            slug: 'future-programme-enquiry',
            title: 'Future programme enquiry',
            description: 'Ask about this programme.',
            schema: PROGRAMME_FORM_DEFINITIONS[0].schema,
            enabled: true,
            task_title: 'Reply to future programme enquiry',
            due_hours: 48,
            manager_ids: [id(1)],
            responsible_ids: [id(1)],
            watcher_ids: [],
          },
          true,
          {
            slug: 'future-programme',
            title: 'Future programme',
            body: '',
            placement: '/education/courses',
            kind: 'course',
            registration: 'enquiry',
            published: true,
          },
        ]),
      );
      assert.equal(created.page.registration, 'enquiry');
      assert.equal(created.page.form_id, created.form.id);
      assert.equal(created.form.slug, 'future-programme-enquiry');
      assert.notEqual(created.form.id, generic.id);
    },
  );

  await t.test(
    'a rerun preserves dedicated-form edits, closure, assignments, hidden pages and deliberate unlinks',
    async () => {
      const form = (
        await db.query("select * from custom_forms where slug='open-quran-circle-enquiry'")
      ).rows[0];
      await db.query(
        "update custom_forms set title='Staff edited circle enquiry',description='Keep staff text',enabled=false where id=$1",
        [form.id],
      );
      await db.query(
        "update custom_form_staff set user_id=$1 where form_id=$2 and role='responsible'",
        [id(3), form.id],
      );
      const snapshot = async () => {
        const result = {};
        for (const table of [
          'site_pages',
          'custom_forms',
          'custom_form_versions',
          'custom_form_staff',
          'form_submissions',
          'work_tasks',
        ])
          result[table] = (
            await db.query(`select to_jsonb(t) as row from ${table} t order by to_jsonb(t)::text`)
          ).rows;
        return result;
      };
      const before = await snapshot();
      await db.exec(PROGRAMME_FORMS_MIGRATION);
      assert.deepEqual(await snapshot(), before);
    },
  );
});

test('existing dedicated or same-slug forms are never adopted, reopened or replaced', async (t) => {
  const { db, as, rpc, generic } = await database();
  t.after(() => db.close());
  const definition = PROGRAMME_FORM_DEFINITIONS[0];
  const existing = await as(id(1), () =>
    rpc('save_form_workflow', [
      {
        slug: definition.slug,
        title: 'Closed form from staff',
        description: 'Do not replace this form.',
        schema: definition.schema,
        enabled: false,
        task_title: 'Original task',
        due_hours: 12,
        manager_ids: [id(1)],
        responsible_ids: [id(3)],
        watcher_ids: [],
      },
      true,
      null,
    ]),
  );
  const namedBefore = (await db.query('select * from custom_forms where id=$1', [existing.form.id]))
    .rows[0];
  const arabicPageBefore = (
    await db.query("select * from site_pages where slug='fundamentals-of-arabic'")
  ).rows[0];
  const contactId = (await db.query("select id from custom_forms where slug='contact-us'")).rows[0]
    .id;
  await db.query("update site_pages set form_id=$1 where slug='seekers-gateway'", [contactId]);
  const seekersBefore = (await db.query("select * from site_pages where slug='seekers-gateway'"))
    .rows[0];
  await db.query('update custom_forms set enabled=false where id=$1', [generic.id]);
  await db.exec(PROGRAMME_FORMS_MIGRATION);
  assert.deepEqual(
    (await db.query('select * from custom_forms where id=$1', [existing.form.id])).rows[0],
    namedBefore,
  );
  assert.deepEqual(
    (await db.query("select * from site_pages where slug='fundamentals-of-arabic'")).rows[0],
    arabicPageBefore,
  );
  assert.equal(await as(null, () => rpc('get_public_form', [definition.slug]), 'anon'), null);
  assert.deepEqual(
    (await db.query("select * from site_pages where slug='seekers-gateway'")).rows[0],
    seekersBefore,
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int as total from custom_forms where slug='seekers-gateway-enquiry'",
      )
    ).rows[0].total,
    0,
  );
  const youth = (
    await db.query("select * from custom_forms where slug='youth-islamic-studies-enquiry'")
  ).rows[0];
  assert.equal(youth.enabled, false);
  assert.equal(await as(null, () => rpc('get_public_form', [youth.slug]), 'anon'), null);
  assert.equal(
    (await db.query('select enabled from custom_forms where id=$1', [generic.id])).rows[0].enabled,
    false,
  );
});

test('missing programmes are not invented and a missing active owner fails atomically', async (t) => {
  const { db } = await database();
  t.after(() => db.close());
  await db.exec("delete from site_pages where slug='after-maghrib'");
  await db.exec('update profiles set is_active=false where is_owner');
  await assert.rejects(() => db.exec(PROGRAMME_FORMS_MIGRATION), /An active owner is required/);
  await db.exec('rollback');
  assert.equal(
    (
      await db.query('select count(*)::int as total from custom_forms where slug=any($1::text[])', [
        formSlugs,
      ])
    ).rows[0].total,
    0,
  );
  await db.exec('update profiles set is_active=true where is_owner');
  await db.exec(PROGRAMME_FORMS_MIGRATION);
  assert.equal(
    (
      await db.query(
        "select count(*)::int as total from custom_forms where slug='after-maghrib-enquiry'",
      )
    ).rows[0].total,
    0,
  );
});
