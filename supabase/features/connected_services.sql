-- Staged connected services. Apply after account visibility and Fajr migrations.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create or replace function private.valid_account_features(p_features jsonb) returns boolean
language sql immutable set search_path='' as $$
  select case when p_features is null or jsonb_typeof(p_features)<>'object' then false
    else octet_length(p_features::text)<=4096
    and not exists(select 1 from jsonb_each(p_features) e where jsonb_typeof(e.value)<>'boolean'
      or e.key not in ('personal','personal.quran','personal.fajr','personal.qada','personal.activities',
        'learning','learning.classes','learning.attendance','learning.records','learning.meetings','learning.resources',
        'forms','forms.submissions','finance','finance.invoices','certificates','certificates.issued','work','work.tasks','work.updates',
        'hubs','hubs.staff','hubs.volunteer','hubs.committee','hubs.madrasah','connected','connected.messages','connected.attendance','hubs.teacher','hubs.student','hubs.parent','hubs.website','hubs.learning_management')) end;
$$;
create or replace function private.account_feature_enabled(p_key text,p_account uuid default auth.uid()) returns boolean
language sql stable security definer set search_path='' as $$
  select private.active_account(p_account) and p_key in (
    'personal','personal.quran','personal.fajr','personal.qada','personal.activities',
    'learning','learning.classes','learning.attendance','learning.records','learning.meetings','learning.resources',
    'forms','forms.submissions','finance','finance.invoices','certificates','certificates.issued','work','work.tasks','work.updates','connected','connected.messages','connected.attendance')
    and coalesce((select coalesce((features->>split_part(p_key,'.',1))::boolean,true)
      and coalesce((features->>p_key)::boolean,true)
      from private.account_sections where account_id=p_account),true);
