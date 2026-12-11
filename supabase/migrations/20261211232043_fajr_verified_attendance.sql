-- Verified club attendance is independent of self-recorded learning progress.
-- No accounts, permissions, holiday dates or prize thresholds are seeded.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create table private.fajr_seasons (
  id uuid primary key default gen_random_uuid(),
  title text not null check(length(title) between 1 and 120),
  starts_on date not null,
  ends_on date not null check(ends_on>=starts_on and ends_on-starts_on<=366),
  prize_note text not null default '' check(length(prize_note)<=1200),
  enabled boolean not null default true,
  version integer not null default 1,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create table private.fajr_sessions (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references private.fajr_seasons(id),
  session_date date not null,
  opened_at timestamptz,
  closes_at timestamptz,
  token_digest text check(length(token_digest)=64),
  token_expires_at timestamptz,
  created_by uuid not null references public.profiles(id),
  unique(season_id,session_date),
  check(closes_at is null or (opened_at is not null and closes_at>opened_at and closes_at<=opened_at+interval '4 hours'))
);
create table private.fajr_attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references private.fajr_sessions(id),
  person_key text not null check(person_key ~ '^(account|pupil):[0-9a-f-]{36}$'),
  account_id uuid references public.profiles(id) on delete cascade,
  student_id uuid references public.learning_students(id) on delete cascade,
  status text not null check(status in ('pending','verified','rejected')),
  source text not null check(source in ('self','qr','staff')),
  submitted_by uuid not null references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique(session_id,person_key),
  check((account_id is not null)::integer+(student_id is not null)::integer=1),
  check(person_key=case when account_id is not null then 'account:'||account_id::text else 'pupil:'||student_id::text end)
);
create index fajr_attendance_person on private.fajr_attendance(person_key,session_id);
create table private.fajr_passes (
  person_key text primary key,
  token_digest text not null unique check(length(token_digest)=64),
  account_id uuid references public.profiles(id) on delete cascade,
  student_id uuid references public.learning_students(id) on delete cascade,
  issued_by uuid not null references public.profiles(id),
  expires_at timestamptz not null,
  check((account_id is not null)::integer+(student_id is not null)::integer=1)
);
create table private.fajr_attendance_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_id uuid not null,
  created_at timestamptz not null default now()
);
alter table private.fajr_seasons enable row level security;
alter table private.fajr_sessions enable row level security;
alter table private.fajr_attendance enable row level security;
alter table private.fajr_passes enable row level security;
alter table private.fajr_attendance_audit enable row level security;
revoke all on private.fajr_seasons,private.fajr_sessions,private.fajr_attendance,private.fajr_passes,private.fajr_attendance_audit from public,anon,authenticated;
grant all on private.fajr_seasons,private.fajr_sessions,private.fajr_attendance,private.fajr_passes,private.fajr_attendance_audit to service_role;

create function private.fajr_staff() returns boolean
language sql stable security definer set search_path='' as $$
  select private.has_permission('forms_madrassah');
$$;

-- The independent account-sections release may not yet be installed. Keep the
-- established active-account entitlement only when that entire release is absent.
create function private.fajr_account_enabled(p_account uuid default auth.uid()) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare permitted boolean;
begin
  if not coalesce(private.active_account(p_account),false) then return false;end if;
  if to_regprocedure('private.account_feature_enabled(text,uuid)') is not null then
    execute 'select private.account_feature_enabled(''personal.fajr'',$1)' into permitted using p_account;
    return coalesce(permitted,false);
  end if;
  if to_regclass('private.account_sections') is not null then return false;end if;
  return true;
end;$$;

create function private.fajr_pupil_owned(p_student uuid,p_account uuid default auth.uid()) returns boolean
language sql stable security definer set search_path='' as $$
  select private.fajr_account_enabled(p_account) and exists(select 1 from public.learning_students s where s.id=p_student
    and (s.user_id=p_account or private.own_student(s.id,p_account)));
$$;

