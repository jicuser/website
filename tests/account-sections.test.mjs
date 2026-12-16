import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { formsDatabase, id } from './helpers/formsDatabase.mjs';
import {
  ACCOUNT_SECTIONS,
  ACCOUNT_FEATURE_KEYS,
  accountFeatureEnabled,
  accountSectionEnabled,
  validAccountFeatures,
} from '../src/features/access/accountSections.js';

const migration = (name) =>
  readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');
const accessMigration = '20261209204941_account_sections_and_links.sql';
const certificates = () =>
  readFile(new URL('../supabase/features/certificates.sql', import.meta.url), 'utf8');

async function database(certificateOrder) {
  const fixture = await formsDatabase();
  const { db } = fixture;
  await db.exec(`create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    alter table profiles add column updated_at timestamptz default now();`);
  const staff = await migration('20260912021743_explicit_staff_permissions.sql');
  await db.exec(
    staff.slice(
      staff.indexOf('create function public.manage_staff_access'),
      staff.indexOf('drop function if exists public.has_role'),
    ),
  );
  for (const file of [
    '20260927090000_fix_form_notification_visibility.sql',
    '20261017225316_community_operations.sql',
    '20261023193349_unified_form_workflow.sql',
  ])
    await db.exec(await migration(file));
  await db.exec(`create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant select,insert,delete on storage.objects to authenticated;`);
  for (const file of [
    '20261103090000_learning_foundation.sql',
    '20261103091000_learning_admissions.sql',
    '20261130035531_member_personal_home.sql',
  ])
    await db.exec(await migration(file));
  if (certificateOrder === 'before') await db.exec(await certificates());
  await db.exec(await migration(accessMigration));
  if (certificateOrder === 'after') await db.exec(await certificates());
  await db.exec(`insert into profiles(id,display_name,permissions,staff_kinds) values
    ('${id(7)}','Teacher','{}','{teacher}'),('${id(8)}','Parent','{}','{}'),
    ('${id(9)}','Pupil account','{}','{}'),('${id(10)}','Finance','{finance}','{treasurer}'),
    ('${id(11)}','Account manager','{users,content}','{office}'),
    ('${id(12)}','Second parent','{}','{}'),('${id(13)}','Fundraising','{fundraising}','{}'),
    ('${id(14)}','Certificate issuer','{certificates}','{}');
    update private.learning_release set enabled=true;`);
  return fixture;
}

test('account sections use sparse restrictions and parent switches override enabled children', () => {
  assert.equal(new Set(ACCOUNT_FEATURE_KEYS).size, ACCOUNT_FEATURE_KEYS.length);
  for (const key of ACCOUNT_FEATURE_KEYS) assert.equal(accountFeatureEnabled({}, key), true);
  assert.equal(
    accountFeatureEnabled({ personal: false, 'personal.qada': true }, 'personal.qada'),
    false,
  );
  assert.equal(accountFeatureEnabled({ 'personal.qada': false }, 'personal.quran'), true);
  assert.equal(accountFeatureEnabled({}, 'not.a.feature'), false);
  assert.equal(accountSectionEnabled({ personal: false }, 'personal'), false);
  assert.equal(
    accountSectionEnabled(
      Object.fromEntries(ACCOUNT_SECTIONS[0].features.map(({ key }) => [key, false])),
      'personal',
    ),
    false,
  );
  for (const value of [null, [], true, { 'personal.qada': 'false' }, { owner: true }])
    assert.equal(validAccountFeatures(value), false);
  assert.equal(validAccountFeatures({ personal: false, 'personal.quran': true }), true);
});

test('admin saved hub visibility is additive and leaves grants unchanged', async (t) => {
  const { db, as, rpc } = await database();
  t.after(() => db.close());
  await db.exec(await migration('20261213124000_account_hub_visibility.sql'));
  const read = await as(id(1), () => rpc('get_account_access', [id(10)]));
  assert.equal(read.hub_visibility_supported, true);
  await as(id(1), () =>
    rpc('save_account_access', [id(10), '{"hubs.committee":false}', read.version]),
  );
  const stored = await as(id(10), () => rpc('get_my_account_access', []));
  assert.deepEqual(stored.features, { 'hubs.committee': false });
  const profile = await db.query('select staff_kinds, permissions from profiles where id=$1', [
    id(10),
  ]);
  assert.deepEqual(profile.rows, [{ staff_kinds: ['treasurer'], permissions: ['finance'] }]);
  await assert.rejects(
    as(id(8), () => rpc('save_account_access', [id(10), '{"hubs.staff":true}', stored.version])),
    /permission/,
  );
  await assert.rejects(
    as(id(1), () => rpc('save_account_access', [id(10), '{"hubs.owner":true}', stored.version])),
    /recognised/,
  );
});

