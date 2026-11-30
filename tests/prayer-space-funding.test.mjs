import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import {
  normalisePrayerSpaceFunding,
  readPrayerSpaceFundingResponse,
} from '../src/features/prayer-spaces/funding.js';

const migration = new URL(
  '../supabase/migrations/20261130035524_prayer_space_sponsorship_ledger.sql',
  import.meta.url,
);

test('funding projection derives exact progress, protects anonymous names and leaves unknown records neutral', () => {
  assert.equal(normalisePrayerSpaceFunding(null), null);
  assert.equal(normalisePrayerSpaceFunding({ space_id: 'A-001', target_pence: 100000 }), null);
  const funding = normalisePrayerSpaceFunding({
    space_id: 'A-001',
    target_pence: 100000,
    raised_pence: 35000,
    assignment: { display_name: 'Private organiser', anonymous: true },
    sponsors: [
      { display_name: 'Private donor', anonymous: true, amount_pence: 25000 },
      { display_name: 'The Ali family', anonymous: false, amount_pence: 10000 },
    ],
  });
  assert.equal(funding.percent, 35);
  assert.equal(funding.remainingPence, 65000);
  assert.equal(funding.status, 'partial');
  assert.deepEqual(funding.assignment, { displayName: 'Anonymous', anonymous: true });
  assert.equal(funding.sponsors[0].displayName, 'Anonymous');
  assert.equal(funding.sponsors[1].displayName, 'The Ali family');
  for (const raised_pence of [-1, 1.5, 100001, '35000', NaN])
    assert.equal(
      normalisePrayerSpaceFunding({ space_id: 'A-001', target_pence: 100000, raised_pence }),
      null,
    );
  const raw = { space_id: 'A-001', target_pence: 100000, raised_pence: 0, sponsors: [] };
  assert.throws(() => readPrayerSpaceFundingResponse({ spaces: [raw, raw] }), /unavailable/);
  assert.deepEqual(readPrayerSpaceFundingResponse({ catalog_ready: false, spaces: [] }).byId, {});
});