-- Resolve a pupil with their own login to the same identity used by that login.
-- Generic family-tree links intentionally confer no authority over a child's data.
create function private.fajr_person(p_subject text default 'self')
returns table(person_key text,account_id uuid,student_id uuid,display_name text)
language plpgsql stable security definer set search_path='' as $$
declare pupil public.learning_students;
begin
  if not private.fajr_account_enabled() then raise exception 'Fajr account access required.';end if;
  if p_subject='self' then
    select * into pupil from public.learning_students s where s.user_id=auth.uid();
    if found then
      return query select 'pupil:'||pupil.id::text,null::uuid,pupil.id,pupil.display_name;
    else
      return query select 'account:'||p.id::text,p.id,null::uuid,p.display_name from public.profiles p where p.id=auth.uid();
    end if;
  elsif p_subject ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into pupil from public.learning_students s where s.id=p_subject::uuid and private.fajr_pupil_owned(s.id);
    if not found then raise exception 'Linked child access required.';end if;
    if pupil.user_id is not null and not private.fajr_account_enabled(pupil.user_id) then raise exception 'This child’s Fajr account access is unavailable.';end if;
    return query select 'pupil:'||pupil.id::text,null::uuid,pupil.id,pupil.display_name;
  else raise exception 'Choose your own or a linked child profile.';
  end if;
end;$$;

-- A pupil's identity stays stable when a login is added or removed. Merge any
-- pre-link standalone-account record once and invalidate all affected passes.
-- The existing learning_student_account_unique index enforces one pupil/login.
create function private.reconcile_fajr_pupil_login() returns trigger
language plpgsql security definer set search_path='' as $$
declare source_row private.fajr_attendance; target_row private.fajr_attendance; merged_status text;
begin
  if tg_op='UPDATE' and old.user_id is not distinct from new.user_id and old.archived=new.archived then return null;end if;
  delete from private.fajr_passes where student_id=new.id or account_id=new.user_id
    or (tg_op='UPDATE' and account_id=old.user_id);
  if new.user_id is null then return null;end if;
  for source_row in select * from private.fajr_attendance where account_id=new.user_id order by id for update loop
    select * into target_row from private.fajr_attendance where session_id=source_row.session_id and student_id=new.id for update;
    if found then
      merged_status:=case when 'rejected' in(source_row.status,target_row.status) then 'rejected'
        when 'verified' in(source_row.status,target_row.status) then 'verified' else 'pending' end;
      update private.fajr_attendance set status=merged_status,
        reviewed_by=case when source_row.status='rejected' or (source_row.status='verified' and target_row.status='pending') then source_row.reviewed_by else target_row.reviewed_by end,
        source=case when source_row.status=merged_status then source_row.source else target_row.source end,
        updated_at=now(),version=version+1 where id=target_row.id;
      delete from private.fajr_attendance where id=source_row.id;
      insert into private.fajr_attendance_audit(actor_id,action,entity_id) values(auth.uid(),'merge_linked_attendance',target_row.id);
    else
      update private.fajr_attendance set person_key='pupil:'||new.id::text,account_id=null,student_id=new.id,updated_at=now(),version=version+1 where id=source_row.id;
      insert into private.fajr_attendance_audit(actor_id,action,entity_id) values(auth.uid(),'link_pupil_attendance',source_row.id);
    end if;
  end loop;
  return null;
end;$$;
create trigger fajr_pupil_login after insert or update of user_id,archived on public.learning_students
  for each row execute function private.reconcile_fajr_pupil_login();

create function private.fajr_person_name(p_account uuid,p_student uuid) returns text
language sql stable security definer set search_path='' as $$
  select case when p_account is not null then (select display_name from public.profiles where id=p_account)
    else (select display_name from public.learning_students where id=p_student) end;
$$;

