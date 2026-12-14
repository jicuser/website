import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import {
  attendanceCsv,
  readFajrCheckin,
  readFajrManualCode,
  readFajrPass,
  verifiedMornings,
} from '../src/features/fajr-club/attendanceModel.js';

const id = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const migration = (name) =>
  readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');

test('check-in links require the local Fajr route, a complete session ID and opaque code', () => {
  const code = 'a'.repeat(32);
  assert.deepEqual(readFajrCheckin(`/fajr-club?checkin=${id(1)}&code=${code}`), {
    session: id(1),
    token: code,
  });
  for (const value of [
    `https://evil.test/fajr-club?checkin=${id(1)}&code=${code}`,
    `/admin?checkin=${id(1)}&code=${code}`,
    '/fajr-club?checkin=x&code=y',
    'javascript:alert(1)',
  ])
    assert.equal(readFajrCheckin(value), null);
  assert.equal(readFajrPass(`/admin?attendancePass=${code}`), code);
  assert.equal(readFajrPass('bad'), '');
});

test('attendance badges count verified sessions only, and CSV neutralises spreadsheet formulas', () => {
  const sessions = [
    { id: 'a', season_id: 'winter', date: '2026-12-19' },
    { id: 'b', season_id: 'winter', date: '2026-12-20' },
    { id: 'c', season_id: 'other', date: '2027-01-01' },
  ];
  const attendance = [
    { session_id: 'a', status: 'verified' },
    { session_id: 'a', status: 'verified' },
    { session_id: 'b', status: 'pending' },
    { session_id: 'c', status: 'verified' },
  ];
  assert.equal(verifiedMornings({ sessions, attendance }, 'winter').length, 1);
  assert.match(
    attendanceCsv([
      { display_name: '=HYPERLINK("bad")', date: '2026-12-19', status: 'pending', source: 'self' },
    ]),
    /"'=HYPERLINK/,
  );
});

