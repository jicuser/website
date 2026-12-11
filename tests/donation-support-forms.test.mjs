import test from 'node:test';
import assert from 'node:assert/strict';
import { id } from './helpers/formsDatabase.mjs';
import { donationAnswers, donationFormsDatabase } from './helpers/donationFormsDatabase.mjs';
import {
  DONATION_FORM_DEFINITIONS,
  DONATION_FORMS_MIGRATION,
} from './helpers/donationFormDefinitions.mjs';
import { validateAnswers, validateSchema } from '../supabase/functions/custom-forms/validation.mjs';

const slugs = [
  'donation-enquiry',
  'prayer-space-support',
  'wudu-area-support',
  'community-hall-support',
  'madrassah-floor-support',
];
const source = 'd'.repeat(64);

test('donation topics have separate valid schemas and capture intent without payment credentials', () => {
  assert.deepEqual(
    DONATION_FORM_DEFINITIONS.map((form) => form.slug),
    slugs,
  );
  for (const definition of DONATION_FORM_DEFINITIONS) {
    validateSchema(definition.schema);
    const fields = definition.schema.fields;
    assert.equal(fields.find((field) => field.id === 'name').required, true);
    assert.equal(fields.find((field) => field.id === 'phone').required, true);
    assert.equal(fields.find((field) => field.id === 'email').required, false);
    assert.equal(fields.find((field) => field.id === 'amount').type, 'text');
    assert.deepEqual(fields.find((field) => field.id === 'intention').options, [
      'I would like to give',
      'I have made a bank transfer',
      'I have a question',
    ]);
    assert.equal(
      fields.some((field) => ['image', 'file'].includes(field.type)),
      false,
    );
    assert.equal(
      fields.some((field) => /bank_account|sort_code|card_number|cvv/.test(field.id)),
      false,
    );
    assert.deepEqual(
      validateAnswers(definition.schema, donationAnswers(definition)),
      donationAnswers(definition),
    );
  }
});

test('donation seed routes private enquiries to staff and never records self-reports as payments', async (t) => {
  const { db, as, rpc } = await donationFormsDatabase();
  t.after(() => db.close());
  const existingForms = (await db.query('select * from custom_forms order by slug')).rows;
  await db.exec(DONATION_FORMS_MIGRATION);

  await t.test(
    'all five forms are public and receive only owner follow-up assignments',
    async () => {
      for (const definition of DONATION_FORM_DEFINITIONS) {
        const form = await as(null, () => rpc('get_public_form', [definition.slug]), 'anon');
        assert.equal(form.title, definition.title);
        assert.deepEqual(form.schema, definition.schema);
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
      assert.deepEqual(
        (
          await db.query(
            'select * from custom_forms where not (slug=any($1::text[])) order by slug',
            [slugs],
          )
        ).rows,
        existingForms,
      );
    },
  );

  await t.test(
    'each reported transfer makes one enquiry and task, while finance stays unchanged',
    async () => {
      const before = await as(id(8), () => rpc('community_finance_overview'));
      for (const [index, definition] of DONATION_FORM_DEFINITIONS.entries()) {
        const answers = donationAnswers(definition, {
          intention: 'I have made a bank transfer',
          amount: '25.50',
          transferred_on: '2026-12-11',
          transfer_reference: 'SELF-REPORTED-REFERENCE',
        });
        assert.deepEqual(validateAnswers(definition.schema, answers), answers);
        const args = [definition.slug, 1, answers, source, id(850 + index), null, []];
        const receipt = await as(null, () => rpc('submit_custom_form', args), 'service_role');
        assert.equal(
          await as(null, () => rpc('submit_custom_form', args), 'service_role'),
          receipt,
        );
        const saved = (await db.query('select * from form_submissions where id=$1', [receipt]))
          .rows[0];
        assert.deepEqual(saved.payload, answers);
        assert.equal(saved.status, 'new');
        assert.equal(saved.schema_snapshot.title, definition.title);
        assert.deepEqual(
          (await db.query('select assigned_to,title from work_tasks where form_id=$1', [receipt]))
            .rows,
          [{ assigned_to: id(1), title: definition.task_title }],
        );
      }
      const after = await as(id(8), () => rpc('community_finance_overview'));
      for (const key of ['invoices', 'payments', 'donations', 'received', 'campaigns'])
        assert.deepEqual(after[key], before[key]);
    },
  );

  await t.test(
    'required contact and conditional transfer answers are checked by both validators',
    async () => {
      const form = DONATION_FORM_DEFINITIONS[0];
      const valid = donationAnswers(form);
      for (const answers of [
        { ...valid, phone: '' },
        { ...valid, intention: 'Confirmed payment' },
        { ...valid, transfer_reference: 'hidden' },
      ]) {
        assert.throws(() => validateAnswers(form.schema, answers), /required|Check|hidden/);
        await as(
          null,
          () =>
            assert.rejects(
              () => rpc('submit_custom_form', [form.slug, 1, answers, source, id(890), null, []]),
              /Required field|Invalid selection|hidden field/i,
            ),
          'service_role',
        );
      }
    },
  );

  await t.test(
    'anonymous and unrelated users cannot read donor answers or bypass Edge submission',
    async () => {
      await as(
        null,
        () => assert.rejects(() => db.query('select * from form_submissions'), /permission denied/),
        'anon',
      );
      for (const user of [id(5), id(7), id(8)]) {
        assert.deepEqual(
          (await as(user, () => db.query('select * from form_submissions'))).rows,
          [],
        );
        assert.deepEqual(await as(user, () => rpc('admin_forms_overview')), []);
      }
      const form = DONATION_FORM_DEFINITIONS[0];
      await as(
        null,
        () =>
          assert.rejects(
            () =>
              rpc('submit_custom_form', [
                form.slug,
                1,
                donationAnswers(form),
                source,
                id(891),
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
    'rerunning preserves edited and closed forms, assignments, versions and answers',
    async () => {
      const form = (await db.query("select * from custom_forms where slug='prayer-space-support'"))
        .rows[0];
      await db.query(
        "update custom_forms set title='Staff-edited appeal',enabled=false where id=$1",
        [form.id],
      );
      await db.query(
        "update custom_form_staff set user_id=$1 where form_id=$2 and role='responsible'",
        [id(3), form.id],
      );
      const snapshot = async () => {
        const rows = {};
        for (const table of [
          'custom_forms',
          'custom_form_versions',
          'custom_form_staff',
          'form_submissions',
          'work_tasks',
          'community_payments',
        ])
          rows[table] = (
            await db.query(`select to_jsonb(t) as row from ${table} t order by to_jsonb(t)::text`)
          ).rows;
        return rows;
      };
      const before = await snapshot();
      await db.exec(DONATION_FORMS_MIGRATION);
      assert.deepEqual(await snapshot(), before);
      assert.equal(await as(null, () => rpc('get_public_form', [form.slug]), 'anon'), null);
    },
  );
});

test('donation seed without an active responsible owner rolls back completely', async (t) => {
  const { db } = await donationFormsDatabase();
  t.after(() => db.close());
  await db.exec('update profiles set is_active=false where is_owner');
  await assert.rejects(() => db.exec(DONATION_FORMS_MIGRATION), /An active owner is required/);
  await db.exec('rollback');
  assert.equal(
    (await db.query('select count(*)::int n from custom_forms where slug=any($1::text[])', [slugs]))
      .rows[0].n,
    0,
  );
});