create function public.read_fajr_attendance(p_subject text default 'self') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare person record;
begin
  select * into person from private.fajr_person(p_subject);
  return jsonb_build_object(
    'subject',p_subject,'display_name',person.display_name,
    'profiles',jsonb_build_array(jsonb_build_object('id','self','display_name','My attendance'))||coalesce((
      select jsonb_agg(jsonb_build_object('id',s.id,'display_name',s.display_name) order by s.display_name)
      from public.learning_students s where private.own_student(s.id) and s.user_id is distinct from auth.uid()),'[]'::jsonb),
    'seasons',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'starts_on',c.starts_on,'ends_on',c.ends_on,'prize_note',c.prize_note) order by c.starts_on desc)
      from private.fajr_seasons c where c.enabled),'[]'::jsonb),
    'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'season_id',s.season_id,'date',s.session_date,
      'open',s.opened_at<=now() and s.closes_at>now()) order by s.session_date desc)
      from private.fajr_sessions s join private.fajr_seasons c on c.id=s.season_id
      where c.enabled and s.session_date<=((now() at time zone 'Europe/London')::date)),'[]'::jsonb),
    'attendance',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'session_id',a.session_id,'status',a.status,'source',a.source,'version',a.version) order by a.created_at desc)
      from private.fajr_attendance a where a.person_key=person.person_key),'[]'::jsonb)
  );
end;$$;

