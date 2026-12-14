import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const draftSQL = new URL('../docs/staging/jic-office-enrolment.sql', import.meta.url);
const request = '41c48fb1-9069-498f-8e66-7eee42f3d6fe';
const account = '95a79678-42f8-4644-b650-2d5c9efe5393';
const digest = 'c0'.repeat(32);
const otherDigest = '01'.repeat(32);

// Exercise the guarded UPDATE on a real PostgreSQL engine, using synthetic
// requests and a minimal auth.users table. No production identity is accessed.
const claim = `
  update private.jic_office_enrolments e
  set claimed_at = clock_timestamp()
  from public.account_access_requests r
  where r.id = e.request_id and r.status = 'approved' and r.auth_user_id = e.account_id
    and e.request_id = $1::uuid and e.credential_digest = decode($2, 'hex')
    and e.claimed_at is null and e.expires_at > clock_timestamp()
  returning e.account_id
`;

async function withFixture(callback, { expires = "now() + interval '5 minutes'" } = {}) {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema private;
      create schema auth;
      create table auth.users (id uuid primary key);
      create table public.account_access_requests (
        id uuid primary key, status text not null, auth_user_id uuid references auth.users (id)
      );
      -- Give the browser roles schema usage so the table itself must deny reads.
      grant usage on schema private to anon, authenticated;
    `);
    await db.exec(await readFile(draftSQL, 'utf8'));
    await db.query('insert into auth.users values ($1)', [account]);
    await db.query("insert into public.account_access_requests values ($1, 'approved', $2)", [
      request,
      account,
    ]);
    await db.query(
      `insert into private.jic_office_enrolments
         (request_id, account_id, credential_digest, issued_at, expires_at)
       values ($1, $2, decode($3, 'hex'), now() - interval '10 minutes', ${expires})`,
      [request, account, digest],
    );
    await callback(db);
  } finally {
    await db.close();
  }
}

test('browser roles can neither read setup records nor mark them as claimed', async () => {
  await withFixture(async (db) => {
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      await assert.rejects(db.query('select * from private.jic_office_enrolments'), {
        code: '42501',
      });
      await assert.rejects(
        db.query('update private.jic_office_enrolments set claimed_at = now()'),
        {
          code: '42501',
        },
      );
      await db.exec('reset role');
    }
  });
});

test('claim needs a matching digest and approved, bound request; the same claim cannot win twice', async () => {
  await withFixture(async (db) => {
    assert.deepEqual((await db.query(claim, [request, otherDigest])).rows, []);
    await db.query("update public.account_access_requests set status = 'pending' where id = $1", [
      request,
    ]);
    assert.deepEqual((await db.query(claim, [request, digest])).rows, []);
    await db.query(
      "update public.account_access_requests set status = 'approved', auth_user_id = null where id = $1",
      [request],
    );
    assert.deepEqual((await db.query(claim, [request, digest])).rows, []);
    await db.query('update public.account_access_requests set auth_user_id = $2 where id = $1', [
      request,
      account,
    ]);
    const [first, second] = await Promise.all([
      db.query(claim, [request, digest]),
      db.query(claim, [request, digest]),
    ]);
    assert.deepEqual([...first.rows, ...second.rows], [{ account_id: account }]);
  });
});

test('an expired office credential cannot be claimed', async () => {
  await withFixture(
    async (db) => assert.deepEqual((await db.query(claim, [request, digest])).rows, []),
    { expires: "now() - interval '1 minute'" },
  );
});