test('account section RPCs and linked accounts enforce delegated permissions and private data ownership', async (t) => {
  const { db, as, rpc } = await database();
  t.after(() => db.close());
  const call = (user, name, args = []) => as(id(user), () => rpc(name, args));
  const access = (user) => call(1, 'get_account_access', [id(user)]);
  const set = async (user, features, actor = 1) => {
    const current = await call(actor, 'get_account_access', [id(user)]);
    return call(actor, 'save_account_access', [
      id(user),
      JSON.stringify(features),
      current.version,
    ]);
  };
  const count = async (user, table) =>
    Number((await as(id(user), () => db.query(`select count(*) n from ${table}`))).rows[0].n);
  const journal = (user, subject = 'self') => call(user, 'read_member_journey', [subject]);
  const saveJournal = (user, section, value, version = 0, subject = 'self') =>
    call(user, 'save_member_journey', [subject, section, JSON.stringify(value), version]);

  await t.test(
    'defaults do not create rows, grant roles or expose configuration to ordinary accounts',
    async () => {
      const empty = await call(8, 'get_my_account_access');
      assert.deepEqual(empty, {
        features: {},
        version: 0,
        links: [],
        student_links: [],
        can_manage_learning_links: false,
        can_teach: false,
      });
      assert.equal(
        (await db.query('select count(*) n from private.account_sections')).rows[0].n,
        0,
      );
      await assert.rejects(call(8, 'get_account_access', [id(9)]), /permission/);
      await assert.rejects(call(8, 'save_account_access', [id(9), '{}', 0]), /permission/);
      await as(
        null,
        () => assert.rejects(rpc('get_my_account_access'), /permission denied/),
        'anon',
      );
      for (const table of ['private.account_sections', 'private.account_links']) {
        await as(id(1), () =>
          assert.rejects(db.query(`select * from ${table}`), /permission denied/),
        );
        await as(id(8), () =>
          assert.rejects(db.query(`select * from ${table}`), /permission denied/),
        );
      }
      await assert.rejects(call(11, 'get_account_access', [id(10)]), /permission/);
      await assert.rejects(
        call(11, 'save_account_access', [id(10), '{}', 0]),
        /within your permissions/,
      );
      await assert.rejects(call(11, 'save_account_access', [id(11), '{}', 0]), /protected/);
      await assert.rejects(call(1, 'save_account_access', [id(1), '{}', 0]), /protected/);
      assert.equal((await call(11, 'get_account_access', [id(6)])).version, 0);
    },
  );

  await t.test(
    'feature validation, delegation, optimistic versions and audit are enforced in SQL',
    async () => {
      for (const value of [
        null,
        'null',
        '[]',
        'true',
        '{"personal":"false"}',
        '{"owner":true}',
        '{"personal":null}',
      ]) {
        await assert.rejects(
          call(1, 'save_account_access', [id(8), value, 0]),
          /recognised account sections/,
        );
      }
      const first = await set(8, { personal: false, 'personal.qada': true }, 11);
      assert.equal(first.version, 1);
      assert.equal(
        await as(id(8), () => rpc('private.account_feature_enabled', ['personal.qada'])),
        false,
      );
      assert.equal(
        await as(id(8), () => rpc('private.account_feature_enabled', ['finance.invoices'])),
        true,
      );
      await assert.rejects(call(11, 'save_account_access', [id(8), '{}', 0]), /another window/);
      assert.deepEqual((await access(8)).features, first.features);
      const unchanged = (
        await db.query('select permissions,staff_kinds from profiles where id=$1', [id(8)])
      ).rows[0];
      assert.deepEqual(unchanged, { permissions: [], staff_kinds: [] });
      const audit = (
        await db.query(
          "select actor_id,old_data,new_data from audit_log where table_name='account_sections' and record_id=$1",
          [id(8)],
        )
      ).rows;
      assert.equal(audit.length, 1);
      assert.equal(audit[0].actor_id, id(11));
      assert.deepEqual(audit[0].new_data, first.features);
      await db.query('update profiles set is_active=false where id=$1', [id(11)]);
      await assert.rejects(call(11, 'get_account_access', [id(8)]), /permission/);
      await assert.rejects(call(11, 'save_account_access', [id(8), '{}', 1]), /permission/);
      await db.query('update profiles set is_active=true where id=$1', [id(11)]);
      await set(8, {});
    },
  );

  await t.test(
    'restricted journeys filter every returned snapshot while retaining data and ownership',
    async () => {
      await saveJournal(8, 'qada', { fajr: 9 });
      await saveJournal(8, 'quran', { reader: { savedVerse: { surah: 1, ayah: 2 } } }, 1);
      await set(8, { 'personal.qada': false });
      assert.equal((await journal(8)).data.qada, undefined);
      assert.equal((await journal(8)).data.quran.reader.savedVerse.ayah, 2);
      await assert.rejects(saveJournal(8, 'qada', { fajr: 0 }, 2), /section is disabled/);
      assert.equal(
        (await saveJournal(8, 'preferences', { ageBand: 'adult' }, 2)).data.qada,
        undefined,
      );
      await as(id(8), () =>
        assert.rejects(
          rpc('private.read_member_journey_before_sections', ['self']),
          /permission denied/,
        ),
      );
      assert.deepEqual((await journal(12)).data, {});
      await set(8, { personal: false });
      assert.deepEqual((await journal(8)).data, { preferences: { ageBand: 'adult' } });
      await set(8, {});
      assert.deepEqual((await journal(8)).data.qada, { fajr: 9 });
    },
  );

  await t.test('private helper privileges remain scoped after replacement', async () => {
    for (const signature of [
      'private.read_custom_submission(uuid,uuid)',
      'private.read_task(uuid,uuid)',
      'private.read_fee(uuid,uuid)',
      'private.read_student(uuid)',
      'private.can_read_course_file(text)',
      'private.request_learning_meeting(uuid,uuid,text,timestamp with time zone)',
      'private.set_learning_plan_complete(uuid,boolean)',
    ]) {
      const privileges = (
        await db.query(
          `select has_function_privilege('authenticated',$1,'EXECUTE') member,
        has_function_privilege('anon',$1,'EXECUTE') anonymous`,
          [signature],
        )
      ).rows[0];
      assert.deepEqual(privileges, { member: true, anonymous: false }, signature);
    }
    for (const signature of [
      'private.account_settings_snapshot(uuid,boolean)',
      'private.lock_account_settings(uuid)',
      'private.my_member_home_before_sections()',
      'private.version_learning_account_links()',
    ]) {
      assert.equal(
        (
          await db.query("select has_function_privilege('authenticated',$1,'EXECUTE') allowed", [
            signature,
          ])
        ).rows[0].allowed,
        false,
      );
    }
  });

  await t.test(
    'generic connections are reciprocal name-only links, never record access',
    async () => {
      await assert.rejects(
        call(1, 'link_account', [id(8), id(8), 'family', (await access(8)).version]),
        /different accounts/,
      );
      await assert.rejects(
        call(1, 'link_account', [id(8), id(1), 'parent', (await access(8)).version]),
        /protected/,
      );
      await assert.rejects(
        call(11, 'link_account', [id(8), id(10), 'family', (await access(8)).version]),
        /within your permissions/,
      );
      const before = await access(8);
      const otherBefore = await access(12);
      const connected = await call(1, 'link_account', [id(8), id(12), 'parent', before.version]);
      assert.equal(connected.version, before.version + 1);
      assert.equal(connected.links.length, 1);
      assert.deepEqual(
        Object.keys(connected.links[0]).sort(),
        ['id', 'account_id', 'display_name', 'relationship'].sort(),
      );
      assert.equal(connected.links[0].relationship, 'parent');
      assert.equal(connected.links[0].account_id, id(12));
      const reciprocal = await call(12, 'get_my_account_access');
      assert.equal(reciprocal.version, otherBefore.version + 1);
      assert.equal(reciprocal.links[0].relationship, 'child');
      assert.deepEqual((await journal(12)).data, {});
      await assert.rejects(
        call(1, 'link_account', [id(12), id(8), 'child', reciprocal.version]),
        /already connected/,
      );
      await assert.rejects(
        call(1, 'unlink_account', [id(8), connected.links[0].id, before.version]),
        /another window/,
      );
      assert.equal((await access(8)).links.length, 1);
      const removed = await call(1, 'unlink_account', [
        id(8),
        connected.links[0].id,
        connected.version,
      ]);
      assert.deepEqual(removed.links, []);
      assert.deepEqual((await access(12)).links, []);
      await assert.rejects(
        call(1, 'unlink_account', [id(8), connected.links[0].id, removed.version]),
        /no longer available/,
      );
    },
  );

  await as(id(1), () =>
    db.exec(`insert into learning_courses(id,title,department) values('${id(20)}','Madrasah class','madrassah');
    insert into learning_staff(course_id,user_id) values('${id(20)}','${id(7)}');
    insert into learning_students(id,display_name,user_id,guardian_id) values('${id(30)}','Linked pupil','${id(9)}','${id(8)}');`),
  );
  await db.exec(`insert into learning_enrolments(course_id,student_id,active) values('${id(20)}','${id(30)}',true);
    insert into learning_sessions(id,course_id,starts_at,title) values('${id(40)}','${id(20)}','2026-01-01 10:00:00+00','Lesson');
    insert into learning_attendance(session_id,student_id,status,marked_by) values('${id(40)}','${id(30)}','present','${id(7)}');
    insert into learning_records(id,course_id,student_id,kind,title,published,created_by) values('${id(41)}','${id(20)}','${id(30)}','plan','Reading plan',true,'${id(7)}');
    insert into learning_resources(id,course_id,title,url,published,created_by) values('${id(42)}','${id(20)}','Class resource','https://example.org/class',true,'${id(7)}');
    insert into learning_meetings(id,course_id,student_id,requested_by) values('${id(43)}','${id(20)}','${id(30)}','${id(8)}');
    insert into fee_requests(id,student_id,course_id,title,amount_minor,created_by,idempotency_key) values('${id(44)}','${id(30)}','${id(20)}','Class fee',2000,'${id(1)}','${id(144)}');`);

  await t.test(
    'only learning owners can add explicit guardians and primary/student connections stay protected',
    async () => {
      assert.equal((await access(8)).student_links[0].kind, 'primary_guardian');
      assert.equal((await access(8)).student_links[0].removable, false);
      assert.equal((await access(9)).student_links[0].kind, 'student');
      assert.equal((await access(9)).student_links[0].removable, false);
      assert.deepEqual(await call(1, 'list_account_link_students', ['Linked']), [
        { id: id(30), display_name: 'Linked pupil' },
      ]);
      await assert.rejects(call(11, 'list_account_link_students'), /Learning management/);
      await assert.rejects(
        call(11, 'link_account_student', [id(12), id(30), 'Guardian', (await access(12)).version]),
        /Learning management/,
      );
      assert.equal(await count(12, 'learning_records'), 0);
      const generic = await call(1, 'link_account', [
        id(12),
        id(8),
        'spouse',
        (await access(12)).version,
      ]);
      assert.equal(await count(12, 'learning_records'), 0);
      const guardian = await call(1, 'link_account_student', [
        id(12),
        id(30),
        'Additional parent',
        generic.version,
      ]);
      assert.equal(guardian.student_links[0].kind, 'guardian');
      assert.equal(guardian.student_links[0].removable, true);
      assert.equal(await count(12, 'learning_records'), 1);
      await saveJournal(8, 'qada', { fajr: 5 }, 0, id(30));
      assert.deepEqual((await journal(12, id(30))).data, {});
      await assert.rejects(
        call(1, 'unlink_account_student', [id(8), id(30), (await access(8)).version]),
        /primary or student/,
      );
      await assert.rejects(
        call(1, 'unlink_account_student', [id(9), id(30), (await access(9)).version]),
        /primary or student/,
      );
      await assert.rejects(
        call(1, 'unlink_account_student', [id(12), id(30), generic.version]),
        /another window/,
      );
      const removed = await call(1, 'unlink_account_student', [id(12), id(30), guardian.version]);
      assert.deepEqual(removed.student_links, []);
      assert.equal(await count(12, 'learning_records'), 0);
      await assert.rejects(journal(12, id(30)), /linked family access/);
      await as(id(1), () =>
        db.exec(`insert into learning_guardians(student_id,user_id,relationship)
      values('${id(30)}','${id(12)}','Guardian from pupil editor')`),
      );
      const oldEditor = await access(12);
      await as(id(1), () =>
        db.exec(`delete from learning_guardians where student_id='${id(30)}' and user_id='${id(12)}';
      insert into learning_guardians(student_id,user_id,relationship) values('${id(30)}','${id(12)}','New verified guardian link');`),
      );
      await assert.rejects(
        call(1, 'unlink_account_student', [id(12), id(30), oldEditor.version]),
        /another window/,
      );
      assert.equal((await access(12)).student_links[0].relationship, 'New verified guardian link');
      await call(1, 'unlink_account_student', [id(12), id(30), (await access(12)).version]);
      const actions = (
        await db.query(
          "select action from learning_audit where entity_table='learning_guardians' and actor_id=$1",
          [id(1)],
        )
      ).rows.map((row) => row.action);
      assert.ok(actions.includes('INSERT') && actions.includes('DELETE'));
    },
  );

  await t.test(
    'learning leaves restrict direct reads and writes while teacher management remains scoped',
    async () => {
      await set(8, {
        'learning.attendance': false,
        'learning.records': false,
        'learning.meetings': false,
        'learning.resources': false,
      });
      for (const table of [
        'learning_attendance',
        'learning_records',
        'learning_meetings',
        'learning_resources',
      ])
        assert.equal(await count(8, table), 0, table);
      assert.equal(await count(8, 'learning_courses'), 1);
      await assert.rejects(call(8, 'set_learning_plan_complete', [id(41), true]), /Learning plan/);
      await assert.rejects(
        call(8, 'request_learning_meeting', [id(30), id(20), 'Meeting', null]),
        /Student meeting/,
      );
      await assert.rejects(
        call(8, 'submit_student_contribution', [
          id(30),
          id(20),
          'Reflection',
          'Student text',
          'reflection',
        ]),
        /Student work/,
      );
      await set(7, { learning: false, finance: false });
      for (const table of [
        'learning_courses',
        'learning_students',
        'learning_attendance',
        'learning_records',
        'learning_meetings',
        'learning_resources',
      ])
        assert.equal(await count(7, table), 1, `teacher ${table}`);
      await call(7, 'set_learning_plan_complete', [id(41), true]);
      await call(7, 'request_learning_meeting', [id(30), id(20), 'Teacher meeting', null]);
      await set(8, {
        'learning.classes': false,
        'learning.records': false,
        'learning.meetings': false,
        'learning.resources': false,
        finance: false,
      });
      assert.equal(await count(8, 'learning_attendance'), 1);
      assert.equal(await count(8, 'learning_sessions'), 1);
      assert.equal(await count(8, 'learning_courses'), 1);
      await set(8, { learning: false, finance: false });
      for (const table of [
        'learning_courses',
        'learning_students',
        'learning_enrolments',
        'learning_sessions',
        'learning_attendance',
        'learning_records',
        'learning_meetings',
        'learning_resources',
      ])
        assert.equal(await count(8, table), 0, `fully disabled ${table}`);
      assert.deepEqual((await call(8, 'my_member_home')).family, []);
      assert.deepEqual((await call(8, 'my_member_home')).courses, []);
      assert.deepEqual((await call(8, 'get_my_account_access')).student_links, []);
      await set(8, { learning: false });
      assert.equal(await count(8, 'learning_students'), 1, 'fee context survives independently');
      assert.equal((await call(8, 'list_fee_requests')).total, 1);
      assert.equal(await count(8, 'learning_records'), 0);
      await set(8, {});
    },
  );

  await t.test(
    'teaching navigation follows active assignments independently of personal section switches',
    async () => {
      // The teacher's personal learning and finance switches are already off.
      assert.equal((await call(7, 'get_my_account_access')).can_teach, true);
      assert.equal((await call(1, 'get_my_account_access')).can_teach, true);
      assert.equal((await call(8, 'get_my_account_access')).can_teach, false);
      await db.query("update profiles set staff_kinds='{teacher}' where id=$1", [id(4)]);
      assert.equal((await call(4, 'get_my_account_access')).can_teach, false);
      await as(id(1), () =>
        db.query(
          "insert into learning_department_heads(department,user_id) values('madrassah',$1)",
          [id(6)],
        ),
      );
      await set(6, { learning: false, finance: false });
      assert.equal((await call(6, 'get_my_account_access')).can_teach, true);
      await db.query('update profiles set is_active=false where id=$1', [id(7)]);
      assert.equal((await access(7)).can_teach, false);
      await db.query('update profiles set is_active=true where id=$1', [id(7)]);
      await db.exec('update private.learning_release set enabled=false');
      assert.equal((await call(7, 'get_my_account_access')).can_teach, false);
      assert.equal((await call(1, 'get_my_account_access')).can_teach, false);
      await db.exec('update private.learning_release set enabled=true');
    },
  );

  await t.test('resource files obey the same restriction as their classroom entries', async () => {
    const path = `${id(20)}/${id(7)}/abcdefghijklmnop`;
    await db.query('update learning_resources set url=null,object_path=$1 where id=$2', [
      path,
      id(42),
    ]);
    await db.query("insert into storage.objects(bucket_id,name) values('course-resources',$1)", [
      path,
    ]);
    assert.equal(await as(id(8), () => rpc('private.can_read_course_file', [path])), true);
    await set(8, { 'learning.resources': false });
    assert.equal(await as(id(8), () => rpc('private.can_read_course_file', [path])), false);
    assert.equal(await as(id(7), () => rpc('private.can_read_course_file', [path])), true);
    await set(8, {});
  });

  await t.test(
    'invoice and fee restrictions reach direct tables and security-definer summaries',
    async () => {
      await db.exec(`insert into community_invoices(id,kind,recipient_name,recipient_address,member_id,supply_date,due_date,lines,total_pence,status)
      values('${id(50)}','madrassah','Parent name','1 Example Road','${id(8)}','2026-01-01','2026-02-01','[]',2000,'issued');`);
      assert.equal((await call(8, 'my_community_invoices')).length, 1);
      assert.equal((await call(8, 'my_member_home')).invoices.count, 1);
      await set(8, { finance: false });
      assert.equal(await count(8, 'community_invoices'), 0);
      assert.equal(await count(8, 'fee_requests'), 0);
      assert.equal((await call(8, 'list_fee_requests')).total, 0);
      assert.equal((await call(8, 'my_member_home')).invoices.count, 0);
      await assert.rejects(call(8, 'my_community_invoices'), /section is disabled/);
      await as(id(8), () =>
        assert.rejects(rpc('private.my_community_invoices_before_sections'), /permission denied/),
      );
      await set(10, { finance: false });
      assert.equal(await count(10, 'community_invoices'), 1);
      assert.equal(await count(10, 'fee_requests'), 1);
      await set(8, {});
    },
  );

  await t.test(
    'hidden form requests and replies do not hide independently enabled fees',
    async () => {
      await db.exec(`insert into custom_forms(id,slug,title,schema,created_by) values('${id(60)}','account-test','Account test','{"fields":[]}','${id(1)}');
      insert into custom_form_versions(form_id,version,title,description,schema,published_by) values('${id(60)}',1,'Account test','','{"fields":[]}','${id(1)}');
      insert into form_submissions(id,kind,custom_form_id,form_version,schema_snapshot,submitter_id,payload)
        values('${id(61)}','custom','${id(60)}',1,'{"fields":[]}','${id(8)}','{"private":"response details"}');
      insert into form_replies(id,submission_id,author_id,body) values('${id(62)}','${id(61)}','${id(1)}','Your request has been received.');
      insert into form_attachments(id,submission_id,field_id,file_name,mime_type,size_bytes)
        values('${id(64)}','${id(61)}','document','private.pdf','application/pdf',100);
      insert into fee_requests(id,form_id,title,amount_minor,created_by,idempotency_key)
        values('${id(65)}','${id(61)}','Booking fee',500,'${id(1)}','${id(165)}');
      insert into fee_receipts(id,fee_id,amount_minor,method,reference,recorded_by,idempotency_key)
        values('${id(66)}','${id(65)}',100,'manual','Recorded payment','${id(1)}','${id(166)}');`);
      assert.equal(await count(8, 'form_submissions'), 1);
      assert.equal(await count(8, 'form_replies'), 1);
      assert.equal(await count(8, 'form_attachments'), 1);
      assert.equal((await call(8, 'my_member_home')).activities.length, 1);
      await set(8, { forms: false });
      for (const table of ['form_submissions', 'form_replies', 'form_attachments'])
        assert.equal(await count(8, table), 0, table);
      assert.deepEqual((await call(8, 'my_member_home')).activities, []);
      await assert.rejects(
        call(8, 'reply_custom_form', [id(61), 'A hidden request reply', false]),
        /Response access/,
      );
      assert.equal((await call(8, 'list_fee_requests')).total, 2);
      assert.equal(await count(8, 'fee_receipts'), 1);
      await set(2, { forms: false, finance: false });
      assert.equal(await count(2, 'form_submissions'), 1, 'form staff management preserved');
      assert.equal(await count(2, 'form_replies'), 1);
      assert.equal(
        (await call(2, 'list_fee_requests')).total,
        1,
        'form staff retains its scoped fee context',
      );
      await set(8, { forms: false, finance: false });
      assert.equal((await call(8, 'list_fee_requests')).total, 0);
      assert.equal(await count(8, 'fee_receipts'), 0);
      await set(8, {});
    },
  );

  await t.test(
    'private fundraising and task RPCs cannot bypass hidden personal sections',
    async () => {
      const body = {
        title: 'Family fundraiser',
        organiser: 'Parent',
        story: 'A community campaign with enough detail to review and approve.',
        category: 'masjid',
        target_pence: 50000,
      };
      const campaign = await call(8, 'save_community_campaign', [null, JSON.stringify(body), null]);
      assert.equal(await count(8, 'community_campaigns'), 1);
      assert.equal((await call(8, 'my_member_home')).fundraisers.length, 1);
      await set(8, { 'personal.activities': false });
      assert.equal(await count(8, 'community_campaigns'), 0);
      assert.deepEqual((await call(8, 'my_member_home')).fundraisers, []);
      await assert.rejects(
        call(8, 'save_community_campaign', [campaign, JSON.stringify(body), 1]),
        /section is disabled/,
      );
      await assert.rejects(
        call(8, 'save_community_campaign', [null, JSON.stringify(body), null]),
        /section is disabled/,
      );
      await set(13, { personal: false });
      assert.equal(await count(13, 'community_campaigns'), 1);
      await call(13, 'review_community_campaign', [campaign, 'published', 'Reviewed', 1]);
      assert.equal(await count(8, 'community_campaigns'), 0);
      const publicCampaigns = await as(null, () => rpc('public_community_campaigns'), 'anon');
      assert.equal(publicCampaigns.length, 1);
      assert.deepEqual(await call(8, 'public_community_campaigns'), publicCampaigns);
      assert.equal('review_note' in publicCampaigns[0], false);
      assert.equal('reviewed_by' in publicCampaigns[0], false);
      assert.equal(
        await count(10, 'community_campaigns'),
        1,
        'independent finance access preserved',
      );
      const task = await call(1, 'create_work_task', [
        'Assigned action',
        id(8),
        null,
        null,
        'For this account',
      ]);
      assert.ok(task);
      assert.equal(await count(8, 'work_tasks'), 1);
      assert.equal((await call(8, 'admin_form_tasks')).total, 1);
      await set(8, { 'work.updates': false });
      assert.equal(await count(8, 'user_notifications'), 0);
      assert.equal(await count(8, 'work_tasks'), 1);
      await set(8, { work: false });
      assert.equal(await count(8, 'work_tasks'), 0);
      assert.equal((await call(8, 'admin_form_tasks')).total, 0);
      assert.equal(await count(1, 'work_tasks'), 1);
    },
  );
});

