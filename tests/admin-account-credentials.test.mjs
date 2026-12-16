import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { formsDatabase, id } from './helpers/formsDatabase.mjs';
import { credentialPayload, handleAdminCredentials } from '../supabase/functions/admin-account-credentials/handler.mjs';

const owner = { id: id(1), is_active: true, is_owner: true, permissions: [], staff_kinds: [] };
const password = 'test-only password 123';
const migration = name => readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');
const feature = name => readFile(new URL(`../supabase/features/${name}`, import.meta.url), 'utf8');

async function fixture() {
  const f = await formsDatabase();
  const { db, as, rpc } = f;
  await db.exec(`alter table profiles add column updated_at timestamptz default now();
    create table auth.users(id uuid primary key,email text not null unique,email_confirmed_at timestamptz,
      raw_app_meta_data jsonb not null default '{}',raw_user_meta_data jsonb not null default '{}',
      last_sign_in_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
    create table private.community_request_limits(source_key text primary key,count integer not null default 1,window_at timestamptz not null default now());
    insert into auth.users(id,email,email_confirmed_at) select id,'fixture-'||id::text||'@example.invalid',now() from profiles;
    update profiles set permissions='{users,content}' where id='${id(2)}';
    update profiles set permissions='{forms_manage}' where id='${id(3)}';
    update profiles set is_owner=true where id='${id(4)}';`);
  const staff = await migration('20260912021743_explicit_staff_permissions.sql');
  await db.exec(staff.slice(staff.indexOf('create function public.manage_staff_access'), staff.indexOf('drop function if exists public.has_role')));
  await db.exec(await migration('20261015050000_account_access_requests.sql'));
  await db.exec(await migration('20261130150603_account_requests_member_signup.sql'));
  await db.exec(await migration('20261130183633_request_bound_account_setup.sql'));
  const account = await migration('20261209204941_account_sections_and_links.sql');
  await db.exec(account.slice(account.indexOf('create function private.can_read_account_settings'), account.indexOf('create function private.check_account_settings_version')));
  await db.exec(`create function private.account_settings_snapshot(p_account uuid,p_manager boolean) returns jsonb
    language sql stable security definer set search_path='' as $$select jsonb_build_object('features','{}'::jsonb,'existing_capability',true)$$;`);
  await db.exec(await feature('account_identity.sql'));
  const requestRules = (await db.query(`select conname,pg_get_constraintdef(oid) as definition from pg_constraint
    where conrelid='public.account_access_requests'::regclass and conname in
      ('account_access_requests_status_check','account_access_requests_delivery_check') order by conname`)).rows;
  const requestIndex = (await db.query("select pg_get_indexdef('public.account_access_requests_pending_email'::regclass) as definition")).rows[0].definition;
  await db.exec(await feature('admin_account_credentials.sql'));
  const service = (name, args) => as(null, () => rpc(name, args), 'service_role');
  const post = async (body, actor = id(1), options = {}) => {
    const state = options.state || {};
    const calls = state.calls ||= [];
    const client = {
      from(table) {
        assert.equal(table, 'profiles');
        return { select() { return this; }, eq(_, account) { this.account = account; return this; },
          async single() { return { data: (await db.query('select * from profiles where id=$1', [this.account])).rows[0] }; } };
      },
      async rpc(name, args) {
        calls.push({ type: 'rpc', name, args });
        try {
          const sql = `select public.${name}(${Object.keys(args).map((key, i) => `${key} => $${i + 1}`).join(',')}) result`;
          const data = await as(null, async () => (await db.query(sql, Object.values(args))).rows[0].result, 'service_role');
          if (state.loseClaim && name === 'claim_admin_credential_operation') {
            state.loseClaim = false; throw new Error('simulated lost response');
          }
          return { data };
        } catch (error) {
          if (error.message === 'simulated lost response') throw error;
          (state.sqlErrors ||= []).push({ name, message: error.message });
          return { error: { message: error.message } };
        }
      },
      auth: {
        async getUser(token) { return token === 'fixture-token' ? { data: { user: { id: actor } } } : { error: new Error('invalid token') }; },
        admin: {
          async createUser(input) {
            calls.push({ type: 'create', email: input.email, confirmed: input.email_confirm, ban: input.ban_duration });
            assert.equal(input.password, state.expectedPassword || password);
            assert.equal(input.email_confirm, false);
            assert.equal(input.ban_duration, '876000h');
            if (state.rejectCreatePassword) {
              state.rejectCreatePassword = false;
              return { error: { status: 422, message: 'Password is too weak: ' + input.password } };
            }
            const target = randomUUID();
            try {
              await db.query(`insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data,banned_until)
                values($1,$2,$3,$4,now()+interval '100 years')`, [target, input.email, JSON.stringify(input.app_metadata), JSON.stringify(input.user_metadata)]);
              await db.query('insert into profiles(id,display_name) values($1,$2)', [target, input.user_metadata.display_name]);
            } catch { return { error: { message: 'native details should not leak: ' + input.email } }; }
            if (state.loseCreate) { state.loseCreate = false; throw new Error('simulated lost create response'); }
            return { data: { user: { id: target, email: input.email, app_metadata: input.app_metadata } } };
          },
          async updateUserById(target, input) {
            calls.push({ type: 'update', target, confirm: input.email_confirm, ban: input.ban_duration });
            assert.equal(input.password, state.expectedPassword || password);
            const profile = (await db.query('select * from profiles where id=$1', [target])).rows[0];
            if (input.ban_duration === 'none') assert.equal(profile.is_active, false, 'creation stays inactive until final commit');
            if (state.failProvider) return { error: { message: 'private native provider message ' + password } };
            await db.query('update auth.users set email_confirmed_at=now(),banned_until=case when $2 then null else banned_until end where id=$1', [target, input.ban_duration === 'none']);
            const user = (await db.query('select id,email,raw_app_meta_data as app_metadata from auth.users where id=$1', [target])).rows[0];
            if (state.revokeBeforeComplete) await db.query('update profiles set is_active=false where id=$1', [actor]);
            return { data: { user } };
          },
        },
      },
    };
    const response = await handleAdminCredentials(new Request('https://fixture.invalid/functions/v1/admin-account-credentials', {
      method: 'POST', headers: { Authorization: options.token === undefined ? 'Bearer fixture-token' : options.token, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }), client, randomUUID);
    const result = await response.json();
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.ok(!JSON.stringify(result).includes(password), 'response contains no password');
    return { response, result, state };
  };
  return { ...f, service, post, requestRules, requestIndex };
}

test('credential payload accepts username/password alone, never accepts caller authority, and bounds secrets', () => {
  const body = { action: 'create_account', operation_id: id(100), username: ' Ahmed.Khan ', password, is_owner: true, actor_id: id(4) };
  const result = credentialPayload(body, owner);
  assert.equal(result.username, 'ahmed.khan');
  assert.equal(result.display_name, 'ahmed.khan');
  assert.equal(result.email, null);
  assert.deepEqual(result.permissions, []);
  assert.ok(!('is_owner' in result) && !('actor_id' in result));
  for (const username of ['admin', 'a..b', 'ab', 'someone@example.test'])
    assert.throws(() => credentialPayload({ ...body, username }, owner), /username/);
  for (const bad of ['short', 'a'.repeat(73), '😀'.repeat(30), 12345])
    assert.throws(() => credentialPayload({ ...body, password: bad }, owner), /password/);
  assert.throws(() => credentialPayload({ ...body, permissions: ['finance'] }, { ...owner, is_owner: false, permissions: ['users'] }), /access/);
});

test('admin credentials use native Auth with bound retries, independent profiles, and protected permissions', async t => {
  const f = await fixture();
  const { db, as, rpc, service, post } = f;
  t.after(() => db.close());
  const create = (username, extra = {}) => ({ action: 'create_account', operation_id: randomUUID(), username, password, ...extra });
  const set = (account_id, username, extra = {}) => ({ action: 'set_credentials', operation_id: randomUUID(), account_id, username, password, ...extra });

  await t.test('request status, delivery rules and duplicate prevention remain unchanged', async () => {
    const rules = (await db.query(`select conname,pg_get_constraintdef(oid) as definition from pg_constraint
      where conrelid='public.account_access_requests'::regclass and conname in
        ('account_access_requests_status_check','account_access_requests_delivery_check') order by conname`)).rows;
    assert.deepEqual(rules, f.requestRules);
    const index = (await db.query("select pg_get_indexdef('public.account_access_requests_pending_email'::regclass) as definition")).rows[0].definition;
    assert.equal(index, f.requestIndex);
  });

  await t.test('plain member and inactive manager cannot reach a native credential write', async () => {
    for (const actor of [id(5), id(6)]) {
      const r = await post(create('denied.person'), actor);
      assert.equal(r.response.status, 403);
      assert.equal(r.state.calls.length, 0);
    }
    await db.query('update profiles set is_active=false where id=$1', [id(2)]);
    assert.equal((await post(create('inactive.manager'), id(2))).response.status, 403);
    await db.query('update profiles set is_active=true where id=$1', [id(2)]);
  });

  await t.test('create needs no email, activates only after native setup, and is idempotent', async () => {
    const input = create('new.member');
    const result = await post(input);
    assert.equal(result.response.status, 200, JSON.stringify({ result: result.result, errors: result.state.sqlErrors }));
    assert.equal(result.result.requested_operation_id, input.operation_id);
    const target = result.result.account_id;
    const profile = (await db.query('select display_name,is_owner,is_active,permissions,staff_kinds from profiles where id=$1', [target])).rows[0];
    assert.deepEqual(profile, { display_name: 'new.member', is_owner: false, is_active: true, permissions: [], staff_kinds: [] });
    const user = (await db.query('select email,email_confirmed_at,banned_until from auth.users where id=$1', [target])).rows[0];
    assert.match(user.email, /^jic-[0-9a-f-]+@example\.invalid$/);
    assert.ok(user.email_confirmed_at);
    assert.equal(user.banned_until, null);
    assert.ok(!JSON.stringify(result.result).includes(user.email));
    assert.equal((await service('resolve_username_login', ['new.member'])).id, target);
    const replay = await post(input);
    assert.equal(replay.result.account_id, target);
    assert.equal(replay.state.calls.filter(c => c.type !== 'rpc').length, 0);
    for (const change of [{ display_name: 'Different person' }, { email: 'different@example.test' }, { permissions: ['content'] }]) {
      const changed = await post({ ...input, ...change });
      assert.match(changed.result.error, /different account details/);
      assert.equal(changed.state.calls.filter(c => c.type !== 'rpc').length, 0);
    }
    const rows = await db.query('select * from private.account_credential_operations');
    assert.ok(!JSON.stringify(rows.rows).includes(password));
    assert.ok(!JSON.stringify((await db.query('select * from audit_log')).rows).includes(password));
  });

  await t.test('lost create response recovers exactly the bound native user after refresh', async () => {
    const input = create('retry.member');
    const state = { loseCreate: true };
    const first = await post(input, id(1), { state });
    assert.equal(first.result.operation_status, 'pending');
    const refreshedOperation = randomUUID();
    const retry = await post({ ...input, operation_id: refreshedOperation }, id(1), { state });
    assert.equal(retry.response.status, 200, JSON.stringify(retry.result));
    assert.equal(retry.result.operation_id, input.operation_id);
    assert.equal(retry.result.requested_operation_id, refreshedOperation);
    assert.equal(state.calls.filter(c => c.type === 'create').length, 1);
    assert.equal((await db.query('select count(*) n from auth.users where raw_app_meta_data->>\'jic_credential_operation\'=$1', [input.operation_id])).rows[0].n, 1);
  });

  await t.test('unknown claimed-write outcome stays pending and can resume when its lease expires', async () => {
    const input = create('claim.retry');
    const state = { loseClaim: true };
    const first = await post(input, id(1), { state });
    assert.equal(first.result.operation_status, 'pending');
    assert.equal(first.result.retryable, true);
    assert.equal(first.result.requested_operation_id, input.operation_id);
    const blocked = await post(input);
    assert.equal(blocked.response.status, 409);
    assert.equal(blocked.result.operation_status, 'pending');
    await db.query("update private.account_credential_operations set lease_until=now()-interval '1 second' where operation_id=$1", [input.operation_id]);
    assert.equal((await post(input)).response.status, 200);
  });

  await t.test('existing email and username collisions never adopt or reset an unrelated user', async () => {
    const conflict = await post(create('new.member'));
    assert.match(conflict.result.error, /unavailable/);
    assert.equal(conflict.state.calls.filter(c => c.type !== 'rpc').length, 0);
    const email = (await db.query('select email from auth.users where id=$1', [id(5)])).rows[0].email;
    const existing = await post(create('not.adopted', { email }));
    assert.match(existing.result.error, /already uses that email/);
    assert.equal(existing.state.calls.filter(c => c.type !== 'rpc').length, 0);
  });

  await t.test('owner may set own credentials but every other owner and delegated self remain protected', async () => {
    assert.equal((await post(set(id(1), 'owner.login'))).response.status, 200);
    for (const [actor, target] of [[id(1), id(4)], [id(2), id(1)], [id(2), id(2)], [id(2), id(3)]]) {
      const result = await post(set(target, 'protected.account'), actor);
      assert.equal(result.response.status, 400);
      assert.equal(result.state.calls.filter(c => c.type !== 'rpc').length, 0);
    }
    assert.equal((await post(set(id(5), 'delegated.member'), id(2))).response.status, 200);
    const before = (await db.query('select permissions,is_owner from profiles where id=$1', [id(5)])).rows[0];
    assert.deepEqual(before, { permissions: [], is_owner: false });
  });

  await t.test('members cannot rename even through the old RPC; biography remains private and editable', async () => {
    const identity = await as(id(5), () => rpc('get_account_identity', [id(5)]));
    await assert.rejects(as(id(5), () => rpc('save_my_account_identity', ['hijacked.name', 'bio', identity.version])), /administrator/);
    const saved = await as(id(5), () => rpc('save_my_account_identity', [identity.username, 'private biography', identity.version]));
    assert.equal(saved.bio, 'private biography');
    assert.equal(saved.username, identity.username);
    assert.equal((await as(id(1), () => rpc('get_account_identity', [id(5)]))).bio, '');
  });

  await t.test('a pending credential operation protects its identity version from concurrent bio or managed edits', async () => {
    const operation = randomUUID(), lease = randomUUID();
    const identity = await as(id(5), () => rpc('get_account_identity', [id(5)]));
    await service('claim_admin_credential_operation', [id(1), operation, 'set_credentials', null, id(5),
      'renamed.member', '', null, [], [], false, lease]);
    await assert.rejects(as(id(5), () => rpc('save_my_account_identity', [identity.username, 'new biography', identity.version])), /credential update is in progress/);
    await assert.rejects(as(id(1), () => rpc('save_managed_account_identity', [id(5), 'different.name', [], identity.version])), /credential update is in progress/);
    await service('release_admin_credential_operation', [id(1), operation, lease, false]);
    const renamed = await post({ action: 'set_credentials', operation_id: operation, account_id: id(5), username: 'renamed.member' });
    assert.equal(renamed.response.status, 200, JSON.stringify(renamed.result));
    assert.equal(renamed.state.calls.filter(c => c.type !== 'rpc').length, 0, 'rename-only has no native password write');
    const saved = await as(id(5), () => rpc('get_account_identity', [id(5)]));
    assert.equal(saved.bio, 'private biography');
    assert.equal(saved.username, 'renamed.member');
  });

  await t.test('held requests can resume or leave the queue while retaining their private record and accounts', async () => {
    await db.query("insert into account_access_requests(id,display_name,email,requested_role) values($1,'Held member','held@example.test','member')", [id(200)]);
    assert.equal((await post({ action: 'hold_request', request_id: id(200) })).response.status, 200);
    const held = (await db.query('select status,on_hold from account_access_requests where id=$1', [id(200)])).rows[0];
    assert.deepEqual(held, { status: 'pending', on_hold: true });
    for (const claim of ['claim_account_request_review', 'claim_account_request_activation']) {
      const args = [id(1), id(200), [], [], randomUUID()];
      if (claim === 'claim_account_request_activation') args.push('manual_link');
      await assert.rejects(service(claim, args), /Resume this request before approving access/);
    }
    const listed = await service('list_account_request_reviews', [id(1), 'pending', 0, 20]);
    assert.equal(listed.requests.find(r => r.id === id(200)).status, 'held');
    assert.ok(!JSON.stringify(listed).includes('creation_nonce') && !JSON.stringify(listed).includes('processing_token'));
    await service('submit_account_request', [JSON.stringify({ display_name: 'Duplicate', email: 'held@example.test', requested_role: 'member', requested_features: [] }), 'a'.repeat(64)]);
    assert.equal((await db.query("select count(*) n from account_access_requests where email='held@example.test'")).rows[0].n, 1);
    assert.equal((await post({ action: 'resume_request', request_id: id(200) })).response.status, 200);
    assert.equal((await db.query('select on_hold from account_access_requests where id=$1', [id(200)])).rows[0].on_hold, false);
    const before = (await db.query('select count(*) n from auth.users')).rows[0].n;
    assert.equal((await post({ action: 'hold_request', request_id: id(200) })).response.status, 200);
    assert.equal((await post({ action: 'delete_request', request_id: id(200) })).response.status, 200);
    assert.equal((await db.query('select count(*) n from auth.users')).rows[0].n, before);
    const archived = (await db.query('select status,on_hold,email,archived_at,archived_by from account_access_requests where id=$1', [id(200)])).rows[0];
    assert.equal(archived.status, 'rejected');
    assert.equal(archived.on_hold, false);
    assert.equal(archived.email, 'held@example.test');
    assert.ok(archived.archived_at);
    assert.equal(archived.archived_by, id(1));
    assert.equal((await db.query("select count(*) n from audit_log where table_name='account_access_requests' and record_id=$1 and action='ARCHIVE_REQUEST'", [id(200)])).rows[0].n, 1);
    const emptyQueue = await service('list_account_request_reviews', [id(1), 'pending', 0, 1]);
    assert.deepEqual(emptyQueue.requests, []);
    assert.equal(emptyQueue.count, 0);
    assert.equal(emptyQueue.has_more, false);
    for (const action of ['hold_request', 'resume_request', 'delete_request']) {
      const repeat = await post({ action, request_id: id(200) });
      assert.equal(repeat.response.status, 400);
      assert.match(repeat.result.error, /not found/);
    }
    for (const claim of ['claim_account_request_review', 'claim_account_request_activation']) {
      const args = [id(1), id(200), [], [], randomUUID()];
      if (claim === 'claim_account_request_activation') args.push('manual_link');
      await assert.rejects(service(claim, args), /already been reviewed/);
    }
    const native = await post(create('archived.request', { request_id: id(200) }));
    assert.equal(native.response.status, 400);
    assert.match(native.result.error, /already been reviewed/);
    assert.equal(native.state.calls.filter(c => c.type !== 'rpc').length, 0);
    await assert.rejects(db.query("update account_access_requests set status='pending' where id=$1", [id(200)]), /account_requests_archive_status_check/);
    assert.deepEqual((await db.query('select status,on_hold,email,archived_at,archived_by from account_access_requests where id=$1', [id(200)])).rows[0], archived);
    await service('submit_account_request', [JSON.stringify({ display_name: 'Fresh request', email: 'held@example.test', requested_role: 'member', requested_features: [] }), 'a'.repeat(64)]);
    const rows = (await db.query("select id,status,on_hold,archived_at from account_access_requests where email='held@example.test'")).rows;
    assert.equal(rows.length, 2);
    const fresh = rows.find(row => row.id !== id(200));
    assert.ok(fresh);
    assert.equal(fresh.status, 'pending');
    assert.equal(fresh.on_hold, false);
    assert.equal(fresh.archived_at, null);
    const newQueue = await service('list_account_request_reviews', [id(1), 'pending', 0, 1]);
    assert.deepEqual(newQueue.requests.map(row => row.id), [fresh.id]);
    assert.equal(newQueue.count, 1);
    assert.equal(newQueue.has_more, false);
    assert.equal((await db.query('select count(*) n from auth.users')).rows[0].n, before);
  });

  await t.test('request creation uses canonical request data; approved requests cannot delete their accounts', async () => {
    await db.query("insert into account_access_requests(id,display_name,email,requested_role,on_hold) values($1,'Requested Person','request@example.test','member',true)", [id(201)]);
    const created = await post(create('requested.person', { request_id: id(201), display_name: 'Spoofed', email: 'spoofed@example.test', permissions: ['content'] }));
    assert.equal(created.response.status, 200, JSON.stringify(created.result));
    const request = (await db.query('select status,delivery,uses_admin_credentials,on_hold,auth_user_id from account_access_requests where id=$1', [id(201)])).rows[0];
    assert.deepEqual(request, { status: 'approved', delivery: 'manual_link', uses_admin_credentials: true, on_hold: false, auth_user_id: created.result.account_id });
    const user = (await db.query('select email from auth.users where id=$1', [created.result.account_id])).rows[0];
    assert.equal(user.email, 'request@example.test');
    const rejected = await post({ action: 'delete_request', request_id: id(201) });
    assert.match(rejected.result.error, /cannot be deleted/);
    assert.equal((await db.query('select count(*) n from auth.users where id=$1', [created.result.account_id])).rows[0].n, 1);
  });

  await t.test('resuming a held existing-account request restores approval without changing Auth', async () => {
    const existing = (await db.query('select * from auth.users where id=$1', [id(5)])).rows[0];
    await db.query("insert into account_access_requests(id,display_name,email,requested_role) values($1,'Existing member',$2,'member')", [id(202), existing.email]);
    assert.equal((await post({ action: 'hold_request', request_id: id(202) })).response.status, 200);
    await assert.rejects(service('claim_account_request_activation', [id(1), id(202), [], [], randomUUID(), 'manual_link']), /Resume this request before approving access/);
    assert.equal((await post({ action: 'resume_request', request_id: id(202) })).response.status, 200);
    const token = randomUUID();
    const context = await service('claim_account_request_activation', [id(1), id(202), [], [], token, 'manual_link']);
    assert.equal(context.target_id, id(5));
    await service('complete_account_request_activation', [id(1), id(202), id(5), token, false]);
    const request = (await db.query('select status,on_hold,uses_admin_credentials,auth_user_id from account_access_requests where id=$1', [id(202)])).rows[0];
    assert.deepEqual(request, { status: 'approved', on_hold: false, uses_admin_credentials: false, auth_user_id: id(5) });
    assert.deepEqual((await db.query('select * from auth.users where id=$1', [id(5)])).rows[0], existing);
  });

  await t.test('an interrupted native request cannot be adopted by the older invitation workflow', async () => {
    await db.query("insert into account_access_requests(id,display_name,email,requested_role) values($1,'Retry member','request-retry@example.test','member')", [id(203)]);
    const input = create('request.retry', { request_id: id(203) });
    const failed = await post(input, id(1), { state: { failProvider: true } });
    assert.equal(failed.result.operation_status, 'pending');
    const before = (await db.query('select status,on_hold,uses_admin_credentials,processing_token from account_access_requests where id=$1', [id(203)])).rows[0];
    assert.equal(before.status, 'approving');
    assert.equal(before.on_hold, false);
    assert.equal(before.uses_admin_credentials, true);
    for (const claim of ['claim_account_request_review', 'claim_account_request_activation']) {
      const args = [id(1), id(203), [], [], randomUUID()];
      if (claim === 'claim_account_request_activation') args.push('manual_link');
      await assert.rejects(service(claim, args), /already being processed/);
    }
    assert.deepEqual((await db.query('select status,on_hold,uses_admin_credentials,processing_token from account_access_requests where id=$1', [id(203)])).rows[0], before);
    const pending = (await service('list_account_request_reviews', [id(1), 'pending', 0, 20])).requests.find(r => r.id === id(203));
    assert.equal(pending.status, 'approving');
    assert.equal(pending.delivery, 'admin_password');
    assert.equal(pending.credential_operation_id, input.operation_id);
    assert.equal((await post(input)).response.status, 200);
  });

  await t.test('provider failure stays private and creates no active partially granted account', async () => {
    const input = create('provider.retry', { permissions: ['content'] });
    const failed = await post(input, id(2), { state: { failProvider: true } });
    assert.equal(failed.result.operation_status, 'pending');
    assert.ok(!JSON.stringify(failed.result).includes('native provider'));
    const op = (await db.query('select * from private.account_credential_operations where operation_id=$1', [input.operation_id])).rows[0];
    const profile = (await db.query('select is_active,permissions from profiles where id=$1', [op.target_id])).rows[0];
    assert.deepEqual(profile, { is_active: false, permissions: [] });
    assert.equal((await post(input, id(2))).response.status, 200);
  });

  await t.test('definite native password policy rejection allows a corrected secret on the same operation', async () => {
    const input = create('stronger.password');
    const state = { rejectCreatePassword: true };
    const rejected = await post(input, id(1), { state });
    assert.equal(rejected.result.operation_status, 'pending');
    assert.equal(rejected.result.password_rejected, true);
    assert.equal(rejected.result.operation_id, input.operation_id);
    assert.equal(rejected.result.requested_operation_id, input.operation_id);
    const changedPassword = 'different test password 456';
    state.expectedPassword = changedPassword;
    const corrected = await post({ ...input, password: changedPassword }, id(1), { state });
    assert.equal(corrected.response.status, 200, JSON.stringify(corrected.result));
    assert.equal((await db.query('select count(*) n from auth.users where raw_app_meta_data->>\'jic_credential_operation\'=$1', [input.operation_id])).rows[0].n, 1);
    assert.ok(!JSON.stringify((await db.query('select * from private.account_credential_operations')).rows).includes(changedPassword));
    assert.ok(!JSON.stringify(corrected.result).includes(changedPassword));
  });

  await t.test('revoked manager cannot complete an external update or activate a newly created account', async () => {
    const input = create('revoked.manager');
    const result = await post(input, id(2), { state: { revokeBeforeComplete: true } });
    assert.equal(result.result.operation_status, 'pending');
    const op = (await db.query('select * from private.account_credential_operations where operation_id=$1', [input.operation_id])).rows[0];
    assert.equal((await db.query('select is_active from profiles where id=$1', [op.target_id])).rows[0].is_active, false);
    await db.query('update profiles set is_active=true where id=$1', [id(2)]);
    assert.equal((await post(input, id(2))).response.status, 200);
  });

  await t.test('native service workflow and reservation ledger are unavailable to browser clients', async () => {
    for (const role of ['anon', 'authenticated']) {
      await assert.rejects(as(id(1), () => rpc('manage_account_request_queue', [id(1), id(201), 'delete_request']), role), /permission denied/);
      await assert.rejects(as(id(1), () => db.query('select * from private.account_credential_operations'), role), /permission denied/);
      await assert.rejects(as(id(1), () => db.query('update account_access_requests set on_hold=false,uses_admin_credentials=false,archived_at=null,archived_by=null where id=$1', [id(201)]), role), /permission denied/);
      await assert.rejects(as(id(1), () => rpc('prepare_admin_credential_operation', [id(1), randomUUID(), randomUUID()]), role), /permission denied/);
    }
    const access = await as(id(5), () => rpc('get_my_account_access'));
    assert.equal(access.identity_supported, true);
    assert.equal(access.admin_credentials_supported, true);
    assert.equal(access.existing_capability, true);
    const calls = (await db.query("select proargnames from pg_proc where proname like '%admin_credential_operation'")).rows;
    assert.ok(!JSON.stringify(calls).includes('p_password\"'), 'no password enters an RPC');
  });
});
