import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import {
  ACCOUNT_CSV_COLUMNS,
  accountRosterCsv,
  parseAccountRosterCsv,
  previewAccountRosterChanges,
  prepareAccountDetailUpdate,
  rosterUpdatePayload,
} from '../src/features/access/accountRoster.js';

const member = {
  id: 'a0000000-0000-4000-8000-000000000001',
  roster_version: 7,
  display_name: 'Amina, Ali',
  member_kind: 'member',
  email: 'amina@example.test',
  is_active: true,
};
test('Excel-compatible account CSV roundtrips Unicode, quoted names and formula-looking values safely', () => {
  for (const name of [
    'Amina, Ali',
    'أمينة',
    'A "quoted" name',
    '=HYPERLINK("bad")',
    '+Ali',
    '-Ali',
    '@Ali',
    "'Ali",
    "'=1+1",
  ]) {
    const rows = [{ ...member, display_name: name }];
    const csv = accountRosterCsv(rows);
    assert.equal(csv.charCodeAt(0), 0xfeff);
    assert.equal(parseAccountRosterCsv(csv)[0].display_name, name);
    assert.equal(previewAccountRosterChanges(parseAccountRosterCsv(csv), rows).updates.length, 0);
  }
  assert.match(accountRosterCsv([{ ...member, display_name: '=1+1' }]), /"'=1\+1"/);
  assert.equal(
    accountRosterCsv([{ ...member, permissions: ['users'], password: 'secret' }]).includes(
      'secret',
    ),
    false,
  );
  assert.equal(ACCOUNT_CSV_COLUMNS.includes('permissions'), false);
});

test('account import previews only named-field edits and keeps all omitted rows untouched', () => {
  const other = {
    ...member,
    id: 'a0000000-0000-4000-8000-000000000002',
    display_name: 'Other member',
  };
  const imported = parseAccountRosterCsv(
    accountRosterCsv([{ ...member, display_name: 'Amina Ali', member_kind: 'parent_guardian' }]),
  );
  const preview = previewAccountRosterChanges(imported, [member, other]);
  assert.equal(preview.updates.length, 1);
  assert.equal(preview.untouchedCount, 1);
  assert.deepEqual(preview.updates[0].before, {
    display_name: member.display_name,
    member_kind: 'member',
  });
  assert.deepEqual(rosterUpdatePayload(preview.updates), [
    { id: member.id, version: 7, display_name: 'Amina Ali', member_kind: 'parent_guardian' },
  ]);
  for (const change of [
    { version: 6 },
    { email_read_only: 'new@example.test' },
    { status_read_only: 'disabled' },
    { account_id: other.id },
  ]) {
    assert.throws(() => previewAccountRosterChanges([{ ...imported[0], ...change }], [member]));
  }
  assert.throws(
    () => parseAccountRosterCsv(accountRosterCsv([member, member])),
    /one existing account ID/,
  );
  assert.throws(
    () => parseAccountRosterCsv(accountRosterCsv([member]).replace('member_kind', 'permissions')),
    /exactly these columns/,
  );
  assert.throws(
    () => parseAccountRosterCsv(accountRosterCsv([member]).replace('"member"', '"owner"')),
    /member_kind/,
  );
  assert.throws(() => parseAccountRosterCsv('account_id,version\n"unterminated'), /not closed/);
});

test('individual detail edits can follow permission changes without overwriting newer member details', () => {
  const draft = {
    id: member.id,
    version: member.roster_version,
    display_name: 'Amina Ali',
    member_kind: 'parent_guardian',
    permissions: ['users'],
  };
  const latest = { ...member, roster_version: 9, is_active: false, permissions: ['finance'] };
  assert.deepEqual(prepareAccountDetailUpdate(draft, member, latest), {
    id: member.id,
    version: 9,
    display_name: 'Amina Ali',
    member_kind: 'parent_guardian',
  });
  assert.throws(
    () =>
      prepareAccountDetailUpdate(draft, member, {
        ...latest,
        display_name: 'Newer office correction',
      }),
    /changed while you were editing/,
  );
  assert.throws(
    () => prepareAccountDetailUpdate(draft, member, { ...latest, member_kind: 'student' }),
    /changed while you were editing/,
  );
  assert.throws(() => prepareAccountDetailUpdate(draft, member, undefined), /could not be checked/);
  assert.throws(
    () => prepareAccountDetailUpdate(draft, member, { ...latest, roster_version: 0 }),
    /version could not be checked/,
  );
  assert.deepEqual(member.display_name, 'Amina, Ali');
});