for (const order of ['before', 'after']) {
  test(`optional certificates respect sections when installed ${order} the account upgrade`, async (t) => {
    const { db, as, rpc } = await database(order);
    t.after(() => db.close());
    const request = (key) =>
      rpc('request_certificate', [
        'course',
        'Private pupil',
        '2026-01-01',
        'Private notes',
        id(key),
      ]);
    const requested = await as(id(8), () => request(300));
    const issued = await as(id(14), () =>
      rpc('review_certificate_request', [
        requested,
        'issue',
        'Completed the approved course.',
        'Checked',
      ]),
    );
    assert.ok(issued);
    await as(id(1), () => rpc('save_account_access', [id(8), '{"certificates":false}', 0]));
    for (const table of ['certificates', 'certificate_requests']) {
      assert.equal((await as(id(8), () => db.query(`select * from ${table}`))).rows.length, 0);
      assert.equal((await as(id(14), () => db.query(`select * from ${table}`))).rows.length, 1);
    }
    await as(id(8), () => assert.rejects(request(301), /section is disabled/));
    await as(id(8), () => assert.rejects(request(300), /section is disabled/));
    if (order === 'before')
      await as(id(8), () =>
        assert.rejects(
          rpc('private.request_certificate_before_sections', [
            'course',
            'Private pupil',
            '2026-01-01',
            '',
            id(302),
          ]),
          /permission denied/,
        ),
      );
  });
}

