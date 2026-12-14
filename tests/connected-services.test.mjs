import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const migration=name=>readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8');
test('connected messages, work attendance and assigned Fajr scanner keep separate authority',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 await db.exec(`
 create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create schema private;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth,private,public to anon,authenticated,service_role;
 create table public.profiles(id uuid primary key,display_name text,is_active boolean default true,is_owner boolean default false,permissions text[] default '{}',staff_kinds text[] default '{}',member_kind text default 'member');
 create table private.account_sections(account_id uuid primary key references profiles,features jsonb default '{}');
 create table private.account_links(id uuid primary key,account_id uuid references profiles,linked_account_id uuid references profiles,relationship text);
 create table public.learning_students(id uuid primary key,display_name text,user_id uuid references profiles,guardian_id uuid references profiles,archived boolean default false);
 create unique index learning_student_account_unique on learning_students(user_id) where user_id is not null;
 create table public.learning_guardians(student_id uuid references learning_students,user_id uuid references profiles);
 create table public.learning_staff(user_id uuid,course_id uuid);
 create table public.learning_department_heads(user_id uuid,department text);
 create function private.learning_live() returns boolean language sql stable as $$select true$$;
 create function private.can_read_account_settings(p_account uuid) returns boolean language sql stable as $$select false$$;
 create function private.account_settings_snapshot(p_account uuid,p_manager boolean) returns jsonb language sql stable as $$select '{}'::jsonb$$;
 `);
 const forms=await migration('20260914040000_website_forms.sql'),access=await migration('20260912021743_explicit_staff_permissions.sql'),learning=await migration('20261103090000_learning_foundation.sql'),sections=await migration('20261209204941_account_sections_and_links.sql');
 await db.exec(forms.match(/create function private\.active_account\b[\s\S]*?\$\$;/i)[0]);
 await db.exec(access.match(/create or replace function private\.has_permission\b[\s\S]*?\$\$;/i)[0]);
 await db.exec(learning.match(/create function private\.own_student\b[\s\S]*?\$\$;/i)[0]);
 await db.exec(sections.match(/create function private\.account_feature_enabled\b[\s\S]*?\$\$;/i)[0]);
 await db.exec(sections.match(/create function private\.valid_account_features\b[\s\S]*?\$\$;/i)[0]);
 await db.exec(await migration('20261211232043_fajr_verified_attendance.sql'));
 await db.exec(await readFile(new URL('../supabase/features/connected_services.sql',import.meta.url),'utf8'));
 for(let n=1;n<=7;n++) await db.query('insert into profiles(id,display_name,is_owner,staff_kinds,permissions) values($1,$2,$3,$4,$5)',[id(n),'Test '+n,n===1,n===2?['teacher']:n===3?['volunteer']:[],n===6?['forms_madrassah']:[]]);
 await db.query('insert into private.account_links values($1,$2,$3,$4)',[id(20),id(4),id(5),'family']);
 const call=async(n,name,args=[],role='authenticated')=>{
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[n?id(n):'']);
  await db.exec('set role '+role);
  try{return (await db.query('select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') result',args)).rows[0].result;}
  finally{await db.exec('reset role');}
 };
 await t.test('message access is bound to current approved connection; retries are idempotent',async()=>{
  await assert.rejects(call(0,'read_connected_messages',[id(20)],'anon'),/permission denied/);
  await assert.rejects(call(7,'read_connected_messages',[id(20)]),/Approved contact/);
  const first=await call(4,'send_connected_message',[id(20),'Hello',id(31)]);
  assert.equal(await call(4,'send_connected_message',[id(20),'Hello',id(31)]),first);
  await assert.rejects(call(4,'send_connected_message',[id(20),'Changed',id(31)]),/changed/);
  assert.equal((await call(5,'read_connected_messages',[id(20)]))[0].body,'Hello');
  await db.query('delete from private.account_links where id=$1',[id(20)]);
  await assert.rejects(call(5,'read_connected_messages',[id(20)]),/Approved contact/);
 });
 await t.test('only assigned active people can use rotating work QR; location is checked without storing coordinates',async()=>{
  const start=new Date(Date.now()-60000).toISOString(),end=new Date(Date.now()+3600000).toISOString();
  await assert.rejects(call(2,'create_work_checkin',['Shift','staff',start,end,[id(2)],null,null,null]),/administration/);
  const session=await call(1,'create_work_checkin',['Shift','staff',start,end,[id(2)],52.5,-1.9,100]);
  const first=await call(1,'rotate_work_checkin',[session]);
  await assert.rejects(call(3,'record_work_checkin',[session,first.token,'in',52.5,-1.9,5]),/Assigned/);
  await assert.rejects(call(2,'record_work_checkin',[session,first.token,'in',52.6,-1.9,5]),/Location/);
  await assert.rejects(call(2,'record_work_checkin',[session,first.token,'in',null,null,null]),/Location/);
  const result=await call(2,'record_work_checkin',[session,first.token,'in',52.5,-1.9,5]);
  assert.equal((await call(2,'record_work_checkin',[session,first.token,'in',52.5,-1.9,5])).checked_in_at,result.checked_in_at);
  const next=await call(1,'rotate_work_checkin',[session]);
  await assert.rejects(call(2,'record_work_checkin',[session,first.token,'out',52.5,-1.9,5]),/expired/);
  assert.ok((await call(2,'record_work_checkin',[session,next.token,'out',52.5,-1.9,5])).checked_out_at);
  assert.deepEqual(await call(3,'my_work_checkins'),[]);
  assert.ok(!JSON.stringify(await call(2,'my_work_checkins')).includes(next.token));
  await call(1,'close_work_checkin',[session]);
  await assert.rejects(call(2,'record_work_checkin',[session,next.token,'out',52.5,-1.9,5]),/expired/);
  await assert.rejects(call(2,'manage_work_checkins'),/administration/);
 });
 await t.test('volunteer scanner can check a pass only for an assigned Fajr morning, never read register',async()=>{
  const today=(await db.query("select (now() at time zone 'Europe/London')::date::text today")).rows[0].today;
  const season=await call(6,'manage_fajr_season',['Club',today,today,'']);
  const morning=await call(6,'schedule_fajr_session',[season,today]);
  await call(6,'open_fajr_session',[morning,60]);
  const pass=await call(4,'issue_fajr_pass');
  await assert.rejects(call(3,'checkin_fajr_pass',[morning,pass.token]),/scanner access/);
  await call(1,'set_fajr_scanner',[morning,id(3),true]);
  assert.equal((await call(3,'my_fajr_scanner_sessions'))[0].id,morning);
  assert.equal((await call(3,'checkin_fajr_pass',[morning,pass.token])).status,'verified');
  await assert.rejects(call(3,'manage_fajr_attendance'),/staff access/);
  await call(1,'set_fajr_scanner',[morning,id(3),false]);
  assert.deepEqual(await call(3,'my_fajr_scanner_sessions'),[]);
 });
});
