import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { formsDatabase, id } from './helpers/formsDatabase.mjs';
import {
  SERVICE_FORM_DEFINITIONS,
  SERVICE_FORMS_MIGRATION,
} from './helpers/serviceFormDefinitions.mjs';
import {
  isFieldVisible,
  validateAnswers,
  validateSchema,
} from '../supabase/functions/custom-forms/validation.mjs';

const expectedSlugs = [
  'volunteer-enquiry',
  'fajr-club-registration',
  'fajr-breakfast-support',
  'youth-enquiry',
  'class-interest',
  'imam-enquiry',
  'skills-careers-enquiry',
  'certificate-request',
];
const migration = (name) =>
  readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');
const source = 'b'.repeat(64);

function exampleAnswers(definition) {
  const answers = {};
  for (const field of definition.schema.fields) {
    if (!field.required || !isFieldVisible(field, answers)) continue;
    answers[field.id] = {
      phone: '07700 900123',
      email: 'example@example.org',
      checkbox: true,
      number: field.minimum ?? 1,
      date: '2026-12-20',
      select: field.options?.[0],
      multiselect: field.options?.slice(0, 1),
      text: 'Example enquiry',
      textarea: 'Please contact me about this enquiry.',
    }[field.type];
  }
  return answers;
}

async function database() {
  const state = await formsDatabase();
  await state.db.exec(await migration('20261023193349_unified_form_workflow.sql'));
  await state.db.exec(await migration('20261015003000_service_enquiries.sql'));
  return state;
}

test('eight service forms use validated minimal questions and no document collection', () => {
  assert.deepEqual(
    SERVICE_FORM_DEFINITIONS.map((form) => form.slug),
    expectedSlugs,
  );
  for (const form of SERVICE_FORM_DEFINITIONS) {
    validateSchema(form.schema);
    const answers = exampleAnswers(form);
    assert.deepEqual(validateAnswers(form.schema, answers), answers);
    assert.equal(form.schema.fields.find((field) => field.id === 'phone')?.required, true);
    assert.equal(form.schema.fields.find((field) => field.id === 'email')?.required, false);
    assert.equal(
      form.schema.fields.some((field) => ['file', 'image'].includes(field.type)),
      false,
    );
  }
  const certificate = SERVICE_FORM_DEFINITIONS.find((form) => form.slug === 'certificate-request');
  assert.deepEqual(
    certificate.schema.fields.find((field) => field.id === 'certificate_kind').options,
    ['Nikah', 'Shahadah', 'Course completion', 'Ijazah', 'Other / not sure'],
  );
});