test('department management and classroom QR stay within real learning permissions', async (t) => {
  const { db, as, rpc } = await database();
  t.after(() => db.close());
  await db.exec(await readFile(new URL('../supabase/features/learning_operations.sql', import.meta.url), 'utf8'));
  await db.query("insert into learning_courses(id,title,department) values($1,'Madrasah class','madrassah'),($2,'Adult class','adult')",[id(20),id(21)]);
  await db.query("insert into learning_staff(course_id,user_id) values($1,$2),($3,$4)",[id(20),id(7),id(21),id(12)]);
  await db.query("insert into learning_department_heads(department,user_id) values('madrassah',$1)",[id(11)]);
  await db.query("insert into learning_students(id,display_name,user_id,guardian_id) values($1,'Pupil',$2,$3)",[id(30),id(9),id(8)]);
  await db.query("insert into learning_enrolments(course_id,student_id,active) values($1,$2,true)",[id(20),id(30)]);
  await db.query("insert into learning_sessions(id,course_id,starts_at,ends_at,title) values($1,$2,now()-interval '5 minutes',now()+interval '1 hour','Lesson'),($3,$4,now(),now()+interval '1 hour','Adult lesson')",[id(40),id(20),id(41),id(21)]);
  const call = (n, name, args = []) => as(id(n), () => rpc(name, args));
  await assert.rejects(as(null, () => rpc('get_learning_operations_access'), 'anon'), /permission denied/);
  const access = await call(11,'get_learning_operations_access');
  assert.deepEqual(access.departments,['madrassah']);
  assert.equal(access.teacher_qr,true);
  assert.equal((await call(9,'get_learning_operations_access')).student_qr,true);
  assert.equal((await call(8,'get_learning_operations_access')).student_qr,false);
  const departments = await call(11,'my_department_management');
  assert.equal(departments.length,1);
  assert.equal(departments[0].courses[0].id,id(20));
  assert.ok(!JSON.stringify(departments).includes(id(21)));
  assert.ok(!JSON.stringify(departments).includes(id(12)));
  await assert.rejects(call(7,'my_department_management'),/Department management/);
  await assert.rejects(call(11,'save_department_course',[id(23),'adult','Outside','',null,null]),/Department management/);
  const created = await call(11,'save_department_course',[id(22),'madrassah','New class','',12,null]);
  assert.equal(created,id(22));
  assert.equal(await call(11,'save_department_course',[id(22),'madrassah','New class','',12,null]),id(22));
  assert.equal((await db.query('select published from learning_courses where id=$1',[id(22)])).rows[0].published,false);
  await call(11,'save_department_course',[id(22),'madrassah','Updated class','',12,JSON.stringify({title:'New class',description:'',capacity:12})]);
  await assert.rejects(call(11,'save_department_course',[id(22),'madrassah','Stale edit','',12,JSON.stringify({title:'New class',description:'',capacity:12})]),/Course changed/);
  await assert.rejects(call(11,'set_department_teacher',[id(22),id(12),true]),/existing teacher/);
  await call(11,'set_department_teacher',[id(22),id(7),true]);
  assert.equal((await db.query('select count(*)::int n from learning_staff where course_id=$1 and user_id=$2',[id(22),id(7)])).rows[0].n,1);
  await assert.rejects(call(11,'set_department_teacher',[id(21),id(7),true]),/Department management/);
  await assert.rejects(call(9,'rotate_class_qr',[id(40),true]),/Class teaching permission/);
  await assert.rejects(call(11,'rotate_class_qr',[id(41),true]),/Class teaching permission/);
  const first=await call(7,'rotate_class_qr',[id(40),true]);
  await assert.rejects(call(8,'record_class_qr',[id(40),first.token]),/own active class enrolment/);
  const checked=await call(9,'record_class_qr',[id(40),first.token]);
  assert.equal(checked.status,'present');
  assert.equal(checked.recorded,true);
  assert.equal((await call(9,'record_class_qr',[id(40),first.token])).recorded,false);
  await db.query("update learning_attendance set status='absent',marked_by=$1 where session_id=$2 and student_id=$3",[id(7),id(40),id(30)]);
  assert.equal((await call(9,'record_class_qr',[id(40),first.token])).status,'absent');
  const refreshed=await call(7,'rotate_class_qr',[id(40),false]);
  assert.notEqual(refreshed.token,first.token);
  await assert.rejects(call(9,'record_class_qr',[id(40),first.token]),/expired or closed/);
  await db.query("update private.class_qr_codes set expires_at=now()-interval '1 second' where session_id=$1",[id(40)]);
  await assert.rejects(call(9,'record_class_qr',[id(40),refreshed.token]),/expired or closed/);
  await call(7,'close_class_qr',[id(40)]);
  await assert.rejects(call(7,'rotate_class_qr',[id(40),false]),/closed/);
  const third=await call(7,'rotate_class_qr',[id(40),true]);
  const settings=await call(1,'get_account_access',[id(9)]);
  await call(1,'save_account_access',[id(9),JSON.stringify({'learning.attendance':false}),settings.version]);
  await assert.rejects(call(9,'record_class_qr',[id(40),third.token]),/attendance access required/);
  await db.query("delete from learning_department_heads where user_id=$1",[id(11)]);
  await assert.rejects(call(11,'my_department_management'),/Department management/);
  await assert.rejects(as(id(9),()=>db.query('select * from private.class_qr_codes')),/permission denied/);
});