create function public.record_fajr_attendance(p_session uuid,p_subject text default 'self',p_token text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare person record; session private.fajr_sessions; target private.fajr_attendance; verified boolean:=false;
begin
  -- Prevent a simultaneous login/guardian relink from creating an old identity.
  lock table public.learning_students,public.learning_guardians in share mode;
  select * into person from private.fajr_person(p_subject);
  select s.* into session from private.fajr_sessions s join private.fajr_seasons c on c.id=s.season_id
    where s.id=p_session and c.enabled for share of s;
  if not found then raise exception 'This club morning is unavailable.';end if;
  if p_token is not null then
    if length(p_token)<>32 or p_token !~ '^[0-9a-f]{32}$' or session.token_digest is null
      or session.token_digest<>encode(sha256(convert_to(p_token,'UTF8')),'hex')
      or session.opened_at is null or now()<session.opened_at or now()>=session.closes_at
      or session.token_expires_at is null or now()>=session.token_expires_at
      or session.session_date<>(now() at time zone 'Europe/London')::date
      then raise exception 'This check-in code has expired. Scan the current code at the masjid.';end if;
    verified:=true;
  elsif session.session_date>(now() at time zone 'Europe/London')::date
    or session.session_date<(now() at time zone 'Europe/London')::date-31 then
    raise exception 'Choose a club morning within the last 31 days.';
  end if;
  insert into private.fajr_attendance(session_id,person_key,account_id,student_id,status,source,submitted_by)
    values(session.id,person.person_key,person.account_id,person.student_id,case when verified then 'verified' else 'pending' end,case when verified then 'qr' else 'self' end,auth.uid())
    on conflict(session_id,person_key) do nothing;
  select * into target from private.fajr_attendance a where a.session_id=session.id and a.person_key=person.person_key for update;
  if verified and target.status='pending' then
    update private.fajr_attendance set status='verified',source='qr',updated_at=now(),version=version+1 where id=target.id returning * into target;
  end if;
  -- A staff rejection cannot be overwritten by replaying a code or self-report.
  insert into private.fajr_attendance_audit(actor_id,action,entity_id) values(auth.uid(),case when verified then 'qr_checkin' else 'self_report' end,target.id);
  return jsonb_build_object('id',target.id,'status',target.status,'session_id',target.session_id,'version',target.version);
end;$$;

create function public.issue_fajr_pass(p_subject text default 'self') returns jsonb
language plpgsql security definer set search_path='' as $$
declare person record; token text:=replace(gen_random_uuid()::text,'-',''); expiry timestamptz:=now()+interval '10 minutes';
begin
  lock table public.learning_students,public.learning_guardians in share mode;
  select * into person from private.fajr_person(p_subject);
  insert into private.fajr_passes(person_key,token_digest,account_id,student_id,issued_by,expires_at)
    values(person.person_key,encode(sha256(convert_to(token,'UTF8')),'hex'),person.account_id,person.student_id,auth.uid(),expiry)
    on conflict(person_key) do update set token_digest=excluded.token_digest,issued_by=excluded.issued_by,expires_at=excluded.expires_at;
  return jsonb_build_object('token',token,'expires_at',expiry,'display_name',person.display_name);
end;$$;

create function public.manage_fajr_season(p_title text,p_start date,p_end date,p_prize_note text default '') returns uuid
language plpgsql security definer set search_path='' as $$
declare season_id uuid;
begin
  if not private.fajr_staff() then raise exception 'Fajr attendance staff access required.';end if;
  if p_title is null or length(trim(p_title)) not between 1 and 120 or p_start is null or p_end is null or p_end<p_start or p_end-p_start>366
    or length(coalesce(p_prize_note,''))>1200 then raise exception 'Check the season title and dates.';end if;
  lock table private.fajr_seasons in share row exclusive mode;
  if exists(select 1 from private.fajr_seasons where enabled and starts_on<=p_end and ends_on>=p_start)
    then raise exception 'These dates overlap an existing attendance season.';end if;
  insert into private.fajr_seasons(title,starts_on,ends_on,prize_note,created_by)
    values(trim(p_title),p_start,p_end,trim(coalesce(p_prize_note,'')),auth.uid()) returning id into season_id;
  insert into private.fajr_attendance_audit(actor_id,action,entity_id) values(auth.uid(),'create_season',season_id);
  return season_id;
end;$$;

create function public.schedule_fajr_session(p_season uuid,p_date date) returns uuid
language plpgsql security definer set search_path='' as $$
declare session_id uuid;
begin
  if not private.fajr_staff() then raise exception 'Fajr attendance staff access required.';end if;
  if not exists(select 1 from private.fajr_seasons where id=p_season and enabled and p_date between starts_on and ends_on)
    then raise exception 'Choose a date within the attendance season.';end if;
  insert into private.fajr_sessions(season_id,session_date,created_by) values(p_season,p_date,auth.uid())
    on conflict(season_id,session_date) do update set session_date=excluded.session_date returning id into session_id;
  return session_id;
end;$$;

create function public.update_fajr_season(p_season uuid,p_title text,p_start date,p_end date,p_prize_note text,p_enabled boolean,p_version integer) returns void
language plpgsql security definer set search_path='' as $$
declare current_version integer;
begin
  if not private.fajr_staff() then raise exception 'Fajr attendance staff access required.';end if;
  if p_title is null or length(trim(p_title)) not between 1 and 120 or p_start is null or p_end is null or p_end<p_start or p_end-p_start>366
    or length(coalesce(p_prize_note,''))>1200 or p_enabled is null then raise exception 'Check the season title and dates.';end if;
  lock table private.fajr_seasons in share row exclusive mode;
  select version into current_version from private.fajr_seasons where id=p_season for update;
  if current_version is null or current_version is distinct from p_version then raise exception 'This season changed. Refresh before saving.';end if;
  if p_enabled and exists(select 1 from private.fajr_seasons where id<>p_season and enabled and starts_on<=p_end and ends_on>=p_start)
    then raise exception 'These dates overlap an existing attendance season.';end if;
  if exists(select 1 from private.fajr_sessions where season_id=p_season and session_date not between p_start and p_end)
    then raise exception 'Keep all scheduled club mornings within the attendance season.';end if;
  update private.fajr_seasons set title=trim(p_title),starts_on=p_start,ends_on=p_end,prize_note=trim(coalesce(p_prize_note,'')),enabled=p_enabled,version=version+1 where id=p_season;
  if not p_enabled then update private.fajr_sessions set opened_at=null,closes_at=null,token_digest=null,token_expires_at=null where season_id=p_season;end if;
  insert into private.fajr_attendance_audit(actor_id,action,entity_id) values(auth.uid(),'update_season',p_season);
end;$$;

create function public.open_fajr_session(p_session uuid,p_minutes integer default 60) returns jsonb
language plpgsql security definer set search_path='' as $$
declare token text:=replace(gen_random_uuid()::text,'-',''); session private.fajr_sessions;
begin
  if not private.fajr_staff() then raise exception 'Fajr attendance staff access required.';end if;
  if p_minutes is null or p_minutes not between 5 and 240 then raise exception 'Use a check-in window of 5 to 240 minutes.';end if;
  update private.fajr_sessions s set opened_at=now(),closes_at=now()+make_interval(mins=>p_minutes),
    token_digest=encode(sha256(convert_to(token,'UTF8')),'hex'),token_expires_at=now()+interval '2 minutes'
    where s.id=p_session and s.session_date=(now() at time zone 'Europe/London')::date
      and exists(select 1 from private.fajr_seasons c where c.id=s.season_id and c.enabled)
    returning * into session;
  if not found then raise exception 'Open check-in on the day of the club morning.';end if;
  insert into private.fajr_attendance_audit(actor_id,action,entity_id) values(auth.uid(),'open_session',session.id);
  return jsonb_build_object('session_id',session.id,'token',token,'token_expires_at',session.token_expires_at,'closes_at',session.closes_at);
end;$$;

create function public.refresh_fajr_checkin_code(p_session uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare token text:=replace(gen_random_uuid()::text,'-',''); session private.fajr_sessions;
begin
  if not private.fajr_staff() then raise exception 'Fajr attendance staff access required.';end if;
  update private.fajr_sessions s set token_digest=encode(sha256(convert_to(token,'UTF8')),'hex'),token_expires_at=least(now()+interval '2 minutes',closes_at)
    where s.id=p_session and s.opened_at<=now() and s.closes_at>now() and s.session_date=(now() at time zone 'Europe/London')::date
      and exists(select 1 from private.fajr_seasons c where c.id=s.season_id and c.enabled) returning * into session;
  if not found then raise exception 'This check-in session is closed.';end if;
  return jsonb_build_object('session_id',session.id,'token',token,'token_expires_at',session.token_expires_at,'closes_at',session.closes_at);
end;$$;

create function public.close_fajr_session(p_session uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not private.fajr_staff() then raise exception 'Fajr attendance staff access required.';end if;
  update private.fajr_sessions set opened_at=null,closes_at=null,token_digest=null,token_expires_at=null where id=p_session;
  insert into private.fajr_attendance_audit(actor_id,action,entity_id) values(auth.uid(),'close_session',p_session);
end;$$;

create function public.checkin_fajr_pass(p_session uuid,p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare pass private.fajr_passes; target private.fajr_attendance; session private.fajr_sessions;
begin
  if not private.fajr_staff() then raise exception 'Fajr attendance staff access required.';end if;
  if p_token is null or length(p_token)<>32 or p_token !~ '^[0-9a-f]{32}$' then raise exception 'Scan a current member pass.';end if;
  lock table public.learning_students,public.learning_guardians in share mode;
  select * into pass from private.fajr_passes where token_digest=encode(sha256(convert_to(p_token,'UTF8')),'hex') and expires_at>now() for update;
  if not found then raise exception 'This member pass has expired. Ask the family to open a new pass.';end if;
  if not private.fajr_account_enabled(pass.issued_by)
    or (pass.account_id is not null and not private.fajr_account_enabled(pass.account_id))
    or (pass.student_id is not null and not private.fajr_pupil_owned(pass.student_id,pass.issued_by)) then
    raise exception 'This member pass is no longer available.';
  end if;
  if pass.student_id is not null and exists(select 1 from public.learning_students s where s.id=pass.student_id and s.user_id is not null and not private.fajr_account_enabled(s.user_id))
    then raise exception 'This member pass is no longer available.';end if;
  -- Check an issued guardian pass still belongs to the same linked child.
  if pass.account_id is not null and pass.account_id<>pass.issued_by and not exists(
    select 1 from public.learning_students s where s.user_id=pass.account_id and private.own_student(s.id,pass.issued_by))
    then raise exception 'The family connection for this pass changed.';end if;
  select s.* into session from private.fajr_sessions s join private.fajr_seasons c on c.id=s.season_id where s.id=p_session and c.enabled
    and s.session_date=(now() at time zone 'Europe/London')::date and s.opened_at<=now() and s.closes_at>now() for share of s;
  if not found then raise exception 'Open today’s check-in first.';end if;
  insert into private.fajr_attendance(session_id,person_key,account_id,student_id,status,source,submitted_by,reviewed_by)
    values(session.id,pass.person_key,pass.account_id,pass.student_id,'verified','staff',auth.uid(),auth.uid())
    on conflict(session_id,person_key) do nothing;
  select * into target from private.fajr_attendance where session_id=session.id and person_key=pass.person_key for update;
  if target.status='pending' then
    update private.fajr_attendance set status='verified',source='staff',reviewed_by=auth.uid(),updated_at=now(),version=version+1 where id=target.id returning * into target;
  end if;
  delete from private.fajr_passes where person_key=pass.person_key;
  insert into private.fajr_attendance_audit(actor_id,action,entity_id) values(auth.uid(),'staff_checkin',target.id);
  return jsonb_build_object('id',target.id,'status',target.status,'display_name',private.fajr_person_name(pass.account_id,pass.student_id));
end;$$;

create function public.review_fajr_attendance(p_attendance uuid,p_status text,p_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target private.fajr_attendance;
begin
  if not private.fajr_staff() then raise exception 'Fajr attendance staff access required.';end if;
  if p_status is null or p_status not in('verified','rejected') then raise exception 'Choose approve or reject.';end if;
  select * into target from private.fajr_attendance where id=p_attendance for update;
  if not found or target.version is distinct from p_version then raise exception 'This attendance changed. Refresh before reviewing.';end if;
  update private.fajr_attendance set status=p_status,reviewed_by=auth.uid(),updated_at=now(),version=version+1 where id=target.id returning * into target;
  insert into private.fajr_attendance_audit(actor_id,action,entity_id) values(auth.uid(),'review_'||p_status,target.id);
  return jsonb_build_object('id',target.id,'status',target.status,'version',target.version);
end;$$;

create function public.manage_fajr_attendance(p_season uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.fajr_staff() then raise exception 'Fajr attendance staff access required.';end if;
  return jsonb_build_object(
    'seasons',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'starts_on',c.starts_on,'ends_on',c.ends_on,'prize_note',c.prize_note,'enabled',c.enabled,'version',c.version) order by c.starts_on desc) from private.fajr_seasons c),'[]'::jsonb),
    'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'season_id',s.season_id,'date',s.session_date,'open',s.opened_at<=now() and s.closes_at>now(),'closes_at',s.closes_at) order by s.session_date desc)
      from private.fajr_sessions s where p_season is null or s.season_id=p_season),'[]'::jsonb),
    'attendance',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'person_key',a.person_key,'display_name',private.fajr_person_name(a.account_id,a.student_id),
      'session_id',a.session_id,'date',s.session_date,'season_id',s.season_id,'status',a.status,'source',a.source,'version',a.version) order by s.session_date desc,a.created_at)
      from private.fajr_attendance a join private.fajr_sessions s on s.id=a.session_id where p_season is null or s.season_id=p_season),'[]'::jsonb)
  );