test('service seeds publish usable enquiries with private responses and owner follow-ups', async (t) => {
  const { db, as, rpc } = await database();
  t.after(() => db.close());
  const existingForms = (await db.query('select * from custom_forms order by slug')).rows;
  const existingAssignments = (
    await db.query('select * from custom_form_staff order by form_id,user_id,role')
  ).rows;
  const contactId = existingForms.find((form) => form.slug === 'contact-us').id;
  const pageSpecs = [
    ['published-course', '/education/courses', true, 'none', null],
    ['published-youth-interest', '/youth/classes-skills', true, 'interest', null],
    ['published-youth-information', '/youth/classes-skills', true, 'none', null],
    ['draft-course', '/education/courses', false, 'interest', null],
    ['worship-information', '/worship', true, 'interest', null],
    ['existing-course-link', '/education/courses', true, 'registration', contactId],
    ['other-section', '/services', true, 'interest', null],
  ];
  for (const [slug, placement, published, registration, formId] of pageSpecs)
    await db.query(
      'insert into site_pages(slug,title,body,placement,published,registration,form_id,created_by) values($1,$2,$3,$4,$5,$6,$7,$8)',
      [
        slug,
        `Existing ${slug}`,
        'Preserve the published programme text.',
        placement,
        published,
        registration,
        formId,
        id(1),
      ],
    );
  const originalPages = (await db.query('select * from site_pages order by slug')).rows;
  await db.exec(SERVICE_FORMS_MIGRATION);

  await t.test(
    'all definitions are readable anonymously and route to the existing owner',
    async () => {
      for (const definition of SERVICE_FORM_DEFINITIONS) {
        const publicForm = await as(null, () => rpc('get_public_form', [definition.slug]), 'anon');
        assert.equal(publicForm.title, definition.title);
        assert.equal(publicForm.version, 1);
        assert.deepEqual(publicForm.schema, definition.schema);
        const staff = (
          await db.query(
            'select user_id,role from custom_form_staff where form_id=$1 order by role',
            [publicForm.id],
          )
        ).rows;
        assert.deepEqual(staff, [
          { user_id: id(1), role: 'manager' },
          { user_id: id(1), role: 'responsible' },
        ]);
      }
      assert.deepEqual(
        (
          await db.query(
            'select * from custom_forms where not (slug = any($1::text[])) order by slug',
            [expectedSlugs],
          )
        ).rows,
        existingForms,
      );
      assert.deepEqual(
        (
          await db.query(
            'select s.* from custom_form_staff s join custom_forms f on f.id=s.form_id where not (f.slug = any($1::text[])) order by s.form_id,s.user_id,s.role',
            [expectedSlugs],
          )
        ).rows,
        existingAssignments,
      );
    },
  );

  await t.test(
    'real submission RPC saves each enquiry, gives a receipt and creates one assigned task',
    async () => {
      for (const [index, definition] of SERVICE_FORM_DEFINITIONS.entries()) {
        const answers = exampleAnswers(definition);
        const receipt = await as(
          null,
          () =>
            rpc('submit_custom_form', [
              definition.slug,
              1,
              answers,
              source,
              id(900 + index),
              null,
              [],
            ]),
          'service_role',
        );
        assert.match(receipt, /^[0-9a-f-]{36}$/);
        const saved = (await db.query('select * from form_submissions where id=$1', [receipt]))
          .rows[0];
        assert.deepEqual(saved.payload, answers);
        assert.equal(saved.schema_snapshot.title, definition.title);
        assert.equal(saved.status, 'new');
        assert.deepEqual(
          (await db.query('select assigned_to,title from work_tasks where form_id=$1', [receipt]))
            .rows,
          [{ assigned_to: id(1), title: definition.task_title }],
        );
        assert.equal(
          await as(
            null,
            () =>
              rpc('submit_custom_form', [
                definition.slug,
                1,
                answers,
                source,
                id(900 + index),
                null,
                [],
              ]),
            'service_role',
          ),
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
      assert.equal(
        (await db.query('select count(*)::int as total from form_submissions')).rows[0].total,
        8,
      );
      const overview = await as(id(1), () => rpc('admin_forms_overview'));
      assert.equal(
        overview.filter(
          (form) =>
            expectedSlugs.includes(form.slug) && form.new_count === 1 && form.open_actions === 1,
        ).length,
        8,
      );
    },
  );

  await t.test(
    'answers remain private and anonymous callers cannot bypass the Edge submission endpoint',
    async () => {
      await as(
        null,
        () => assert.rejects(() => db.query('select * from form_submissions'), /permission denied/),
        'anon',
      );
      assert.equal(
        (await as(id(5), () => db.query('select * from form_submissions'))).rows.length,
        0,
      );
      assert.deepEqual(await as(id(5), () => rpc('admin_forms_overview')), []);
      const form = SERVICE_FORM_DEFINITIONS[0];
      await as(
        null,
        () =>
          assert.rejects(
            () =>
              rpc('submit_custom_form', [
                form.slug,
                1,
                exampleAnswers(form),
                source,
                id(990),
                null,
                [],
              ]),
            /permission denied/,
          ),
        'anon',
      );
    },
  );

  await t.test(
    'guardian responsibility and child count are enforced by browser and database validators',
    async () => {
      const form = SERVICE_FORM_DEFINITIONS.find((item) => item.slug === 'fajr-club-registration');
      const answers = exampleAnswers(form);
      for (const invalid of [
        { ...answers, adult_stays: false },
        { ...answers, adult_stays: undefined },
        ...[0, 11, 1.5].map((children) => ({ ...answers, children })),
      ]) {
        assert.throws(() => validateAnswers(form.schema, invalid), /required|Check/);
        await as(
          null,
          () =>
            assert.rejects(
              () => rpc('submit_custom_form', [form.slug, 1, invalid, source, id(991), null, []]),
              /Required field|Invalid number/,
            ),
          'service_role',
        );
      }
      const volunteer = SERVICE_FORM_DEFINITIONS[0];
      const parent = { ...exampleAnswers(volunteer), contact_type: 'As a parent or guardian' };
      assert.throws(() => validateAnswers(volunteer.schema, parent), /age group.*required/);
      await as(
        null,
        () =>
          assert.rejects(
            () => rpc('submit_custom_form', [volunteer.slug, 1, parent, source, id(992), null, []]),
            /Required field/,
          ),
        'service_role',
      );
      assert.deepEqual(validateAnswers(volunteer.schema, { ...parent, age_band: '11–15' }), {
        ...parent,
        age_band: '11–15',
      });
    },
  );

  await t.test(
    'breakfast money questions remain conditional and do not allow a hidden donation amount',
    async () => {
      const form = SERVICE_FORM_DEFINITIONS.find((item) => item.slug === 'fajr-breakfast-support');
      const hidden = { ...exampleAnswers(form), offer_kind: 'Food', donation_amount: 5 };
      assert.throws(() => validateAnswers(form.schema, hidden), /hidden/);
      await as(
        null,
        () =>
          assert.rejects(
            () => rpc('submit_custom_form', [form.slug, 1, hidden, source, id(993), null, []]),
            /hidden field/i,
          ),
        'service_role',
      );
      const invalid = { ...exampleAnswers(form), donation_amount: -5 };
      assert.throws(() => validateAnswers(form.schema, invalid), /Check/);
      await as(
        null,
        () =>
          assert.rejects(
            () => rpc('submit_custom_form', [form.slug, 1, invalid, source, id(994), null, []]),
            /Invalid number/,
          ),
        'service_role',
      );
    },
  );

  await t.test(
    'only eligible published programmes gain a form; registration wording and content are preserved',
    async () => {
      const pages = (await db.query('select * from site_pages order by slug')).rows;
      const classId = (await db.query("select id from custom_forms where slug='class-interest'"))
        .rows[0].id;
      for (const original of originalPages) {
        const page = pages.find((item) => item.id === original.id);
        if (['published-course', 'published-youth-interest'].includes(page.slug)) {
          assert.equal(page.form_id, classId);
          assert.deepEqual(
            { ...page, form_id: original.form_id, updated_at: original.updated_at },
            original,
          );
        } else assert.deepEqual(page, original);
      }
    },
  );

  await t.test(
    'a second seed preserves admin edits, closure, assignments, versions, responses and existing links',
    async () => {
      const volunteerId = (
        await db.query("select id from custom_forms where slug='volunteer-enquiry'")
      ).rows[0].id;
      await db.query(
        "update custom_forms set title='Staff edited volunteer form',description='Keep this draft',enabled=false where id=$1",
        [volunteerId],
      );
      await db.query(
        "update custom_form_staff set user_id=$1 where form_id=$2 and role='responsible'",
        [id(3), volunteerId],
      );
      await db.exec("update custom_forms set enabled=false where slug='class-interest'");
      await db.query(
        "insert into site_pages(slug,title,placement,published,registration) values('new-closed-course','Do not link a closed form','/education/courses',true,'none')",
      );
      const snapshot = async () => {
        const out = {};
        for (const table of [
          'custom_forms',
          'custom_form_versions',
          'custom_form_staff',
          'form_submissions',
          'work_tasks',
          'site_pages',
        ])
          out[table] = (
            await db.query(`select to_jsonb(t) as row from ${table} t order by to_jsonb(t)::text`)
          ).rows;
        return out;
      };
      const before = await snapshot();
      await db.exec(SERVICE_FORMS_MIGRATION);
      assert.deepEqual(await snapshot(), before);
      assert.equal(
        await as(null, () => rpc('get_public_form', ['volunteer-enquiry']), 'anon'),
        null,
      );
    },
  );
});

test('seeding fails without an active owner and does not leave partial forms', async (t) => {
  const { db } = await database();
  t.after(() => db.close());
  await db.exec('update profiles set is_active=false where is_owner');
  await assert.rejects(() => db.exec(SERVICE_FORMS_MIGRATION), /An active owner is required/);
  await db.exec('rollback');
  assert.equal(
    (
      await db.query(
        'select count(*)::int as total from custom_forms where slug = any($1::text[])',
        [expectedSlugs],
      )
    ).rows[0].total,
    0,
  );
});