$$;
create or replace function public.get_account_access(p_account uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.can_read_account_settings(p_account) then raise exception 'Account management permission required.';end if;
  return private.account_settings_snapshot(p_account,true) || jsonb_build_object('hub_visibility_supported',true,'connected_supported',true);
end;$$;
create table private.connected_messages (
 id uuid primary key default gen_random_uuid(),link_id uuid not null,
 sender_id uuid not null references public.profiles(id) on delete cascade,
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 client_key uuid not null,body text not null check(length(trim(body)) between 1 and 2000),
 created_at timestamptz not null default now(),unique(sender_id,client_key),check(sender_id<>recipient_id)
);
create index connected_messages_link_time on private.connected_messages(link_id,created_at desc);
create index connected_messages_sender_time on private.connected_messages(sender_id,created_at desc);
create table private.work_checkin_sessions (
 id uuid primary key default gen_random_uuid(),title text not null check(length(trim(title)) between 1 and 120),
 kind text not null check(kind in('staff','volunteer')),starts_at timestamptz not null,ends_at timestamptz not null,
 opened boolean not null default false,token_digest text,token_expires_at timestamptz,
 latitude double precision,longitude double precision,radius_m integer,created_by uuid references public.profiles(id) on delete set null,
 check(ends_at>starts_at and ends_at<=starts_at+interval '24 hours'),
 check((latitude is null and longitude is null and radius_m is null) or (latitude is not null and longitude is not null and radius_m is not null and latitude between -90 and 90 and longitude between -180 and 180 and radius_m between 50 and 500))
);
create table private.work_checkin_assignments (
 session_id uuid references private.work_checkin_sessions(id) on delete cascade,
 user_id uuid references public.profiles(id) on delete cascade,primary key(session_id,user_id)
);
create table private.work_checkin_records (
 session_id uuid references private.work_checkin_sessions(id) on delete cascade,
 user_id uuid references public.profiles(id) on delete cascade,checked_in_at timestamptz,checked_out_at timestamptz,
 primary key(session_id,user_id),check(checked_out_at is null or (checked_in_at is not null and checked_out_at>=checked_in_at))
);
create table private.work_checkin_audit (
 id bigint generated always as identity primary key,session_id uuid references private.work_checkin_sessions(id) on delete cascade,
 user_id uuid references public.profiles(id) on delete set null,actor_id uuid references public.profiles(id) on delete set null,
 action text not null,reason text not null default '',created_at timestamptz not null default now()
);
create table private.fajr_scanner_assignments (
 session_id uuid references private.fajr_sessions(id) on delete cascade,user_id uuid references public.profiles(id) on delete cascade,primary key(session_id,user_id)
);
create index work_checkin_assignments_user on private.work_checkin_assignments(user_id,session_id);
alter table private.connected_messages enable row level security;
alter table private.work_checkin_sessions enable row level security;
alter table private.work_checkin_assignments enable row level security;
alter table private.work_checkin_records enable row level security;
alter table private.work_checkin_audit enable row level security;
alter table private.fajr_scanner_assignments enable row level security;
revoke all on private.connected_messages,private.work_checkin_sessions,private.work_checkin_assignments,private.work_checkin_records,private.work_checkin_audit,private.fajr_scanner_assignments from public,anon,authenticated;

create function private.connected_owner() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=auth.uid() and is_active and is_owner);
$$;
create function private.work_checkin_eligible(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.account_feature_enabled('connected.attendance',p_user) and exists(select 1 from public.profiles p where id=p_user and is_active and
 (p.is_owner or cardinality(p.staff_kinds)>0 or cardinality(p.permissions)>0 or p.member_kind='volunteer' or exists(select 1 from public.learning_staff where user_id=p.id) or exists(select 1 from public.learning_department_heads where user_id=p.id)));
$$;
create function private.connected_contact(p_link uuid,p_actor uuid) returns uuid language sql stable security definer set search_path='' as $$
 select case when l.account_id=p_actor then l.linked_account_id else l.account_id end from private.account_links l
 where l.id=p_link and p_actor in(l.account_id,l.linked_account_id)
 and private.account_feature_enabled('connected.messages',l.account_id) and private.account_feature_enabled('connected.messages',l.linked_account_id);
$$;
create function public.get_connected_workspace_access() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.active_account(auth.uid()) then raise exception 'Active account required.';end if;
 return jsonb_build_object('ready',true,'messages',private.account_feature_enabled('connected.messages'),'attendance',private.work_checkin_eligible(auth.uid()),'attendance_admin',private.connected_owner(),'fajr_scanner',private.fajr_staff() or (private.work_checkin_eligible(auth.uid()) and exists(select 1 from private.fajr_scanner_assignments a join private.fajr_sessions s on s.id=a.session_id where a.user_id=auth.uid() and s.session_date>=(now() at time zone 'Europe/London')::date)));
end;$$;
create function public.read_connected_messages(p_link uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare other_id uuid;
begin
 other_id:=private.connected_contact(p_link,auth.uid());if other_id is null then raise exception 'Approved contact required.';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'mine',m.sender_id=auth.uid(),'body',m.body,'created_at',m.created_at) order by m.created_at,m.id)
 from(select * from private.connected_messages where link_id=p_link and ((sender_id=auth.uid() and recipient_id=other_id) or (recipient_id=auth.uid() and sender_id=other_id)) order by created_at desc,id desc limit 100)m),'[]'::jsonb);
end;$$;
create function public.send_connected_message(p_link uuid,p_body text,p_client_key uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare other_id uuid;result uuid;existing private.connected_messages;
begin
 if p_client_key is null or p_body is null or length(trim(p_body)) not between 1 and 2000 then raise exception 'Enter a message of up to 2000 characters.';end if;
 perform 1 from private.account_links where id=p_link for share;
 other_id:=private.connected_contact(p_link,auth.uid());if other_id is null then raise exception 'Approved contact required.';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,171));
 select * into existing from private.connected_messages where sender_id=auth.uid() and client_key=p_client_key;
 if found then
  if existing.link_id<>p_link or existing.recipient_id<>other_id or existing.body<>trim(p_body) then raise exception 'Message request changed.';end if;
  return existing.id;
 end if;
 if (select count(*) from private.connected_messages where sender_id=auth.uid() and created_at>now()-interval '1 minute')>=20 then raise exception 'Please wait before sending another message.';end if;
 insert into private.connected_messages(link_id,sender_id,recipient_id,body,client_key) values(p_link,auth.uid(),other_id,trim(p_body),p_client_key) returning id into result;return result;