test('private profile identity, independent affiliations and service-only username lookup', async t=>{
 const {db,as,rpc}=await database();
 t.after(()=>db.close());
 await db.exec(await readFile(new URL('../supabase/features/account_identity.sql',import.meta.url),'utf8'));
 await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'member@example.test',now()),($2,'other@example.test',now())",[id(8),id(9)]);
 const call=(n,name,args=[])=>as(id(n),()=>rpc(name,args));
 const initial=await call(8,'get_account_identity',[id(8)]);
 assert.equal(initial.version,0);
 const saved=await call(8,'save_my_account_identity',[' Parent.Name ','Private bio',0]);
 assert.equal(saved.username,'parent.name');
 assert.equal(saved.bio,'Private bio');
 await assert.rejects(call(9,'get_account_identity',[id(8)]),/Account access/);
 await assert.rejects(call(9,'save_my_account_identity',['parent.name','',0]),/unavailable/);
 await assert.rejects(call(8,'save_managed_account_identity',[id(9),'other',['teacher'],0]),/permission/);
 const manager=await call(1,'get_account_identity',[id(8)]);
 assert.equal(manager.bio,'');
 const managed=await call(1,'save_managed_account_identity',[id(8),'parent.name',['student','teacher','member'],manager.version]);
 assert.deepEqual(managed.affiliations,['member','student','teacher']);
 assert.equal((await call(8,'get_account_identity',[id(8)])).bio,'Private bio');
 const profile=(await db.query('select permissions,staff_kinds from profiles where id=$1',[id(8)])).rows[0];
 assert.deepEqual(profile,{permissions:[],staff_kinds:[]});
 await assert.rejects(call(1,'save_managed_account_identity',[id(8),'new.name',['member'],0]),/Profile changed/);
 await assert.rejects(call(8,'resolve_username_login',['parent.name']),/permission denied/);
 const resolved=await as(null,()=>rpc('resolve_username_login',['parent.name']),'service_role');
 assert.equal(resolved.id,id(8));
 assert.equal(resolved.email,'member@example.test');
 await db.query('update profiles set is_active=false where id=$1',[id(8)]);
 assert.equal(await as(null,()=>rpc('resolve_username_login',['parent.name']),'service_role'),null);
 for(let i=0;i<10;i++)assert.equal(await as(null,()=>rpc('claim_username_login_attempt',['a'.repeat(64),'b'.repeat(64)]),'service_role'),true);
 assert.equal(await as(null,()=>rpc('claim_username_login_attempt',['a'.repeat(64),'b'.repeat(64)]),'service_role'),false);
 await assert.rejects(call(9,'claim_username_login_attempt',['c'.repeat(64),'d'.repeat(64)]),/permission denied/);
 await assert.rejects(call(9,'list_account_identities',[[id(8)]]),/Account management/);
 await assert.rejects(as(id(9),()=>db.query('select * from private.account_identity')),/permission denied/);
});