test('space funding uses confirmed payments, preserves privacy and keeps an auditable correction history', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;create schema private;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth,private,public to anon,authenticated,service_role;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create table public.profiles(id uuid primary key references auth.users,display_name text,is_active boolean default true,is_owner boolean default false,permissions text[] default '{}',staff_kinds text[] default '{}',updated_at timestamptz default now());
    create table public.audit_log(id bigint generated always as identity primary key,actor_id uuid,actor_name text,table_name text,record_id text,action text,old_data jsonb,new_data jsonb);
    create table public.page_content(id uuid primary key default gen_random_uuid(),content_key text unique not null,content_value text);
    create function private.has_permission(required text) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.profiles where id=auth.uid() and is_active and (is_owner or required=any(permissions)))$$;`);
  await db.exec(
    await readFile(
      new URL('../supabase/migrations/20261017225316_community_operations.sql', import.meta.url),
      'utf8',
    ),
  );
  await db.exec(await readFile(migration, 'utf8'));
  const users = {};
  for (const permission of ['finance', 'fundraising', 'content', 'member']) {
    users[permission] = randomUUID();
    await db.query('insert into auth.users(id,email) values($1,$2)', [
      users[permission],
      `${permission}@example.test`,
    ]);
    await db.query('insert into public.profiles(id,display_name,permissions) values($1,$2,$3)', [
      users[permission],
      permission,
      permission === 'member' ? [] : [permission],
    ]);
  }
  const run = async (user, sql, args = [], role = 'authenticated') => {
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [users[user] || '']);
    await db.exec(`set role ${role}`);
    try {
      return (await db.query(sql, args)).rows;
    } finally {
      await db.exec('reset role');
    }
  };
  const call = async (user, name, args = [], role = 'authenticated') =>
    (
      await run(
        user,
        `select public.${name}(${args.map((_, i) => `$${i + 1}`).join(',')}) result`,
        args,
        role,
      )
    )[0].result;
  const campaign = randomUUID();
  const otherCampaign = randomUUID();
  await db.query(
    "insert into public.community_campaigns(id,slug,title,organiser,story,category,target_pence,status) values($1,'prayer-hall','Prayer hall appeal','JIC community','A test appeal for verifying the isolated prayer space funding ledger.','masjid',200000,'published'),($2,'other-hall','Other prayer hall','JIC community','A separate test appeal that cannot supply this hall space funding.','masjid',200000,'published')",
    [campaign, otherCampaign],
  );
  const config = { campaignSlug: 'prayer-hall', unitTargetPence: 100000 };
  await db.query(
    "insert into public.page_content(content_key,content_value) values('prayer_space_appeal',$1)",
    [JSON.stringify(config)],
  );
  let state, first, second, allocation, payment;
  await t.test(
    'public and unrelated accounts cannot read the ledger or call staff functions',
    async () => {
      await assert.rejects(
        run('', 'select * from private.prayer_space_allocations', [], 'anon'),
        /permission denied/,
      );
      await assert.rejects(
        call('member', 'prayer_space_admin_state', ['prayer-hall']),
        /permission required/,
      );
      await assert.rejects(
        call('', 'prayer_space_admin_state', ['prayer-hall'], 'anon'),
        /permission denied/,
      );
      assert.deepEqual(
        (await call('', 'public_prayer_space_funding', ['prayer-hall'], 'anon')).spaces,
        [],
      );
      assert.equal(
        (await call('', 'public_prayer_space_funding', ['prayer-hall'], 'anon')).catalog_ready,
        false,
      );
    },
  );
  await t.test(
    'the catalog accepts saved approved IDs and refuses stale or malformed setup',
    async () => {
      state = await call('content', 'prayer_space_admin_state', ['prayer-hall']);
      await assert.rejects(
        call('content', 'sync_prayer_space_catalog', ['prayer-hall', ['A-001'], 'stale']),
        /settings changed/,
      );
      for (const ids of [['A-001', 'A-001'], ['A-000'], ['not-a-space'], []])
        await assert.rejects(
          call('content', 'sync_prayer_space_catalog', ['prayer-hall', ids, state.config_version]),
          /valid spaces/,
        );
      assert.equal(
        await call('content', 'sync_prayer_space_catalog', [
          'prayer-hall',
          ['A-001', 'A-002'],
          state.config_version,
        ]),
        2,
      );
      state = await call('finance', 'prayer_space_admin_state', ['prayer-hall']);
      [first, second] = state.spaces;
      assert.equal(first.raised_pence, 0);
      assert.equal(
        (await call('', 'public_prayer_space_funding', ['prayer-hall'], 'anon')).catalog_ready,
        true,
      );
    },
  );
  await t.test(
    'assigning an organiser is not a payment and anonymous names stay private',
    async () => {
      await call('fundraising', 'assign_prayer_space', [
        first.id,
        'PRIVATE ORGANISER',
        false,
        first.version,
      ]);
      const publicData = await call('', 'public_prayer_space_funding', ['prayer-hall'], 'anon');
      assert.equal(publicData.spaces[0].raised_pence, 0);
      assert.deepEqual(publicData.spaces[0].assignment, {
        display_name: 'Anonymous',
        anonymous: true,
      });
      assert.equal(JSON.stringify(publicData).includes('PRIVATE'), false);
      const contentData = await call('content', 'prayer_space_admin_state', ['prayer-hall']);
      assert.equal(contentData.spaces[0].assignment_name, '');
      await assert.rejects(
        call('content', 'assign_prayer_space', [first.id, 'Anyone', false, 2]),
        /Fundraising permission/,
      );
      await assert.rejects(
        call('fundraising', 'assign_prayer_space', [first.id, 'Changed', false, first.version]),
        /space changed/,
      );
    },
  );
  await t.test(
    'only finance can allocate confirmed same-campaign payments and anonymous remains the default',
    async () => {
      payment = await call('finance', 'record_community_payment', [
        null,
        campaign,
        100000,
        '2026-11-01',
        'bank',
        'PRIVATE BANK REFERENCE',
        randomUUID(),
      ]);
      await assert.rejects(
        call('fundraising', 'allocate_prayer_space_payment', [
          first.id,
          payment,
          35000,
          'Donor',
          false,
          randomUUID(),
        ]),
        /Finance permission/,
      );
      const wrongPayment = await call('finance', 'record_community_payment', [
        null,
        otherCampaign,
        1000,
        '2026-11-01',
        'bank',
        'Other receipt',
        randomUUID(),
      ]);
      await assert.rejects(
        call('finance', 'allocate_prayer_space_payment', [
          first.id,
          wrongPayment,
          1000,
          '',
          false,
          randomUUID(),
        ]),
        /confirmed payment/,
      );
      const key = randomUUID();
      allocation = await call('finance', 'allocate_prayer_space_payment', [
        first.id,
        payment,
        35000,
        'PRIVATE DONOR',
        false,
        key,
      ]);
      assert.equal(
        await call('finance', 'allocate_prayer_space_payment', [
          first.id,
          payment,
          35000,
          'PRIVATE DONOR',
          false,
          key,
        ]),
        allocation,
      );
      await assert.rejects(
        call('finance', 'allocate_prayer_space_payment', [
          first.id,
          payment,
          35001,
          'PRIVATE DONOR',
          false,
          key,
        ]),
        /already used/,
      );
      const publicData = await call('', 'public_prayer_space_funding', ['prayer-hall'], 'anon');
      assert.equal(publicData.spaces[0].raised_pence, 35000);
      assert.equal(publicData.spaces[0].sponsors[0].display_name, 'Anonymous');
      assert.equal(JSON.stringify(publicData).includes('PRIVATE'), false);
      const fundraisingData = await call('fundraising', 'prayer_space_admin_state', [
        'prayer-hall',
      ]);
      assert.deepEqual(fundraisingData.payments, []);
      assert.deepEqual(fundraisingData.allocations, []);
      assert.equal(
        (await call('finance', 'prayer_space_admin_state', ['prayer-hall'])).payments.find(
          (p) => p.id === payment,
        ).available_pence,
        65000,
      );
    },
  );
  await t.test(
    'payment and space balances cannot be allocated twice or above their remaining amounts',
    async () => {
      await assert.rejects(
        call('finance', 'allocate_prayer_space_payment', [
          second.id,
          payment,
          65001,
          '',
          false,
          randomUUID(),
        ]),
        /unallocated payment balance/,
      );
      const extra = await call('finance', 'record_community_payment', [
        null,
        campaign,
        100000,
        '2026-11-01',
        'cash',
        'Extra confirmed donation',
        randomUUID(),
      ]);
      await assert.rejects(
        call('finance', 'allocate_prayer_space_payment', [
          first.id,
          extra,
          65001,
          '',
          false,
          randomUUID(),
        ]),
        /space remaining target/,
      );
      await assert.rejects(
        call('finance', 'allocate_prayer_space_payment', [
          randomUUID(),
          payment,
          100,
          '',
          false,
          randomUUID(),
        ]),
        /approved campaign space/,
      );
      await call('finance', 'allocate_prayer_space_payment', [
        second.id,
        payment,
        65000,
        'The Khan family',
        true,
        randomUUID(),
      ]);
      assert.equal(
        (await call('finance', 'prayer_space_admin_state', ['prayer-hall'])).payments.find(
          (p) => p.id === payment,
        ).available_pence,
        0,
      );
    },
  );
  await t.test('name permission can be withdrawn without changing confirmed money', async () => {
    await call('finance', 'set_prayer_space_sponsor_privacy', [
      allocation,
      'The Ali family',
      true,
      1,
    ]);
    let publicData = await call('', 'public_prayer_space_funding', ['prayer-hall'], 'anon');
    assert.equal(publicData.spaces[0].sponsors[0].display_name, 'The Ali family');
    await call('finance', 'set_prayer_space_sponsor_privacy', [
      allocation,
      'PRIVATE DONOR',
      false,
      2,
    ]);
    publicData = await call('', 'public_prayer_space_funding', ['prayer-hall'], 'anon');
    assert.equal(publicData.spaces[0].sponsors[0].display_name, 'Anonymous');
    assert.equal(publicData.spaces[0].raised_pence, 35000);
    await assert.rejects(
      call('finance', 'set_prayer_space_sponsor_privacy', [allocation, 'Changed', true, 1]),
      /allocation changed/,
    );
  });
  await t.test('hidden or unlinked campaigns expose no per-space data', async () => {
    assert.deepEqual(
      (await call('', 'public_prayer_space_funding', ['other-hall'], 'anon')).spaces,
      [],
    );
    for (const key of [
      'page-visibility:/fund-a-prayer-space',
      'page-visibility:/fundraise',
      'page-visibility:/fundraise/prayer-hall',
    ]) {
      await db.query(
        "insert into public.page_content(content_key,content_value) values($1,'false')",
        [key],
      );
      assert.deepEqual(
        (await call('', 'public_prayer_space_funding', ['prayer-hall'], 'anon')).spaces,
        [],
      );
      await db.query('delete from public.page_content where content_key=$1', [key]);
    }
  });
  await t.test(
    'removing an ID from the layout archives its assignment and allocations without deleting records',
    async () => {
      state = await call('finance', 'prayer_space_admin_state', ['prayer-hall']);
      await call('content', 'sync_prayer_space_catalog', [
        'prayer-hall',
        ['A-002'],
        state.config_version,
      ]);
      state = await call('finance', 'prayer_space_admin_state', ['prayer-hall']);
      assert.equal(state.spaces.find((s) => s.space_id === 'A-001').active, false);
      assert.equal(state.allocations.find((a) => a.id === allocation).amount_pence, 35000);
      assert.deepEqual(
        (await call('', 'public_prayer_space_funding', ['prayer-hall'], 'anon')).spaces.map(
          (s) => s.space_id,
        ),
        ['A-002'],
      );
      await assert.rejects(
        call('finance', 'allocate_prayer_space_payment', [
          first.id,
          payment,
          1,
          '',
          false,
          randomUUID(),
        ]),
        /archived/,
      );
    },
  );
  await t.test(
    'correcting an allocation retains its record and releases only the allocation balance',
    async () => {
      await call('finance', 'void_prayer_space_allocation', [
        allocation,
        'Assigned to the wrong space',
      ]);
      await call('finance', 'void_prayer_space_allocation', [
        allocation,
        'Assigned to the wrong space',
      ]);
      state = await call('finance', 'prayer_space_admin_state', ['prayer-hall']);
      assert.equal(state.payments.find((p) => p.id === payment).available_pence, 35000);
      assert.ok(state.allocations.find((a) => a.id === allocation).voided_at);
      assert.equal(
        (await call('', 'public_community_campaigns', ['prayer-hall'], 'anon'))[0].raised_pence,
        200000,
      );
    },
  );
  await t.test(
    'reversing the original payment automatically withdraws all its funding and public names',
    async () => {
      await call('finance', 'reverse_community_payment', [
        payment,
        'Donation receipt was entered in error',
        randomUUID(),
      ]);
      const publicData = await call('', 'public_prayer_space_funding', ['prayer-hall'], 'anon');
      assert.equal(publicData.spaces[0].raised_pence, 0);
      assert.deepEqual(publicData.spaces[0].sponsors, []);
      state = await call('finance', 'prayer_space_admin_state', ['prayer-hall']);
      assert.equal(
        state.payments.some((p) => p.id === payment),
        false,
      );
      assert.ok(
        state.allocations.filter((a) => a.payment_id === payment).every((a) => a.payment_reversed),
      );
      assert.ok(
        (
          await db.query(
            "select count(*)::integer as count from public.audit_log where table_name like 'prayer_space_%'",
          )
        ).rows[0].count >= 8,
      );
    },
  );
});