end;$$;

create function public.create_work_checkin(p_title text,p_kind text,p_start timestamptz,p_end timestamptz,p_users uuid[],p_lat double precision default null,p_lon double precision default null,p_radius integer default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not private.connected_owner() then raise exception 'Attendance administration required.';end if;
 if p_title is null or length(trim(p_title)) not between 1 and 120 or p_kind is null or p_kind not in('staff','volunteer') or p_start is null or p_end is null or p_end<=p_start or p_end<=now() or p_start>now()+interval '366 days' or p_end>p_start+interval '24 hours' or p_users is null or cardinality(p_users) not between 1 and 100 or array_position(p_users,null) is not null or exists(select 1 from unnest(p_users) u where not private.work_checkin_eligible(u)) then raise exception 'Choose eligible people and a valid shift window.';end if;
 if not ((p_lat is null and p_lon is null and p_radius is null) or (p_lat is not null and p_lon is not null and p_radius is not null and p_lat between -90 and 90 and p_lon between -180 and 180 and p_radius between 50 and 500)) then raise exception 'Check the optional location settings.';end if;
 insert into private.work_checkin_sessions(title,kind,starts_at,ends_at,latitude,longitude,radius_m,created_by) values(trim(p_title),p_kind,p_start,p_end,p_lat,p_lon,p_radius,auth.uid()) returning id into result;
 insert into private.work_checkin_assignments select result,u from(select distinct unnest(p_users) u)x;
 insert into private.work_checkin_audit(session_id,actor_id,action) values(result,auth.uid(),'create');return result;
end;$$;
create function public.manage_work_checkins() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.connected_owner() then raise exception 'Attendance administration required.';end if;
 return jsonb_build_object('people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name) order by p.display_name,p.id) from public.profiles p where private.work_checkin_eligible(p.id)),'[]'::jsonb),
 'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'kind',s.kind,'starts_at',s.starts_at,'ends_at',s.ends_at,'opened',s.opened,'requires_location',s.radius_m is not null,
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',a.user_id,'name',p.display_name,'checked_in_at',r.checked_in_at,'checked_out_at',r.checked_out_at) order by p.display_name) from private.work_checkin_assignments a join public.profiles p on p.id=a.user_id left join private.work_checkin_records r on r.session_id=a.session_id and r.user_id=a.user_id where a.session_id=s.id),'[]'::jsonb)) order by s.starts_at desc) from(select * from private.work_checkin_sessions order by starts_at desc limit 60)s),'[]'::jsonb),
 'fajr_sessions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'date',s.session_date,'scanners',coalesce((select jsonb_agg(a.user_id) from private.fajr_scanner_assignments a where a.session_id=s.id),'[]'::jsonb)) order by s.session_date) from(select * from private.fajr_sessions where session_date>=(now() at time zone 'Europe/London')::date order by session_date limit 60)s),'[]'::jsonb));
end;$$;
create function public.my_work_checkins() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.work_checkin_eligible(auth.uid()) then raise exception 'Attendance access required.';end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.starts_at desc) from(select s.id,s.title,s.kind,s.starts_at,s.ends_at,(s.opened and s.ends_at>now()) opened,(s.radius_m is not null) requires_location,r.checked_in_at,r.checked_out_at from private.work_checkin_assignments a join private.work_checkin_sessions s on s.id=a.session_id left join private.work_checkin_records r on r.session_id=s.id and r.user_id=a.user_id where a.user_id=auth.uid() order by s.starts_at desc limit 60)x),'[]'::jsonb);
end;$$;
create function public.rotate_work_checkin(p_session uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare raw text:=replace(gen_random_uuid()::text,'-','');s private.work_checkin_sessions;
begin
 if not private.connected_owner() then raise exception 'Attendance administration required.';end if;
 update private.work_checkin_sessions set opened=true,token_digest=encode(sha256(convert_to(raw,'UTF8')),'hex'),token_expires_at=least(now()+interval '2 minutes',ends_at) where id=p_session and starts_at<=now()+interval '30 minutes' and ends_at>now() returning * into s;
 if not found then raise exception 'Open check-in close to the shift start.';end if;
 return jsonb_build_object('session_id',s.id,'token',raw,'expires_at',s.token_expires_at,'ends_at',s.ends_at);
end;$$;
create function public.refresh_work_checkin(p_session uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare raw text:=replace(gen_random_uuid()::text,'-','');s private.work_checkin_sessions;
begin
 if not private.connected_owner() then raise exception 'Attendance administration required.';end if;
 update private.work_checkin_sessions set opened=true,token_digest=encode(sha256(convert_to(raw,'UTF8')),'hex'),token_expires_at=least(now()+interval '2 minutes',ends_at) where id=p_session and opened and starts_at<=now()+interval '30 minutes' and ends_at>now() returning * into s;
 if not found then raise exception 'Open check-in close to the shift start.';end if;
 return jsonb_build_object('session_id',s.id,'token',raw,'expires_at',s.token_expires_at,'ends_at',s.ends_at);
end;$$;
create function public.close_work_checkin(p_session uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.connected_owner() then raise exception 'Attendance administration required.';end if;
 update private.work_checkin_sessions set opened=false,token_digest=null,token_expires_at=null where id=p_session;
 if not found then raise exception 'Shift unavailable.';end if;
 insert into private.work_checkin_audit(session_id,actor_id,action) values(p_session,auth.uid(),'close');
end;$$;
create function private.work_checkin_write(p_session uuid,p_person uuid,p_action text,p_source text,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.work_checkin_records;
begin
 if p_action is null or p_action not in('in','out') or not private.work_checkin_eligible(p_person) or not exists(select 1 from private.work_checkin_assignments where session_id=p_session and user_id=p_person) then raise exception 'Assigned attendance access required.';end if;
 insert into private.work_checkin_records(session_id,user_id) values(p_session,p_person) on conflict do nothing;
 select * into r from private.work_checkin_records where session_id=p_session and user_id=p_person for update;
 if p_action='out' and r.checked_in_at is null then raise exception 'Check in before checking out.';end if;
 if (p_action='in' and r.checked_in_at is null) or (p_action='out' and r.checked_out_at is null) then
 update private.work_checkin_records set checked_in_at=case when p_action='in' then now() else checked_in_at end,checked_out_at=case when p_action='out' then now() else checked_out_at end where session_id=p_session and user_id=p_person returning * into r;
 insert into private.work_checkin_audit(session_id,user_id,actor_id,action,reason) values(p_session,p_person,auth.uid(),p_source||'_'||p_action,coalesce(p_reason,''));
 end if;
 return jsonb_build_object('session_id',p_session,'checked_in_at',r.checked_in_at,'checked_out_at',r.checked_out_at);
end;$$;
create function public.record_work_checkin(p_session uuid,p_token text,p_action text,p_lat double precision default null,p_lon double precision default null,p_accuracy double precision default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare s private.work_checkin_sessions;distance_m double precision;
begin
 if not private.work_checkin_eligible(auth.uid()) or not exists(select 1 from private.work_checkin_assignments where session_id=p_session and user_id=auth.uid()) then raise exception 'Assigned attendance access required.';end if;
 if p_token is null or p_token !~ '^[0-9a-f]{32}$' then raise exception 'Scan the current QR.';end if;
 select * into s from private.work_checkin_sessions where id=p_session and opened and starts_at<=now()+interval '30 minutes' and ends_at>now() and token_expires_at>now() and token_digest=encode(sha256(convert_to(p_token,'UTF8')),'hex') for share;
 if not found then raise exception 'This QR has expired or the shift is closed.';end if;
 if s.radius_m is not null then
 if p_lat is null or p_lon is null or p_accuracy is null or not(p_lat between -90 and 90 and p_lon between -180 and 180 and p_accuracy between 0 and 100) then raise exception 'Location could not be confirmed. Ask the supervisor.';end if;
 distance_m:=6371000*acos(least(1.0,greatest(-1.0,sin(radians(s.latitude))*sin(radians(p_lat))+cos(radians(s.latitude))*cos(radians(p_lat))*cos(radians(s.longitude-p_lon)))));
 if distance_m+p_accuracy>s.radius_m then raise exception 'Location could not be confirmed. Ask the supervisor.';end if;
 end if;
 return private.work_checkin_write(p_session,auth.uid(),p_action,'qr','');
end;$$;
create function public.supervised_work_checkin(p_session uuid,p_person uuid,p_action text,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not private.connected_owner() then raise exception 'Attendance administration required.';end if;
 if p_reason is null or length(trim(p_reason)) not between 3 and 500 then raise exception 'Add a reason for supervised attendance.';end if;
 if not exists(select 1 from private.work_checkin_sessions where id=p_session and starts_at<=now()+interval '30 minutes' and ends_at>now()) then raise exception 'This shift is closed.';end if;
 return private.work_checkin_write(p_session,p_person,p_action,'supervised',trim(p_reason));
end;$$;
create function public.set_fajr_scanner(p_session uuid,p_user uuid,p_enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.connected_owner() then raise exception 'Attendance administration required.';end if;
 if p_enabled is null then raise exception 'Choose scanner access.';end if;
 if p_enabled then
 if not private.work_checkin_eligible(p_user) or not exists(select 1 from private.fajr_sessions where id=p_session and session_date>=(now() at time zone 'Europe/London')::date) then raise exception 'Choose an active scanner and upcoming morning.';end if;
 insert into private.fajr_scanner_assignments values(p_session,p_user) on conflict do nothing;
 else delete from private.fajr_scanner_assignments where session_id=p_session and user_id=p_user;end if;
end;$$;
create function public.my_fajr_scanner_sessions() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.active_account(auth.uid()) then raise exception 'Active account required.';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'date',s.session_date) order by s.session_date) from private.fajr_sessions s join private.fajr_seasons c on c.id=s.season_id where (private.fajr_staff() or (private.work_checkin_eligible(auth.uid()) and exists(select 1 from private.fajr_scanner_assignments a where a.session_id=s.id and a.user_id=auth.uid()))) and c.enabled and s.session_date=(now() at time zone 'Europe/London')::date and s.opened_at<=now() and s.closes_at>now()),'[]'::jsonb);
end;$$;
create or replace function public.checkin_fajr_pass(p_session uuid,p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare pass private.fajr_passes; target private.fajr_attendance; session private.fajr_sessions;
begin
  if not (private.fajr_staff() or (private.work_checkin_eligible(auth.uid()) and exists(select 1 from private.fajr_scanner_assignments where session_id=p_session and user_id=auth.uid()))) then raise exception 'Assigned Fajr scanner access required.';end if;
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
revoke all on function private.connected_owner(),private.work_checkin_eligible(uuid),private.connected_contact(uuid,uuid),private.work_checkin_write(uuid,uuid,text,text,text) from public,anon,authenticated;
revoke all on function public.get_connected_workspace_access(),
public.read_connected_messages(uuid),
public.send_connected_message(uuid,text,uuid),
public.create_work_checkin(text,text,timestamptz,timestamptz,uuid[],double precision,double precision,integer),
public.manage_work_checkins(),
public.my_work_checkins(),
public.rotate_work_checkin(uuid),public.refresh_work_checkin(uuid),
public.close_work_checkin(uuid),
public.record_work_checkin(uuid,text,text,double precision,double precision,double precision),
public.supervised_work_checkin(uuid,uuid,text,text),
public.set_fajr_scanner(uuid,uuid,boolean),
public.my_fajr_scanner_sessions() from public,anon;
grant execute on function public.get_connected_workspace_access(),
public.read_connected_messages(uuid),
public.send_connected_message(uuid,text,uuid),
public.create_work_checkin(text,text,timestamptz,timestamptz,uuid[],double precision,double precision,integer),
public.manage_work_checkins(),
public.my_work_checkins(),
public.rotate_work_checkin(uuid),public.refresh_work_checkin(uuid),
public.close_work_checkin(uuid),
public.record_work_checkin(uuid,text,text,double precision,double precision,double precision),
public.supervised_work_checkin(uuid,uuid,text,text),
public.set_fajr_scanner(uuid,uuid,boolean),
public.my_fajr_scanner_sessions() to authenticated;
commit;
