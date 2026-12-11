import test from 'node:test';
import assert from 'node:assert/strict';
import { id } from './helpers/formsDatabase.mjs';
import { donationFormsDatabase } from './helpers/donationFormsDatabase.mjs';
import {
  CAMPAIGN_FORM_SCHEMA,
  CAMPAIGN_FORMS_MIGRATION,
} from './helpers/campaignFormDefinitions.mjs';
import { DONATION_FORMS_MIGRATION } from './helpers/donationFormDefinitions.mjs';
import { validateAnswers, validateSchema } from '../supabase/functions/custom-forms/validation.mjs';

const source = 'c'.repeat(64);
const answers = {
  name: 'Example donor',
  phone: '07700 900123',
  intention: 'I have made a bank transfer',
  amount: '30.00',
  transferred_on: '2026-12-11',
  transfer_reference: 'A REPORTED TRANSFER',
};
const body = {
  title: 'A fixture community appeal',
  organiser: 'Fixture organiser',
  story: 'An isolated fixture campaign that checks public enquiries and private donor responses.',
  category: 'masjid',
  target_pence: 50000,
};
const formSlug = (campaign) => `campaign-${campaign.replaceAll('-', '')}-support`;

test('campaign template validates as an enquiry without treating amount as a payment', () => {
  validateSchema(CAMPAIGN_FORM_SCHEMA);
  assert.deepEqual(validateAnswers(CAMPAIGN_FORM_SCHEMA, answers), answers);
  assert.equal(CAMPAIGN_FORM_SCHEMA.fields.find((field) => field.id === 'amount').type, 'text');
  assert.equal(
    CAMPAIGN_FORM_SCHEMA.fields.some((field) => ['file', 'image'].includes(field.type)),
    false,
  );
});