end;$$;

revoke all on function private.fajr_staff(),private.fajr_account_enabled(uuid),private.fajr_pupil_owned(uuid,uuid),private.fajr_person(text),private.fajr_person_name(uuid,uuid),private.reconcile_fajr_pupil_login() from public,anon,authenticated;
revoke all on function public.read_fajr_attendance(text),public.record_fajr_attendance(uuid,text,text),public.issue_fajr_pass(text),
  public.manage_fajr_season(text,date,date,text),public.update_fajr_season(uuid,text,date,date,text,boolean,integer),public.schedule_fajr_session(uuid,date),public.open_fajr_session(uuid,integer),
  public.refresh_fajr_checkin_code(uuid),public.close_fajr_session(uuid),public.checkin_fajr_pass(uuid,text),
  public.review_fajr_attendance(uuid,text,integer),public.manage_fajr_attendance(uuid) from public,anon;
grant execute on function public.read_fajr_attendance(text),public.record_fajr_attendance(uuid,text,text),public.issue_fajr_pass(text),
  public.manage_fajr_season(text,date,date,text),public.update_fajr_season(uuid,text,date,date,text,boolean,integer),public.schedule_fajr_session(uuid,date),public.open_fajr_session(uuid,integer),
  public.refresh_fajr_checkin_code(uuid),public.close_fajr_session(uuid),public.checkin_fajr_pass(uuid,text),
  public.review_fajr_attendance(uuid,text,integer),public.manage_fajr_attendance(uuid) to authenticated;
commit;