test('verified Fajr attendance enforces ownership, staff review, expiring codes and duplicate protection', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema private;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth,private,public to anon,authenticated,service_role;
    create table profiles(id uuid primary key,display_name text,is_active boolean default true,is_owner boolean default false,permissions text[] default '{}');
    create table private.account_sections(account_id uuid primary key references profiles,features jsonb default '{}');
    create table learning_students(id uuid primary key,display_name text,user_id uuid references profiles,guardian_id uuid references profiles,archived boolean default false);
    create unique index learning_student_account_unique on learning_students(user_id) where user_id is not null;
    create table learning_guardians(student_id uuid references learning_students,user_id uuid references profiles);
    create function private.learning_live() returns boolean language sql stable as $$select coalesce(nullif(current_setting('test.learning_live',true),''),'true')::boolean$$;
  `);
  const forms = await migration('20260914040000_website_forms.sql');
  const access = await migration('20260912021743_explicit_staff_permissions.sql');
  const learning = await migration('20261103090000_learning_foundation.sql');
  const sections = await migration('20261209204941_account_sections_and_links.sql');
  await db.exec(forms.match(/create function private\.active_account\b[\s\S]*?\$\$;/i)[0]);
  await db.exec(
    access.match(/create or replace function private\.has_permission\b[\s\S]*?\$\$;/i)[0],
  );
  await db.exec(learning.match(/create function private\.own_student\b[\s\S]*?\$\$;/i)[0]);
  await db.exec(
    sections.match(/create function private\.account_feature_enabled\b[\s\S]*?\$\$;/i)[0],
  );
  await db.exec(await migration('20261211232043_fajr_verified_attendance.sql'));
  for (let n = 1; n <= 8; n++)
    await db.query(
      'insert into profiles(id,display_name,is_owner,permissions) values($1,$2,$3,$4)',
      [id(n), `Member ${n}`, n === 1, n === 2 ? ['forms_madrassah'] : n === 3 ? ['content'] : []],
    );
  await db.query(
    'insert into learning_students(id,display_name,user_id,guardian_id) values($1,$2,$3,$4),($5,$6,null,$4)',
    [id(20), 'Linked child', id(5), id(4), id(21), 'Child without login'],
  );
  const dates = (
    await db.query(
      "select (now() at time zone 'Europe/London')::date::text today,((now() at time zone 'Europe/London')::date-1)::text yesterday,((now() at time zone 'Europe/London')::date+1)::text tomorrow,((now() at time zone 'Europe/London')::date+7)::text end_date",
    )
  ).rows[0];
  const run = async (account, sql, args = [], role = 'authenticated') => {
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      account ? id(account) : '',
    ]);
    await db.exec(`set role ${role}`);
    try {
      return (await db.query(sql, args)).rows;
    } finally {
      await db.exec('reset role');
    }
  };
  const call = async (account, name, args = [], role = 'authenticated') =>
    (
      await run(
        account,
        `select public.${name}(${args.map((_, i) => `$${i + 1}`).join(',')}) result`,
        args,
        role,
      )
    )[0].result;
  const read = (account, subject = 'self') => call(account, 'read_fajr_attendance', [subject]);
  const submit = (account, session, subject = 'self', token = null) =>
    call(account, 'record_fajr_attendance', [session, subject, token]);

  await t.test(
    'anonymous, inactive, unrelated and content-only accounts cannot access or administer records',
    async () => {
      await assert.rejects(call(0, 'read_fajr_attendance', [], 'anon'), /permission denied/);
      await assert.rejects(read(0), /access required/);
      await assert.rejects(read(8, id(20)), /Linked child access required/);
      await assert.rejects(call(3, 'manage_fajr_attendance'), /staff access required/);
      for (const n of [1, 2, 4, 5])
        await assert.rejects(run(n, 'select * from private.fajr_attendance'), /permission denied/);
      await db.query('update profiles set is_active=false where id=$1', [id(8)]);
      await assert.rejects(read(8), /access required/);
      await db.query('update profiles set is_active=true where id=$1', [id(8)]);
      const security = (
        await db.query(
          "select bool_and(relrowsecurity) secured from pg_class where oid in ('private.fajr_attendance'::regclass,'private.fajr_passes'::regclass,'private.fajr_sessions'::regclass,'private.fajr_seasons'::regclass)",
        )
      ).rows[0];
      assert.equal(security.secured, true);
    },
  );
  const season = await call(2, 'manage_fajr_season', [
    'Club test',
    dates.yesterday,
    dates.end_date,
    'Confirmed arrangements',
  ]);
  const todaySession = await call(2, 'schedule_fajr_session', [season, dates.today]);
  const yesterdaySession = await call(2, 'schedule_fajr_session', [season, dates.yesterday]);
  const futureSession = await call(2, 'schedule_fajr_session', [season, dates.tomorrow]);

  await t.test(
    'seasons cannot overlap and future club mornings cannot be checked in or self-recorded',
    async () => {
      await assert.rejects(
        call(2, 'manage_fajr_season', ['Overlap', dates.today, dates.end_date, '']),
        /overlap/,
      );
      assert.equal(await call(2, 'schedule_fajr_session', [season, dates.today]), todaySession);
      await assert.rejects(
        call(2, 'open_fajr_session', [futureSession, 60]),
        /day of the club morning/,
      );
      await assert.rejects(submit(5, futureSession), /last 31 days/);
      await assert.rejects(submit(5, id(999)), /unavailable/);
    },
  );
  const qr = await call(2, 'open_fajr_session', [todaySession, 60]);

  await t.test(
    'a child and guardian share one canonical attendance record; a duplicate cannot earn another badge',
    async () => {
      const first = await submit(4, todaySession, id(20), qr.token);
      const second = await submit(5, todaySession, 'self', qr.token);
      assert.equal(first.status, 'verified');
      assert.equal(second.id, first.id);
      assert.equal((await read(5)).attendance.length, 1);
      assert.equal((await read(4, id(20))).attendance[0].id, first.id);
      assert.equal((await read(4)).attendance.length, 0);
      assert.equal((await read(8)).attendance.length, 0);
      const text = JSON.stringify(await read(5));
      assert.equal(text.includes(qr.token), false);
      assert.equal(text.includes('token_digest'), false);
      assert.equal(text.includes('Member 8'), false);
    },
  );

  await t.test(
    'self-reports wait for review, staff rejection survives QR replay and stale reviews fail',
    async () => {
      const pending = await submit(6, todaySession);
      assert.equal(pending.status, 'pending');
      const rejected = await call(2, 'review_fajr_attendance', [
        pending.id,
        'rejected',
        pending.version,
      ]);
      const replay = await submit(6, todaySession, 'self', qr.token);
      assert.equal(replay.status, 'rejected');
      await assert.rejects(
        call(2, 'review_fajr_attendance', [pending.id, 'verified', pending.version]),
        /changed/,
      );
      const approved = await call(2, 'review_fajr_attendance', [
        pending.id,
        'verified',
        rejected.version,
      ]);
      assert.equal(approved.status, 'verified');
      const lastMorning = await submit(5, yesterdaySession);
      assert.equal(lastMorning.status, 'pending');
      await assert.rejects(
        call(5, 'review_fajr_attendance', [lastMorning.id, 'verified', 1]),
        /staff access required/,
      );
    },
  );

  await t.test('rotating or closing a masjid code invalidates previous links', async () => {
    const next = await call(2, 'refresh_fajr_checkin_code', [todaySession]);
    assert.notEqual(next.token, qr.token);
    await assert.rejects(submit(7, todaySession, 'self', qr.token), /expired/);
    await db.query(
      "update private.fajr_sessions set token_expires_at=now()-interval '1 minute' where id=$1",
      [todaySession],
    );
    await assert.rejects(submit(7, todaySession, 'self', next.token), /expired/);
    await call(2, 'close_fajr_session', [todaySession]);
    await assert.rejects(call(2, 'refresh_fajr_checkin_code', [todaySession]), /closed/);
    await assert.rejects(submit(7, todaySession, 'self', next.token), /expired/);
  });

  await t.test(
    'staff can check an expiring one-use personal pass, with live guardian and account access',
    async () => {
      await call(2, 'open_fajr_session', [todaySession, 60]);
      const pass = await call(7, 'issue_fajr_pass');
      await assert.rejects(
        call(3, 'checkin_fajr_pass', [todaySession, pass.token]),
        /staff access required/,
      );
      const checked = await call(2, 'checkin_fajr_pass', [todaySession, pass.token]);
      assert.equal(checked.status, 'verified');
      assert.equal((await read(7)).attendance.length, 1);
      await assert.rejects(call(2, 'checkin_fajr_pass', [todaySession, pass.token]), /expired/);
      const guardianPass = await call(4, 'issue_fajr_pass', [id(21)]);
      await db.query('update learning_students set guardian_id=$1 where id=$2', [id(8), id(21)]);
      await assert.rejects(
        call(2, 'checkin_fajr_pass', [todaySession, guardianPass.token]),
        /no longer available/,
      );
      const expired = await call(8, 'issue_fajr_pass');
      await db.query(
        "update private.fajr_passes set expires_at=now()-interval '1 minute' where account_id=$1",
        [id(8)],
      );
      await assert.rejects(call(2, 'checkin_fajr_pass', [todaySession, expired.token]), /expired/);
    },
  );

  await t.test(
    'linking and unlinking a pupil login preserves one identity, merges duplicates conservatively and invalidates passes',
    async () => {
      await db.query('insert into learning_students(id,display_name,guardian_id) values($1,$2,$3)', [id(22), 'New child account', id(4)]);
      const liveCode = await call(2, 'refresh_fajr_checkin_code', [todaySession]);
      await submit(8, todaySession);
      const pupilToday = await submit(4, todaySession, id(22), liveCode.token);
      const pupilYesterday = await submit(4, yesterdaySession, id(22));
      await call(2, 'review_fajr_attendance', [pupilYesterday.id, 'rejected', pupilYesterday.version]);
      const ownYesterday = await submit(8, yesterdaySession);
      await call(2, 'review_fajr_attendance', [ownYesterday.id, 'verified', ownYesterday.version]);
      const oldGuardianPass = await call(4, 'issue_fajr_pass', [id(22)]);
      const oldOwnPass = await call(8, 'issue_fajr_pass');
      await db.query('update learning_students set user_id=$1 where id=$2', [id(8), id(22)]);
      const own = await read(8);
      const guardian = await read(4, id(22));
      assert.equal(own.attendance.length, 2);
      assert.deepEqual(own.attendance, guardian.attendance);
      assert.equal(own.attendance.find((row) => row.session_id === todaySession).id, pupilToday.id);
      assert.equal(own.attendance.find((row) => row.session_id === todaySession).status, 'verified');
      assert.equal(own.attendance.find((row) => row.session_id === yesterdaySession).status, 'rejected');
      assert.equal((await submit(8, todaySession, 'self', liveCode.token)).id, pupilToday.id);
      for (const pass of [oldGuardianPass, oldOwnPass]) await assert.rejects(call(2, 'checkin_fajr_pass', [todaySession, pass.token]), /expired/);
      const beforeUnlink = await call(8, 'issue_fajr_pass');
      await db.query('update learning_students set user_id=null where id=$1', [id(22)]);
      assert.equal((await read(8)).attendance.length, 0);
      assert.equal((await read(4, id(22))).attendance.length, 2);
      await assert.rejects(call(2, 'checkin_fajr_pass', [todaySession, beforeUnlink.token]), /expired/);
      await db.query('update learning_students set user_id=$1 where id=$2', [id(8), id(22)]);
      assert.equal((await read(8)).attendance.length, 2);
    },
  );

  await t.test('personal Fajr membership survives the separate learning release and pupil archive state', async () => {
    await db.exec("select set_config('test.learning_live','false',false)");
    assert.equal((await read(8)).attendance.length, 2);
    await assert.rejects(read(4, id(22)), /Linked child access/);
    const pass = await call(8, 'issue_fajr_pass');
    assert.equal((await call(2, 'checkin_fajr_pass', [todaySession, pass.token])).status, 'verified');
    await db.exec("select set_config('test.learning_live','true',false)");
    await db.query('update learning_students set archived=true where id=$1', [id(22)]);
    assert.equal((await read(8)).attendance.length, 2);
    await assert.rejects(read(4, id(22)), /Linked child access/);
    await db.query('update learning_students set archived=false where id=$1', [id(22)]);
  });

  await t.test('season edits reject stale versions and dates that would exclude a scheduled morning', async () => {
    await assert.rejects(call(2, 'update_fajr_season', [season, 'Changed', dates.yesterday, dates.end_date, '', true, 0]), /changed/);
    await assert.rejects(call(2, 'update_fajr_season', [season, 'Changed', dates.today, dates.end_date, '', true, 1]), /within the attendance season/);
    await call(2, 'update_fajr_season', [season, 'Confirmed club season', dates.yesterday, dates.end_date, 'Staff confirm prize arrangements.', true, 1]);
    assert.equal((await read(8)).seasons[0].title, 'Confirmed club season');
    await assert.rejects(call(2, 'update_fajr_season', [season, 'Stale', dates.yesterday, dates.end_date, '', true, 1]), /changed/);
  });

  await t.test(
    'disabled Fajr access narrows both own and guardian views and revoked staff permissions act immediately',
    async () => {
      await db.query(
        'insert into private.account_sections(account_id,features) values($1,\'{"personal.fajr":false}\')',
        [id(5)],
      );
      await assert.rejects(read(5), /access required/);
      await assert.rejects(read(4, id(20)), /unavailable/);
      await db.query("update profiles set permissions='{}' where id=$1", [id(2)]);
      await assert.rejects(call(2, 'manage_fajr_attendance'), /staff access required/);
      assert.equal((await call(1, 'manage_fajr_attendance')).attendance.length, 6);
    },
  );

  await t.test('optional account-sections rollout is compatible only when genuinely absent, and partial rollout fails closed', async () => {
    await db.exec('drop function private.account_feature_enabled(text,uuid)');
    await assert.rejects(read(8), /access required/);
    await db.exec('drop table private.account_sections');
    assert.equal((await read(8)).attendance.length, 2);
    const pass = await call(8, 'issue_fajr_pass');
    assert.equal((await call(1, 'checkin_fajr_pass', [todaySession, pass.token])).status, 'verified');
    assert.equal((await submit(7, yesterdaySession)).status, 'pending');
    await db.query('update profiles set is_active=false where id=$1', [id(8)]);
    await assert.rejects(read(8), /access required/);
    await assert.rejects(submit(8, yesterdaySession), /access required/);
  });
});

test('manual Fajr code resolves only to an unambiguous open morning in the chosen season', () => {
  const today = '2026-12-19';
  const token = 'abcdef0123456789'.repeat(2);
  const row = {id: id(1), season_id: 'winter', date: today, open: true};
  const grouped = token.toUpperCase().match(/.{8}/g).join(' ');
  assert.deepEqual(readFajrManualCode(grouped, [row], today, 'winter'), {session: id(1), token});
  assert.equal(readFajrManualCode('123456', [row], today, 'winter'), null);
  assert.equal(readFajrManualCode(token, [{...row, open: false}], today, 'winter'), null);
  assert.equal(readFajrManualCode(token, [row], '2026-12-20', 'winter'), null);
  assert.equal(readFajrManualCode(token, [row], today, 'other'), null);
  assert.equal(readFajrManualCode(token, [row, {...row, id: id(2)}], today, 'winter'), null);
  assert.equal(readFajrPass(grouped), token);
});