test('approved campaigns get separate private forms and close at the backend with their campaign', async (t) => {
  const { db, as, rpc } = await donationFormsDatabase();
  t.after(() => db.close());
  const create = (title = body.title) =>
    as(id(5), () => rpc('save_community_campaign', [null, { ...body, title }, null]));
  const row = async (campaign) =>
    (await db.query('select * from community_campaigns where id=$1', [campaign])).rows[0];
  const review = async (campaign, status, note = '') => {
    const version = (await row(campaign)).version;
    return as(id(7), () => rpc('review_community_campaign', [campaign, status, note, version]));
  };
  const publicCampaign = async (campaign) =>
    (await as(null, () => rpc('public_community_campaigns', [null]), 'anon')).find(
      (item) => item.id === campaign,
    );
  const publicForm = (slug) => as(null, () => rpc('get_public_form', [slug]), 'anon');
  const submit = (slug, attempt, values = answers) =>
    as(
      null,
      () => rpc('submit_custom_form', [slug, 1, values, source, attempt, null, []]),
      'service_role',
    );

  const existing = await create('An existing approved appeal');
  await review(existing, 'published');
  await as(id(8), () =>
    rpc('record_community_payment', [
      null,
      existing,
      2500,
      '2026-12-10',
      'bank',
      'CONFIRMED-FIXTURE',
      id(870),
    ]),
  );
  const pending = await create('A pending appeal needing review');
  const alreadyClosed = await create('A closed appeal that must stay closed');
  await review(alreadyClosed, 'closed');
  const existingBefore = await row(existing);
  const paymentsBefore = (await db.query('select * from community_payments order by id')).rows;
  await db.exec(DONATION_FORMS_MIGRATION);
  await db.exec(CAMPAIGN_FORMS_MIGRATION);

  await t.test(
    'migration backfills only published campaigns without changing financial records or versions',
    async () => {
      const after = await row(existing);
      assert.ok(after.enquiry_form_id);
      assert.deepEqual(
        { ...after, enquiry_form_id: undefined },
        { ...existingBefore, enquiry_form_id: undefined },
      );
      assert.equal((await row(pending)).enquiry_form_id, null);
      assert.equal((await row(alreadyClosed)).enquiry_form_id, null);
      assert.deepEqual(
        (await db.query('select * from community_payments order by id')).rows,
        paymentsBefore,
      );
      assert.equal((await publicCampaign(existing)).raised_pence, 2500);
      assert.equal((await publicCampaign(existing)).enquiry_form_open, true);
    },
  );

  await t.test(
    'existing review permissions and optimistic version checks apply before form creation',
    async () => {
      await as(id(5), () =>
        assert.rejects(
          () => rpc('review_community_campaign', [pending, 'published', '', 1]),
          /Fundraising permission/,
        ),
      );
      await as(id(7), () =>
        assert.rejects(
          () => rpc('review_community_campaign', [pending, 'published', '', 99]),
          /changed/,
        ),
      );
      assert.equal((await row(pending)).enquiry_form_id, null);
      await review(pending, 'published');
      const form = await publicForm(formSlug(pending));
      assert.ok(form);
      assert.deepEqual(form.schema, CAMPAIGN_FORM_SCHEMA);
      assert.equal((await row(pending)).enquiry_form_id, form.id);
      assert.notEqual(form.id, (await row(existing)).enquiry_form_id);
      assert.equal(form.title, 'A pending appeal needing review — support enquiry');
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
      const projection = await publicCampaign(pending);
      assert.equal(projection.enquiry_form_slug, form.slug);
      assert.equal(projection.enquiry_form_open, true);
      for (const key of ['owner_id', 'review_note', 'reviewed_by', 'enquiry_form_id'])
        assert.equal(key in projection, false);
      assert.deepEqual(
        (await db.query('select permissions from profiles where id=$1', [id(7)])).rows[0]
          .permissions,
        ['fundraising'],
      );
      await as(id(7), () =>
        assert.rejects(
          () => rpc('review_community_campaign', [pending, 'published', '', 1]),
          /changed/,
        ),
      );
      assert.equal(
        (
          await db.query('select count(*)::int n from custom_forms where slug=$1', [
            formSlug(pending),
          ])
        ).rows[0].n,
        1,
      );
    },
  );

  let receipt;
  await t.test(
    'self-reported transfer creates one private follow-up and leaves campaign totals unchanged',
    async () => {
      receipt = await submit(formSlug(pending), id(880));
      assert.equal(await submit(formSlug(pending), id(880)), receipt);
      const response = (await db.query('select * from form_submissions where id=$1', [receipt]))
        .rows[0];
      assert.deepEqual(response.payload, answers);
      assert.equal(response.status, 'new');
      assert.equal(response.custom_form_id, (await row(pending)).enquiry_form_id);
      assert.deepEqual(
        (await db.query('select assigned_to,title from work_tasks where form_id=$1', [receipt]))
          .rows,
        [{ assigned_to: id(1), title: 'Follow up: A pending appeal needing review' }],
      );
      assert.equal((await publicCampaign(pending)).raised_pence, 0);
      assert.deepEqual(
        (await db.query('select * from community_payments order by id')).rows,
        paymentsBefore,
      );
    },
  );

  await t.test(
    'campaign ownership and fundraising access do not reveal donor answers or grant write bypasses',
    async () => {
      for (const user of [id(5), id(7), id(8)]) {
        assert.deepEqual(
          (await as(user, () => db.query('select * from form_submissions where id=$1', [receipt])))
            .rows,
          [],
        );
        assert.deepEqual(
          (await as(user, () => db.query('select * from work_tasks where form_id=$1', [receipt])))
            .rows,
          [],
        );
        assert.deepEqual(await as(user, () => rpc('admin_forms_overview')), []);
        await as(user, () =>
          assert.rejects(
            () =>
              db.query('update community_campaigns set enquiry_form_id=null where id=$1', [
                pending,
              ]),
            /permission denied/,
          ),
        );
        await as(user, () =>
          assert.rejects(
            () => db.query('delete from community_campaigns where id=$1', [pending]),
            /permission denied/,
          ),
        );
      }
      assert.equal(
        (await as(id(1), () => db.query('select * from form_submissions where id=$1', [receipt])))
          .rows.length,
        1,
      );
      await as(
        null,
        () =>
          assert.rejects(() => db.query('select * from community_campaigns'), /permission denied/),
        'anon',
      );
      await as(
        null,
        () =>
          assert.rejects(
            () =>
              rpc('submit_custom_form', [formSlug(pending), 1, answers, source, id(881), null, []]),
            /permission denied/,
          ),
        'anon',
      );
      for (const role of ['authenticated', 'service_role']) {
        await as(
          id(7),
          () =>
            assert.rejects(
              () =>
                rpc('private.submit_custom_form_before_campaigns', [
                  formSlug(pending),
                  1,
                  answers,
                  source,
                  id(881),
                  null,
                  [],
                ]),
              /permission denied/,
            ),
          role,
        );
        await as(
          id(7),
          () =>
            assert.rejects(
              () => rpc('private.ensure_campaign_enquiry', [pending]),
              /permission denied/,
            ),
          role,
        );
      }
    },
  );

  await t.test(
    'closing blocks direct reads, listings and service submissions; reopening uses the same form',
    async () => {
      const before = await row(pending);
      await db.query(
        `insert into site_pages(slug,title,placement,registration,published,form_id)
          values('campaign-linked-page','Campaign-linked information','/services','interest',true,$1)`,
        [before.enquiry_form_id],
      );
      const linkedPage = () =>
        as(null, () => rpc('get_site_page', ['campaign-linked-page']), 'anon');
      assert.equal((await linkedPage()).form.open, true);
      await review(pending, 'closed');
      assert.equal(await publicForm(formSlug(pending)), null);
      assert.equal((await linkedPage()).form.open, false);
      assert.equal((await linkedPage()).form.slug, formSlug(pending));
      assert.equal(
        (await as(null, () => db.query('select * from list_public_forms()'), 'anon')).rows.some(
          (form) => form.slug === formSlug(pending),
        ),
        false,
      );
      const projection = await publicCampaign(pending);
      assert.equal(projection.enquiry_form_slug, formSlug(pending));
      assert.equal(projection.enquiry_form_open, false);
      await assert.rejects(() => submit(formSlug(pending), id(882)), /not accepting enquiries/);
      assert.equal((await db.query('select count(*)::int n from form_submissions')).rows[0].n, 1);
      await review(pending, 'published');
      assert.equal((await row(pending)).enquiry_form_id, before.enquiry_form_id);
      assert.ok(await publicForm(formSlug(pending)));
      assert.equal((await linkedPage()).form.open, true);
      assert.equal(
        (
          await db.query('select count(*)::int n from custom_form_versions where form_id=$1', [
            before.enquiry_form_id,
          ])
        ).rows[0].n,
        1,
      );
      await review(pending, 'rejected', 'The staff need to review the campaign wording.');
      assert.equal(await publicForm(formSlug(pending)), null);
      await assert.rejects(() => submit(formSlug(pending), id(883)), /not accepting enquiries/);
      assert.equal(await publicCampaign(pending), undefined);
      await review(pending, 'published');
    },
  );

  await t.test(
    'staff-edited form closure, questions and routing survive campaign reapproval',
    async () => {
      const original = (
        await db.query('select * from custom_forms where id=$1', [
          (await row(pending)).enquiry_form_id,
        ])
      ).rows[0];
      await as(id(1), () =>
        rpc('save_custom_form', [
          {
            ...original,
            title: 'Staff edited campaign enquiry',
            enabled: false,
            manager_ids: [id(1)],
            responsible_ids: [id(3)],
            watcher_ids: [],
            expected_updated_at: original.updated_at,
          },
        ]),
      );
      const edited = (await db.query('select * from custom_forms where id=$1', [original.id]))
        .rows[0];
      await review(pending, 'closed');
      await review(pending, 'published');
      assert.deepEqual(
        (await db.query('select * from custom_forms where id=$1', [original.id])).rows[0],
        edited,
      );
      assert.equal(await publicForm(formSlug(pending)), null);
      assert.equal((await publicCampaign(pending)).enquiry_form_open, false);
      await assert.rejects(() => submit(formSlug(pending), id(884)), /Form unavailable/);
      assert.deepEqual(
        (
          await db.query(
            "select user_id from custom_form_staff where form_id=$1 and role='responsible'",
            [original.id],
          )
        ).rows,
        [{ user_id: id(3) }],
      );
    },
  );

  await t.test(
    'ordinary donation forms and confirmed finance entries retain their existing behaviour',
    async () => {
      const ordinary = await publicForm('donation-enquiry');
      const regularAnswers = {
        name: 'Another donor',
        phone: '07700 900123',
        intention: 'I have a question',
        purpose: 'General support',
      };
      assert.ok(await submit(ordinary.slug, id(885), regularAnswers));
      await as(id(8), () =>
        rpc('record_community_payment', [
          null,
          pending,
          4000,
          '2026-12-11',
          'bank',
          'CONFIRMED-SECOND-FIXTURE',
          id(886),
        ]),
      );
      assert.equal((await publicCampaign(pending)).raised_pence, 4000);
      assert.equal((await publicCampaign(existing)).raised_pence, 2500);
    },
  );

  await t.test('publication without an active recipient fails atomically', async () => {
    // Use a second organiser to stay inside the existing per-day submission limit.
    const campaign = await as(id(4), () =>
      rpc('save_community_campaign', [null, { ...body, title: 'No recipient fixture' }, null]),
    );
    await db.query('update profiles set is_active=false where id=$1', [id(1)]);
    await assert.rejects(() => review(campaign, 'published'), /An active owner is required/);
    const unchanged = await row(campaign);
    assert.equal(unchanged.status, 'pending');
    assert.equal(unchanged.version, 1);
    assert.equal(unchanged.enquiry_form_id, null);
    assert.equal(
      (
        await db.query('select count(*)::int n from custom_forms where slug=$1', [
          formSlug(campaign),
        ])
      ).rows[0].n,
      0,
    );
    assert.equal((await publicCampaign(existing)).enquiry_form_open, false);
    assert.equal(await publicForm(formSlug(existing)), null);
    await assert.rejects(() => submit(formSlug(existing), id(887)), /no responsible person/);
    await db.query('update profiles set is_active=true where id=$1', [id(1)]);
  });

  await t.test(
    'a colliding unrelated closed form is preserved and never adopted by a campaign',
    async () => {
      const campaign = await as(id(4), () =>
        rpc('save_community_campaign', [
          null,
          { ...body, title: 'Address collision fixture' },
          null,
        ]),
      );
      await db.query(
        `insert into custom_forms(slug,title,schema,enabled,created_by)
      values($1,'An unrelated closed form',$2,false,$3)`,
        [formSlug(campaign), CAMPAIGN_FORM_SCHEMA, id(1)],
      );
      const before = (
        await db.query('select * from custom_forms where slug=$1', [formSlug(campaign)])
      ).rows[0];
      await assert.rejects(() => review(campaign, 'published'), /address already in use/);
      assert.deepEqual(
        (await db.query('select * from custom_forms where slug=$1', [formSlug(campaign)])).rows[0],
        before,
      );
      assert.equal((await row(campaign)).status, 'pending');
      assert.equal((await row(campaign)).enquiry_form_id, null);
      assert.equal(await publicForm(formSlug(campaign)), null);
    },
  );
});