test('owner account updates enforce access, optimistic versions, idempotency, audit and unchanged permissions', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;create schema private;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth,private,public to anon,authenticated,service_role;
    create table auth.users(id uuid primary key,email text);
    create table public.profiles(id uuid primary key references auth.users,display_name text,is_active boolean not null default true,is_owner boolean not null default false,permissions text[] not null default '{}',staff_kinds text[] not null default '{}',created_at timestamptz not null default now(),updated_at timestamptz not null default now());
    create table public.audit_log(id bigint generated always as identity primary key,actor_id uuid,actor_name text,table_name text,record_id text,action text,old_data jsonb,new_data jsonb);
    alter table public.profiles enable row level security;
    grant select on public.profiles to authenticated;
    create policy profiles_self_read on public.profiles for select to authenticated using(id=auth.uid());`);
  await db.exec(
    await readFile(
      new URL(
        '../supabase/migrations/20261130035536_account_roster_roundtrip.sql',
        import.meta.url,
      ),
      'utf8',
    ),
  );
  const users = {};
  for (const name of ['owner', 'manager', 'member', 'other']) {
    users[name] = randomUUID();
    await db.query('insert into auth.users values($1,$2)', [users[name], `${name}@example.test`]);
    await db.query(
      'insert into public.profiles(id,display_name,is_owner,permissions) values($1,$2,$3,$4)',
      [users[name], name, name === 'owner', name === 'manager' ? ['users'] : []],
    );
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
  const write = async (user, updates, key = randomUUID()) =>
    (
      await run(user, 'select public.update_account_roster($1,$2) result', [
        JSON.stringify(updates),
        key,
      ])
    )[0].result;
  const row = (name, version = 1, displayName = 'Updated member') => ({
    id: users[name],
    version,
    display_name: displayName,
    member_kind: 'member',
  });
  await t.test(
    'only active owners can export email-bearing roster or import metadata',
    async () => {
      await assert.rejects(
        run('', 'select * from public.owner_account_roster()', [], 'anon'),
        /permission denied/,
      );
      for (const name of ['manager', 'member']) {
        await assert.rejects(
          run(name, 'select * from public.owner_account_roster()'),
          /Owner access/,
        );
        await assert.rejects(write(name, [row('other')]), /Owner access/);
      }
      await assert.rejects(
        run('owner', 'select * from private.account_roster_batches'),
        /permission denied/,
      );
      const roster = await run('owner', 'select * from public.owner_account_roster()');
      assert.equal(roster.length, 4);
      assert.equal(roster.find((entry) => entry.id === users.member).email, 'member@example.test');
      assert.equal('permissions' in roster[0], false);
      await assert.rejects(
        run('owner', "update public.profiles set member_kind='volunteer'"),
        /permission denied/,
      );
    },
  );
  await t.test(
    'invalid IDs, duplicates, access fields and non-integer versions cannot enter the batch',
    async () => {
      for (const updates of [
        [],
        [row('member'), row('member')],
        [{ ...row('member'), permissions: ['users'] }],
        [{ ...row('member'), is_owner: true }],
        [{ ...row('member'), id: randomUUID() }],
        [{ ...row('member'), version: 1.1 }],
        [{ ...row('member'), member_kind: 'owner' }],
      ])
        await assert.rejects(write('owner', updates));
      assert.equal(
        (await db.query('select count(*)::integer as total from public.profiles')).rows[0].total,
        4,
      );
    },
  );
  const requestKey = randomUUID();
  await t.test(
    'a confirmed metadata change applies once, while retry returns the original result',
    async () => {
      const updates = [
        { ...row('member'), display_name: 'New Name', member_kind: 'parent_guardian' },
      ];
      assert.equal(await write('owner', updates, requestKey), 1);
      assert.equal(await write('owner', updates, requestKey), 1);
      await assert.rejects(write('owner', [row('other')], requestKey), /another update/);
      const updated = (await db.query('select * from public.profiles where id=$1', [users.member]))
        .rows[0];
      assert.equal(updated.roster_version, 2);
      assert.equal(updated.display_name, 'New Name');
      assert.equal(updated.member_kind, 'parent_guardian');
      assert.equal(updated.is_owner, false);
      assert.deepEqual(updated.permissions, []);
      assert.equal(updated.is_active, true);
      const audit = (await db.query('select * from public.audit_log')).rows;
      assert.equal(audit.length, 1);
      assert.deepEqual(Object.keys(audit[0].new_data).sort(), [
        'display_name',
        'member_kind',
        'version',
      ]);
    },
  );
  await t.test(
    'one stale account rejects the whole batch, and unmentioned accounts stay untouched',
    async () => {
      await assert.rejects(write('owner', [row('other'), row('member')]), /changed after export/);
      const other = (await db.query('select * from public.profiles where id=$1', [users.other]))
        .rows[0];
      assert.equal(other.display_name, 'other');
      assert.equal(other.roster_version, 1);
      await db.query("update public.profiles set permissions=array['tv'] where id=$1", [
        users.other,
      ]);
      assert.equal(
        (await db.query('select roster_version from public.profiles where id=$1', [users.other]))
          .rows[0].roster_version,
        2,
      );
      await assert.rejects(write('owner', [row('other')]), /changed after export/);
      assert.equal(
        (await db.query('select count(*)::integer as total from public.profiles')).rows[0].total,
        4,
      );
    },
  );
  await t.test('revoked owner access cannot reuse an old request or read the export', async () => {
    await db.query('update public.profiles set is_active=false where id=$1', [users.owner]);
    await assert.rejects(
      run('owner', 'select * from public.owner_account_roster()'),
      /Owner access/,
    );
    await assert.rejects(write('owner', [row('member')], requestKey), /Owner access/);
  });
});
