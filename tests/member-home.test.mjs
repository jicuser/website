import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const id = (number) => `10000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
const migration = (name) => new URL(`../supabase/migrations/${name}`, import.meta.url);
const quran = { personal: { activeDays: 30, plans: { 30: [1, 2], 60: [] } } };
const fajr = { version: 1, goal: 7, days: ['2020-01-01'], lessons: ['dawn'] };

// Minimal tables mirror the fields used by the RPC. The actual active_account
// and own_student function bodies are loaded from their foundation migrations.
test('member home RPCs isolate private progress, account activity and linked-family access', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create schema private;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth,private,public to anon,authenticated,service_role;
    create table public.profiles(id uuid primary key,display_name text,is_active boolean not null default true,is_owner boolean not null default false,permissions text[] default '{}',member_kind text default 'member');
    create table private.learning_release(singleton boolean primary key default true,enabled boolean not null default true);
    insert into private.learning_release default values;
    create function private.learning_live() returns boolean language sql stable security definer set search_path='' as $$ select coalesce((select enabled from private.learning_release where singleton),false) $$;
    create table public.learning_students(id uuid primary key,display_name text not null,user_id uuid references public.profiles,guardian_id uuid references public.profiles,archived boolean not null default false);
    create table public.learning_guardians(student_id uuid references public.learning_students,user_id uuid references public.profiles,relationship text default 'Guardian',created_at timestamptz default now(),primary key(student_id,user_id));
    create table public.learning_courses(id uuid primary key,title text not null,department text not null,published boolean default false,archived boolean default false);
    create table public.learning_enrolments(course_id uuid references public.learning_courses,student_id uuid references public.learning_students,active boolean default false,primary key(course_id,student_id));
    create table public.custom_forms(id uuid primary key,title text not null);
    create table public.form_submissions(id uuid primary key default gen_random_uuid(),kind text not null,status text default 'new',created_at timestamptz default now(),submitter_id uuid references public.profiles,custom_form_id uuid references public.custom_forms,payload jsonb default '{}');
    create table public.community_campaigns(id uuid primary key,owner_id uuid references public.profiles,slug text,title text,status text,review_note text);
    create table public.community_invoices(id uuid primary key,member_id uuid references public.profiles,status text,private_note text);
  `);
  const forms = await readFile(migration('20260914040000_website_forms.sql'), 'utf8');
  const learning = await readFile(migration('20261103090000_learning_foundation.sql'), 'utf8');
  await db.exec(forms.match(/create function private\.active_account\b[\s\S]*?\$\$;/i)[0]);
  await db.exec(learning.match(/create function private\.own_student\b[\s\S]*?\$\$;/i)[0]);
  await db.exec(await readFile(migration('20261130035531_member_personal_home.sql'), 'utf8'));

  for (let number = 1; number <= 13; number += 1) {
    await db.query(
      'insert into profiles(id,display_name,is_owner,permissions) values($1,$2,$3,$4)',
      [
        id(number),
        `Member ${number}`,
        number === 4,
        number === 3 ? ['finance', 'learning', 'forms_contact'] : [],
      ],
    );
  }
  await db.query(
    'insert into learning_students(id,display_name,guardian_id,user_id,archived) values($1,$2,$3,$4,false),($5,$6,$7,null,false),($8,$9,$10,null,false),($11,$12,$13,null,true)',
    [
      id(30),
      'Linked child',
      id(5),
      id(7),
      id(31),
      'Second linked child',
      id(5),
      id(32),
      'Unrelated child',
      id(2),
      id(33),
      'Archived child',
      id(5),
    ],
  );
  await db.query('insert into learning_guardians(student_id,user_id) values($1,$2)', [
    id(30),
    id(6),
  ]);
  await db.query(
    "insert into learning_courses(id,title,department,published,archived) values($1,'Active course','madrassah',true,false),($2,'Archived course','madrassah',true,true),($3,'Inactive enrolment','adult',true,false)",
    [id(40), id(41), id(42)],
  );
  await db.query(
    'insert into learning_enrolments(course_id,student_id,active) values($1,$2,true),($3,$2,true),($4,$2,false),($1,$5,true)',
    [id(40), id(30), id(41), id(42), id(32)],
  );

  const run = async (account, sql, values = [], role = 'authenticated') => {
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      account ? id(account) : '',
    ]);
    await db.exec(`set role ${role}`);
    try {
      return (await db.query(sql, values)).rows;
    } finally {
      await db.exec('reset role');
    }
  };
  const call = async (account, name, args = [], role = 'authenticated') =>
    (
      await run(
        account,
        `select public.${name}(${args.map((_, index) => `$${index + 1}`).join(',')}) result`,
        args,
        role,
      )
    )[0].result;
  const read = (account, subject = 'self') => call(account, 'read_member_journey', [subject]);
  const save = (account, section, value, version = 0, subject = 'self') =>
    call(account, 'save_member_journey', [subject, section, JSON.stringify(value), version]);
  const clear = (account, version, subject = 'self') =>
    call(account, 'clear_member_journey', [subject, version]);
  const home = (account) => call(account, 'my_member_home');

  await t.test(
    'anonymous sessions, missing profiles and direct staff/table access fail closed',
    async () => {
      for (const name of ['read_member_journey', 'my_member_home']) {
        await assert.rejects(call(0, name, [], 'anon'), /permission denied/);
        await assert.rejects(call(0, name), /Active account/);
        await assert.rejects(call(999, name), /Active account/);
      }
      for (const account of [1, 3, 4]) {
        await assert.rejects(
          run(account, 'select * from private.member_journeys'),
          /permission denied/,
        );
        await assert.rejects(
          run(account, "insert into private.member_journeys(owner_id,subject) values($1,'self')", [
            id(2),
          ]),
          /permission denied/,
        );
        await assert.rejects(read(account, id(2)), /linked family access/);
      }
      const privileges = (
        await db.query(
          "select has_table_privilege('authenticated','private.member_journeys','SELECT') read,has_table_privilege('authenticated','private.member_journeys','UPDATE') write",
        )
      ).rows[0];
      assert.deepEqual(privileges, { read: false, write: false });
      assert.equal(
        (
          await db.query(
            "select relrowsecurity from pg_class where oid='private.member_journeys'::regclass",
          )
        ).rows[0].relrowsecurity,
        true,
      );
    },
  );

  await t.test(
    'a member saves only their own sections and another member or staff cannot obtain qada',
    async () => {
      assert.deepEqual((await read(1)).data, {});
      const first = await save(1, 'qada', { fajr: 12, dhuhr: 3, witr: 0 });
      assert.equal(first.version, 1);
      const second = await save(
        1,
        'preferences',
        { ageBand: 'adult', ignored: 'not persisted' },
        first.version,
      );
      assert.deepEqual(second.data, {
        qada: { fajr: 12, dhuhr: 3, witr: 0 },
        preferences: { ageBand: 'adult' },
      });
      for (const account of [2, 3, 4, 5]) {
        assert.deepEqual((await read(account)).data, {});
        assert.equal(JSON.stringify(await home(account)).includes('qada'), false);
      }
      assert.deepEqual((await read(1)).data.qada, { fajr: 12, dhuhr: 3, witr: 0 });
    },
  );

  await t.test('stale writes reject instead of replacing a newer section', async () => {
    await assert.rejects(save(1, 'quran', quran, 1), /another window/);
    assert.equal((await read(1)).version, 2);
    assert.equal((await read(1)).data.quran, undefined);
    const latest = await save(1, 'quran', quran, 2);
    assert.equal(latest.version, 3);
    assert.deepEqual(latest.data.qada, { fajr: 12, dhuhr: 3, witr: 0 });
    await assert.rejects(save(1, 'qada', { fajr: 0 }, 2), /another window/);
  });

  await t.test(
    'a child member keeps private Fajr progress without a student record, enrollment or learning release',
    async () => {
      const member = await home(13);
      assert.equal(member.membership_kind, 'member');
      assert.deepEqual(member.family, []);
      assert.deepEqual(member.courses, []);
      assert.equal(
        (
          await db.query('select count(*)::integer count from learning_students where user_id=$1', [
            id(13),
          ])
        ).rows[0].count,
        0,
      );
      await save(13, 'preferences', { ageBand: 'child' });
      await db.exec('update private.learning_release set enabled=false');
      try {
        const written = await save(13, 'fajr', fajr, 1);
        assert.equal(written.subject, 'self');
        assert.equal(written.version, 2);
        assert.deepEqual(written.data.preferences, { ageBand: 'child' });
        assert.deepEqual((await read(13)).data.fajr, fajr);
        assert.deepEqual((await home(13)).courses, []);
        for (const account of [2, 3, 4, 5]) {
          await assert.rejects(read(account, id(13)), /linked family access/);
          await assert.rejects(save(account, 'fajr', fajr, 2, id(13)), /linked family access/);
        }
        assert.deepEqual((await read(13)).data, {
          preferences: { ageBand: 'child' },
          fajr,
        });
      } finally {
        await db.exec('update private.learning_release set enabled=true');
      }
    },
  );

  await t.test(
    'clearing existing and never-saved profiles preserves a version tombstone',
    async () => {
      await assert.rejects(clear(1, 2), /Refresh before clearing/);
      await clear(1, 3);
      const empty = await read(1);
      assert.deepEqual(empty.data, {});
      assert.equal(empty.version, 4);
      await assert.rejects(save(1, 'qada', { fajr: 12 }, 3), /another window/);
      await clear(9, 0);
      assert.equal((await read(9)).version, 1);
      await assert.rejects(save(9, 'qada', { fajr: 8 }, 0), /another window/);
      await assert.rejects(clear(9, null), /Refresh before clearing/);
      await assert.rejects(clear(9, -1), /Refresh before clearing/);
    },
  );

  await t.test(
    'linked student journals are still private to their individual account owner',
    async () => {
      await save(5, 'quran', quran, 0, id(30));
      assert.deepEqual((await read(5, id(30))).data.quran, quran);
      assert.deepEqual((await read(6, id(30))).data, {});
      assert.deepEqual((await read(7, id(30))).data, {});
      await save(6, 'fajr', fajr, 0, id(30));
      assert.equal((await read(5, id(30))).data.fajr, undefined);
      await assert.rejects(read(5, id(32)), /linked family access/);
      await assert.rejects(read(5, id(33)), /linked family access/);
      await assert.rejects(read(3, id(30)), /linked family access/);
      await assert.rejects(read(4, id(30)), /linked family access/);
      await assert.rejects(save(5, 'quran', quran, 0, 'not-a-student'), /linked family access/);
    },
  );

  await t.test(
    'home summaries return only account submissions, current linked courses and non-draft own invoices',
    async () => {
      await db.query("insert into custom_forms(id,title) values($1,'Requested support')", [id(50)]);
      await db.query(
        "insert into form_submissions(kind,status,submitter_id,custom_form_id,payload,created_at) select 'custom','new',$1,$2,'{\"private_answer\":\"DO NOT EXPOSE\"}'::jsonb,now()-n*interval '1 minute' from generate_series(1,60) n",
        [id(1), id(50)],
      );
      await db.query(
        'insert into form_submissions(kind,submitter_id,payload) values(\'contact\',$1,\'{"secret":"OTHER MEMBER"}\')',
        [id(2)],
      );
      await db.query(
        "insert into community_campaigns(id,owner_id,slug,title,status,review_note) values($1,$2,'own','Own fundraiser','pending','STAFF ONLY'),($3,$4,'other','Other fundraiser','published','SECRET')",
        [id(60), id(1), id(61), id(2)],
      );
      await db.query(
        "insert into community_invoices(id,member_id,status,private_note) values($1,$2,'issued','SECRET'),($3,$2,'draft','SECRET'),($4,$2,'paid','SECRET'),($5,$6,'issued','SECRET')",
        [id(70), id(1), id(71), id(72), id(73), id(2)],
      );
      const data = await home(1);
      assert.equal(data.activities.length, 50);
      assert.ok(data.activities.every((item) => item.title === 'Requested support'));
      assert.ok(
        data.activities.every(
          (item) =>
            JSON.stringify(Object.keys(item).sort()) ===
            JSON.stringify(['created_at', 'id', 'kind', 'status', 'title']),
        ),
      );
      assert.equal(data.fundraisers.length, 1);
      assert.equal(data.fundraisers[0].id, id(60));
      assert.equal(data.invoices.count, 2);
      assert.equal(JSON.stringify(data).includes('SECRET'), false);
      assert.equal(JSON.stringify(data).includes('DO NOT EXPOSE'), false);
      assert.equal(JSON.stringify(data).includes('STAFF ONLY'), false);
      const guardian = await home(5);
      assert.deepEqual(guardian.family.map((child) => child.id).sort(), [id(30), id(31)]);
      assert.deepEqual(
        guardian.courses.map((course) => course.id),
        [id(40)],
      );
      assert.deepEqual(guardian.activities, []);
      assert.deepEqual((await home(4)).activities, []);
    },
  );

  await t.test(
    'revoking primary or additional guardian links immediately blocks existing journals',
    async () => {
      await db.query('update learning_students set guardian_id=$1 where id=$2', [id(2), id(30)]);
      await assert.rejects(read(5, id(30)), /linked family access/);
      await assert.rejects(save(5, 'quran', quran, 1, id(30)), /linked family access/);
      await assert.rejects(clear(5, 1, id(30)), /linked family access/);
      await db.query('delete from learning_guardians where student_id=$1 and user_id=$2', [
        id(30),
        id(6),
      ]);
      await assert.rejects(read(6, id(30)), /linked family access/);
      assert.ok(!(await home(5)).family.some((child) => child.id === id(30)));
      assert.deepEqual((await read(2, id(30))).data, {});
      assert.deepEqual((await read(7, id(30))).data, {});
      await db.query('update learning_students set archived=true where id=$1', [id(30)]);
      await assert.rejects(read(2, id(30)), /linked family access/);
      await assert.rejects(read(7, id(30)), /linked family access/);
    },
  );

  await t.test(
    'inactive accounts and a disabled learning release cannot use stale access',
    async () => {
      await db.query('update profiles set is_active=false where id=$1', [id(1)]);
      await assert.rejects(read(1), /Active account/);
      await assert.rejects(home(1), /Active account/);
      await assert.rejects(save(1, 'preferences', { ageBand: 'adult' }, 4), /Active account/);
      await assert.rejects(clear(1, 4), /Active account/);
      await db.exec('update private.learning_release set enabled=false');
      await assert.rejects(read(5, id(31)), /linked family access/);
      assert.deepEqual((await home(5)).family, []);
      assert.deepEqual((await home(5)).courses, []);
      assert.deepEqual((await read(5)).data, {});
      await db.exec('update private.learning_release set enabled=true');
    },
  );

  await t.test(
    'qada and preferences reject invalid shapes, values, private fields and oversize input',
    async () => {
      const accepted = await save(10, 'qada', {
        fajr: 0,
        dhuhr: 100000,
        asr: 9,
        maghrib: 1,
        isha: 2,
        witr: 3,
      });
      assert.equal(accepted.data.qada.dhuhr, 100000);
      for (const bad of [
        { fajr: -1 },
        { fajr: 0.5 },
        { fajr: 100001 },
        { fajr: '1' },
        { fajr: null },
        { secret: 5 },
        [],
      ]) {
        await assert.rejects(save(10, 'qada', bad, 1));
      }
      await assert.rejects(
        save(10, 'preferences', { ageBand: 'exact-date-of-birth' }, 1),
        /age group/,
      );
      await assert.rejects(save(10, 'staffNote', { content: 'secret' }, 1), /personal plan/);
      await assert.rejects(save(10, 'quran', { oversized: 'x'.repeat(66000) }, 1), /personal plan/);
      await assert.rejects(save(10, 'fajr', fajr, -1), /personal plan/);
      assert.equal((await read(10)).version, 1);
    },
  );

  await t.test(
    'reading plans and bookmarks use bounded known fields and valid surah-ayah references',
    async () => {
      const accepted = { ...quran, reader: { savedVerse: { surah: 114, ayah: 6 } } };
      await save(11, 'quran', accepted);
      const invalid = [
        { personal: { activeDays: 999, plans: {} } },
        { personal: { activeDays: '30', plans: {} } },
        { personal: { plans: { 30: [0] } } },
        { personal: { plans: { 30: [31] } } },
        { personal: { plans: { 30: ['1'] } } },
        { personal: { plans: { 30: [null] } } },
        { personal: { plans: { 30: Array(31).fill(1) } } },
        { personal: { plans: { 7: [1] } } },
        { personal: { privateField: 'no' } },
        { 'bad/season': {} },
        JSON.parse('{"__proto__":{}}'),
        Object.fromEntries(Array.from({ length: 41 }, (_, index) => [`season${index}`, {}])),
        { reader: { savedVerse: { surah: 1, ayah: 8 } } },
        { reader: { savedVerse: { surah: 114, ayah: 7 } } },
        { reader: { savedVerse: { surah: '1', ayah: '1' } } },
        { reader: { savedVerse: { surah: 1, ayah: 1, privateNote: 'not a bookmark' } } },
      ];
      for (const bad of invalid)
        await assert.rejects(save(11, 'quran', bad, 1), JSON.stringify(bad).slice(0, 150));
      assert.deepEqual((await read(11)).data.quran, accepted);
      assert.equal((await read(11)).version, 1);
    },
  );

  await t.test(
    'Fajr progress rejects future or impossible dates, unknown lessons and runaway arrays',
    async () => {
      await save(12, 'fajr', fajr);
      const invalid = [
        { ...fajr, version: 2 },
        { ...fajr, goal: 100 },
        { ...fajr, privateNote: 'unrecognised' },
        { ...fajr, days: ['2020-02-30'] },
        { ...fajr, days: ['9999-01-01'] },
        { ...fajr, days: [null] },
        { ...fajr, days: Array(367).fill('2020-01-01') },
        { ...fajr, lessons: ['unknown'] },
        { ...fajr, lessons: ['dawn', 'sunnah', 'dawn'] },
        { ...fajr, lessons: [null] },
      ];
      for (const bad of invalid)
        await assert.rejects(save(12, 'fajr', bad, 1), JSON.stringify(bad).slice(0, 150));
      assert.deepEqual((await read(12)).data.fajr, fajr);
      assert.equal((await read(12)).version, 1);
    },
  );
});
