-- Account sections narrow existing member access. Staff grants and family data
-- ownership remain independent. No existing account or learning link is changed.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create function private.valid_account_features(p_features jsonb) returns boolean
language sql immutable set search_path='' as $$
  select case when p_features is null or jsonb_typeof(p_features)<>'object' then false
    else octet_length(p_features::text)<=4096
    and not exists(select 1 from jsonb_each(p_features) e where jsonb_typeof(e.value)<>'boolean'
      or e.key not in ('personal','personal.quran','personal.fajr','personal.qada','personal.activities',
        'learning','learning.classes','learning.attendance','learning.records','learning.meetings','learning.resources',
        'forms','forms.submissions','finance','finance.invoices','certificates','certificates.issued','work','work.tasks','work.updates')) end;
$$;
create table private.account_sections (
  account_id uuid primary key references public.profiles(id) on delete cascade,
  features jsonb not null default '{}'::jsonb check(private.valid_account_features(features)),
  version integer not null default 0 check(version>=0),
  updated_at timestamptz not null default now()
);
create table private.account_links (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.profiles(id) on delete cascade,
  linked_account_id uuid not null references public.profiles(id) on delete cascade,
  relationship text not null check(relationship in ('family','parent','child','spouse','household')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  check(account_id<>linked_account_id)
);
create unique index account_links_pair on private.account_links(least(account_id,linked_account_id),greatest(account_id,linked_account_id));
create index account_links_reverse on private.account_links(linked_account_id);
alter table private.account_sections enable row level security;
alter table private.account_links enable row level security;
revoke all on private.account_sections,private.account_links from public,anon,authenticated;

create function private.account_feature_enabled(p_key text,p_account uuid default auth.uid()) returns boolean
language sql stable security definer set search_path='' as $$
  select private.active_account(p_account) and p_key in (
    'personal','personal.quran','personal.fajr','personal.qada','personal.activities',
    'learning','learning.classes','learning.attendance','learning.records','learning.meetings','learning.resources',
    'forms','forms.submissions','finance','finance.invoices','certificates','certificates.issued','work','work.tasks','work.updates')
    and coalesce((select coalesce((features->>split_part(p_key,'.',1))::boolean,true)
      and coalesce((features->>p_key)::boolean,true)
      from private.account_sections where account_id=p_account),true);
$$;

create function private.can_read_account_settings(p_account uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles a cross join public.profiles t
    where a.id=auth.uid() and t.id=p_account and a.is_active
      and (a.is_owner or ('users'=any(a.permissions) and not t.is_owner and t.permissions<@a.permissions)));
$$;
create function private.lock_account_settings(p_account uuid) returns void
language plpgsql security definer set search_path='' as $$
declare a public.profiles; t public.profiles;
begin
  perform 1 from public.profiles where id in (auth.uid(),p_account) order by id for update;
  select * into a from public.profiles where id=auth.uid();
  select * into t from public.profiles where id=p_account;
  if a.id is null or t.id is null or not a.is_active or not(a.is_owner or 'users'=any(a.permissions))
    then raise exception 'Account management permission required.'; end if;
  if a.id=t.id or t.is_owner then raise exception 'This account is protected.';end if;
  if not a.is_owner and not(t.permissions<@a.permissions)
    then raise exception 'You can only manage accounts within your permissions.';end if;
end;$$;
create function private.check_account_settings_version(p_account uuid,p_version integer) returns void
language plpgsql security definer set search_path='' as $$
declare current_version integer;
begin
  insert into private.account_sections(account_id) values(p_account) on conflict do nothing;
  select version into current_version from private.account_sections where account_id=p_account for update;
  if p_version is null or current_version<>p_version
    then raise exception 'This account changed in another window. Refresh before saving.';end if;
end;$$;
create function private.bump_account_settings(p_accounts uuid[]) returns void
language plpgsql security definer set search_path='' as $$
begin
  insert into private.account_sections(account_id,version)
    select id,1 from public.profiles where id=any(p_accounts) order by id
    on conflict(account_id) do update set version=account_sections.version+1,updated_at=now();
end;$$;

-- Existing pupil management can change guardian links too. Keep the shared
-- account version current so an old editor cannot remove a recreated link.
create function private.version_learning_account_links() returns trigger
language plpgsql security definer set search_path='' as $$
declare affected uuid[];
begin
  if tg_table_name='learning_guardians' then
    affected:=array[case when tg_op<>'INSERT' then old.user_id end,case when tg_op<>'DELETE' then new.user_id end];
  else
    if tg_op='UPDATE' and old.user_id is not distinct from new.user_id
      and old.guardian_id is not distinct from new.guardian_id and old.archived=new.archived
      and old.display_name=new.display_name then return null;end if;
    affected:=array[case when tg_op<>'INSERT' then old.user_id end,case when tg_op<>'INSERT' then old.guardian_id end,
      case when tg_op<>'DELETE' then new.user_id end,case when tg_op<>'DELETE' then new.guardian_id end]
      ||array(select user_id from public.learning_guardians where student_id=case when tg_op='DELETE' then old.id else new.id end);
  end if;
  perform private.bump_account_settings(affected);
  return null;
end;$$;
create trigger account_guardian_version after insert or update or delete on public.learning_guardians
  for each row execute function private.version_learning_account_links();
create trigger account_pupil_version after insert or update or delete on public.learning_students
  for each row execute function private.version_learning_account_links();

create function private.account_settings_snapshot(p_account uuid,p_manager boolean) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'features',coalesce((select features from private.account_sections where account_id=p_account),'{}'::jsonb),
    'version',coalesce((select version from private.account_sections where account_id=p_account),0),
    'can_manage_learning_links',p_manager and private.learning_owner(),
    'can_teach',private.learning_live() and private.active_account(p_account) and
      (exists(select 1 from public.profiles where id=p_account and is_owner)
        or exists(select 1 from public.learning_staff s join public.learning_courses c on c.id=s.course_id
          where s.user_id=p_account and not c.archived)
        or exists(select 1 from public.learning_department_heads where user_id=p_account)),
    'links',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'account_id',p.id,'display_name',p.display_name,
      'relationship',case when l.account_id=p_account then l.relationship when l.relationship='parent' then 'child'
        when l.relationship='child' then 'parent' else l.relationship end) order by p.display_name,l.id)
      from private.account_links l join public.profiles p on p.id=case when l.account_id=p_account then l.linked_account_id else l.account_id end
      where p_account in(l.account_id,l.linked_account_id)),'[]'::jsonb),
    'student_links',case when (p_manager and private.learning_owner()) or (not p_manager and private.account_feature_enabled('learning',p_account) and private.learning_live())
      then coalesce((select jsonb_agg(jsonb_build_object('student_id',s.id,'display_name',s.display_name,
        'kind',case when s.user_id=p_account then 'student' when s.guardian_id=p_account then 'primary_guardian' else 'guardian' end,
        'relationship',case when s.user_id=p_account then 'Student account' when s.guardian_id=p_account then 'Primary guardian' else g.relationship end,
        'removable',s.user_id is distinct from p_account and s.guardian_id is distinct from p_account)
        order by s.display_name,s.id)
        from public.learning_students s left join public.learning_guardians g on g.student_id=s.id and g.user_id=p_account
        where not s.archived and (s.user_id=p_account or s.guardian_id=p_account or g.user_id=p_account)),'[]'::jsonb)
      else '[]'::jsonb end
  );
$$;
create function public.get_my_account_access() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.active_account(auth.uid()) then raise exception 'Active account required.';end if;
  return private.account_settings_snapshot(auth.uid(),false);
end;$$;
create function public.get_account_access(p_account uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.can_read_account_settings(p_account) then raise exception 'Account management permission required.';end if;
  return private.account_settings_snapshot(p_account,true);
end;$$;
create function public.save_account_access(p_account uuid,p_features jsonb,p_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare previous jsonb;
begin
  perform private.lock_account_settings(p_account);
  if not coalesce(private.valid_account_features(p_features),false) then raise exception 'Choose recognised account sections.';end if;
  perform private.check_account_settings_version(p_account,p_version);
  select features into previous from private.account_sections where account_id=p_account;
  update private.account_sections set features=p_features,version=version+1,updated_at=now() where account_id=p_account;
  insert into public.audit_log(actor_id,actor_name,table_name,record_id,action,old_data,new_data)
    values(auth.uid(),coalesce((select display_name from public.profiles where id=auth.uid()),'Staff'),'account_sections',p_account::text,'UPDATE',previous,p_features);
  return private.account_settings_snapshot(p_account,true);
end;$$;

create function public.link_account(p_account uuid,p_linked_account uuid,p_relationship text,p_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link_id uuid;
begin
  if p_account is null or p_linked_account is null or p_account=p_linked_account then raise exception 'Choose two different accounts.';end if;
  perform 1 from public.profiles where id in(auth.uid(),p_account,p_linked_account) order by id for update;
  perform private.lock_account_settings(p_account);
  perform private.lock_account_settings(p_linked_account);
  if not(private.active_account(p_account) and private.active_account(p_linked_account)) then raise exception 'Choose active accounts.';end if;
  if p_relationship is null or p_relationship not in('family','parent','child','spouse','household') then raise exception 'Choose a relationship.';end if;
  perform private.check_account_settings_version(p_account,p_version);
  if exists(select 1 from private.account_links where p_account in(account_id,linked_account_id) and p_linked_account in(account_id,linked_account_id))
    then raise exception 'These accounts are already connected.';end if;
  insert into private.account_links(account_id,linked_account_id,relationship,created_by)
    values(p_account,p_linked_account,p_relationship,auth.uid()) returning id into link_id;
  perform private.bump_account_settings(array[p_account,p_linked_account]);
  insert into public.audit_log(actor_id,actor_name,table_name,record_id,action,new_data)
    values(auth.uid(),coalesce((select display_name from public.profiles where id=auth.uid()),'Staff'),'account_links',link_id::text,'INSERT',
      jsonb_build_object('account_id',p_account,'linked_account_id',p_linked_account,'relationship',p_relationship));
  return private.account_settings_snapshot(p_account,true);
end;$$;
create function public.unlink_account(p_account uuid,p_link_id uuid,p_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link private.account_links; other_id uuid;
begin
  select * into link from private.account_links where id=p_link_id and p_account in(account_id,linked_account_id);
  if not found then raise exception 'This connection is no longer available. Refresh the account.';end if;
  other_id:=case when link.account_id=p_account then link.linked_account_id else link.account_id end;
  perform 1 from public.profiles where id in(auth.uid(),p_account,other_id) order by id for update;
  perform private.lock_account_settings(p_account);
  perform private.lock_account_settings(other_id);
  perform private.check_account_settings_version(p_account,p_version);
  delete from private.account_links where id=p_link_id;
  if not found then raise exception 'This connection changed. Refresh the account.';end if;
  perform private.bump_account_settings(array[p_account,other_id]);
  insert into public.audit_log(actor_id,actor_name,table_name,record_id,action,old_data)
    values(auth.uid(),coalesce((select display_name from public.profiles where id=auth.uid()),'Staff'),'account_links',p_link_id::text,'DELETE',to_jsonb(link));
  return private.account_settings_snapshot(p_account,true);
end;$$;

create function public.list_account_link_students(p_search text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.learning_owner() then raise exception 'Learning management permission required.';end if;
  if length(coalesce(p_search,''))>120 then raise exception 'Search using a pupil name.';end if;
  return coalesce((select jsonb_agg(to_jsonb(s)) from(select id,display_name from public.learning_students
    where not archived and position(lower(trim(coalesce(p_search,''))) in lower(display_name))>0
    order by display_name,id limit 100)s),'[]'::jsonb);
end;$$;
create function public.link_account_student(p_account uuid,p_student uuid,p_relationship text,p_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare student public.learning_students;
begin
  perform private.lock_account_settings(p_account);
  if not private.learning_owner() then raise exception 'Learning management permission required.';end if;
  if not private.active_account(p_account) then raise exception 'Choose an active account.';end if;
  select * into student from public.learning_students where id=p_student and not archived for update;
  if not found then raise exception 'Choose a current pupil.';end if;
  if student.user_id=p_account or student.guardian_id=p_account
    or exists(select 1 from public.learning_guardians where student_id=p_student and user_id=p_account)
    then raise exception 'This account is already linked to the pupil.';end if;
  if p_relationship is null or length(trim(p_relationship)) not between 1 and 80 then raise exception 'Enter the guardian relationship.';end if;
  perform private.check_account_settings_version(p_account,p_version);
  insert into public.learning_guardians(student_id,user_id,relationship) values(p_student,p_account,trim(p_relationship));
  return private.account_settings_snapshot(p_account,true);
end;$$;
create function public.unlink_account_student(p_account uuid,p_student uuid,p_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform private.lock_account_settings(p_account);
  if not private.learning_owner() then raise exception 'Learning management permission required.';end if;
  perform 1 from public.learning_students where id=p_student for update;
  if exists(select 1 from public.learning_students where id=p_student and (user_id=p_account or guardian_id=p_account))
    then raise exception 'Manage the primary or student account link in the pupil record.';end if;
  perform private.check_account_settings_version(p_account,p_version);
  delete from public.learning_guardians where student_id=p_student and user_id=p_account;
  if not found then raise exception 'This pupil link changed. Refresh the account.';end if;
  return private.account_settings_snapshot(p_account,true);
end;$$;

-- Prevent direct API reads from bypassing the personal-account view controls.
-- Independent staff permissions continue to authorize staff management work.
create or replace function private.read_custom_submission(submission uuid,account uuid default auth.uid()) returns boolean
language sql stable security definer set search_path='' as $$
  select private.active_account(account) and exists(select 1 from public.form_submissions
    where id=submission and kind='custom' and (private.staff_custom_form(custom_form_id,account)
      or (submitter_id=account and private.account_feature_enabled('forms.submissions',account))));
$$;
create policy account_invoice_section on public.community_invoices as restrictive for select to authenticated
  using(private.has_permission('finance') or private.account_feature_enabled('finance.invoices'));
create policy account_payment_section on public.community_payments as restrictive for select to authenticated
  using(private.has_permission('finance') or private.account_feature_enabled('finance.invoices'));
create policy account_campaign_section on public.community_campaigns as restrictive for select to authenticated
  using(private.has_permission('fundraising') or (private.has_permission('finance') and status in('published','closed'))
    or private.account_feature_enabled('personal.activities'));
create or replace function private.read_task(task uuid,account uuid default auth.uid()) returns boolean
language sql stable security definer set search_path='' as $$
  select private.active_account(account) and exists(select 1 from public.work_tasks t join public.profiles p on p.id=account
    where t.id=task and (p.is_owner
      or exists(select 1 from public.form_submissions f where f.id=t.form_id and f.kind='custom' and private.manage_custom_form(f.custom_form_id,account))
      or ((t.assigned_to=account or t.created_by=account) and private.account_feature_enabled('work.tasks',account)))
    and (t.form_id is null or exists(select 1 from public.form_submissions f where f.id=t.form_id and
      case when f.kind='custom' then private.staff_custom_form(f.custom_form_id,account) else private.account_permission(account,'forms_'||f.kind) end)));
$$;
create policy account_update_section on public.user_notifications as restrictive for all to authenticated
  using(private.workspace_owner() or private.account_feature_enabled('work.updates'))
  with check(private.workspace_owner() or private.account_feature_enabled('work.updates'));
create or replace function private.read_fee(fee uuid,account uuid default auth.uid()) returns boolean
language sql stable security definer set search_path='' as $$
  select private.learning_live() and private.active_account(account) and exists(select 1 from public.fee_requests f where f.id=fee
    and (private.fee_source_staff(f.form_id,f.student_id,f.course_id,account)
      or (f.form_id is not null and private.staff_custom_submission(f.form_id,account))
      or (private.account_feature_enabled('finance.invoices',account) and
        ((f.form_id is not null and exists(select 1 from public.form_submissions s where s.id=f.form_id and s.kind='custom' and s.submitter_id=account))
          or (f.student_id is not null and private.own_student(f.student_id,account))))));
$$;

-- Pupil/course/enrolment rows are selector context for learning views and fees.
-- Detailed attendance, records, meetings and resources retain independent gates.
create function private.account_learning_context() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from unnest(array['learning.classes','learning.attendance','learning.records',
    'learning.meetings','learning.resources','finance.invoices']) as key where private.account_feature_enabled(key));
$$;
create policy account_course_section on public.learning_courses as restrictive for select to authenticated
  using(private.teaches(id) or private.account_learning_context());
create or replace function private.read_student(student uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select private.learning_owner() or (private.account_learning_context() and private.own_student(student))
    or exists(select 1 from public.learning_students s join public.learning_enrolments e on e.student_id=s.id
      where s.id=student and not s.archived and e.active and private.teaches(e.course_id));
$$;
create policy account_enrolment_section on public.learning_enrolments as restrictive for select to authenticated
  using(private.teaches(course_id) or private.account_learning_context());
create policy account_session_section on public.learning_sessions as restrictive for select to authenticated
  using(private.teaches(course_id) or private.account_feature_enabled('learning.classes') or private.account_feature_enabled('learning.attendance'));
create policy account_attendance_section on public.learning_attendance as restrictive for select to authenticated
  using(exists(select 1 from public.learning_sessions s where s.id=session_id and private.teaches(s.course_id))
    or private.account_feature_enabled('learning.attendance'));
create policy account_record_section on public.learning_records as restrictive for select to authenticated
  using(private.teaches(course_id) or private.account_feature_enabled('learning.records'));
create policy account_meeting_section on public.learning_meetings as restrictive for select to authenticated
  using(private.teaches(course_id) or private.account_feature_enabled('learning.meetings'));
create policy account_resource_section on public.learning_resources as restrictive for select to authenticated
  using(private.teaches(course_id) or private.account_feature_enabled('learning.resources'));
create policy account_contribution_section on public.student_contributions as restrictive for select to authenticated
  using(private.teaches(course_id) or private.account_feature_enabled('learning.resources'));
create or replace function private.can_read_course_file(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
  select private.can_write_course_file(object_name) or exists(select 1 from public.learning_resources r
    where r.object_path=object_name and (private.teaches(r.course_id)
      or (private.account_feature_enabled('learning.resources') and r.published and private.read_course(r.course_id))));
$$;

-- Preserve the original validation functions privately, exposing guarded wrappers.
alter function public.read_member_journey(text) set schema private;
alter function private.read_member_journey(text) rename to read_member_journey_before_sections;
alter function public.save_member_journey(text,text,jsonb,integer) set schema private;
alter function private.save_member_journey(text,text,jsonb,integer) rename to save_member_journey_before_sections;
alter function public.my_member_home() set schema private;
alter function private.my_member_home() rename to my_member_home_before_sections;
alter function public.my_community_invoices() set schema private;
alter function private.my_community_invoices() rename to my_community_invoices_before_sections;
alter function public.save_community_campaign(uuid,jsonb,integer) set schema private;
alter function private.save_community_campaign(uuid,jsonb,integer) rename to save_community_campaign_before_sections;
revoke all on function private.read_member_journey_before_sections(text),private.save_member_journey_before_sections(text,text,jsonb,integer),
  private.my_member_home_before_sections(),private.my_community_invoices_before_sections(),private.save_community_campaign_before_sections(uuid,jsonb,integer) from public,anon,authenticated;

create function private.filter_member_journey(p_value jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb:=p_value; section text;
begin
  foreach section in array array['quran','fajr','qada'] loop
    if not private.account_feature_enabled('personal.'||section) then result:=jsonb_set(result,'{data}',(result->'data')-section);end if;
  end loop;
  return result;
end;$$;
create function public.read_member_journey(p_subject text default 'self') returns jsonb
language sql stable security definer set search_path='' as $$
  select private.filter_member_journey(private.read_member_journey_before_sections(p_subject));
$$;
create function public.save_member_journey(p_subject text,p_section text,p_value jsonb,p_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if p_section in('quran','fajr','qada') and not private.account_feature_enabled('personal.'||p_section)
    then raise exception 'This account section is disabled.';end if;
  return private.filter_member_journey(private.save_member_journey_before_sections(p_subject,p_section,p_value,p_version));
end;$$;
create function public.my_member_home() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  result:=private.my_member_home_before_sections();
  if not private.account_feature_enabled('personal.activities') then
    result:=result||jsonb_build_object('activities','[]'::jsonb,'fundraisers','[]'::jsonb);
  elsif not private.account_feature_enabled('forms.submissions') then result:=result||jsonb_build_object('activities','[]'::jsonb);end if;
  if not private.account_feature_enabled('learning.classes') then result:=result||jsonb_build_object('courses','[]'::jsonb);end if;
  if not private.account_feature_enabled('learning') then result:=result||jsonb_build_object('family','[]'::jsonb);end if;
  if not private.account_feature_enabled('finance.invoices') then result:=result||jsonb_build_object('invoices',jsonb_build_object('count',0));end if;
  return result;
end;$$;
create function public.my_community_invoices() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.account_feature_enabled('finance.invoices') then raise exception 'This account section is disabled.';end if;
  return private.my_community_invoices_before_sections();
end;$$;
create function public.save_community_campaign(p_id uuid,p_body jsonb,p_version integer default null) returns uuid
language plpgsql security definer set search_path='' as $$
begin
  if not(private.has_permission('fundraising') or private.account_feature_enabled('personal.activities'))
    then raise exception 'This account section is disabled.';end if;
  return private.save_community_campaign_before_sections(p_id,p_body,p_version);
end;$$;

create or replace function private.request_learning_meeting(p_student_id uuid,p_course_id uuid,p_notes text,p_proposed_at timestamptz) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  if not(private.teaches(p_course_id) or (private.account_feature_enabled('learning.meetings') and private.own_student(p_student_id)))
    or not exists(select 1 from public.learning_enrolments where course_id=p_course_id and student_id=p_student_id and active)
    then raise exception 'Student meeting access required';end if;
  insert into public.learning_meetings(student_id,course_id,notes,proposed_at,requested_by)
    values(p_student_id,p_course_id,p_notes,p_proposed_at,auth.uid()) returning id into result;return result;
end;$$;
create or replace function private.submit_student_contribution(p_student_id uuid,p_course_id uuid,p_title text,p_body text,p_kind text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  if not(private.teaches(p_course_id) or (private.account_feature_enabled('learning.resources') and private.own_student(p_student_id)))
    or not exists(select 1 from public.learning_enrolments where course_id=p_course_id and student_id=p_student_id and active)
    then raise exception 'Student work access required';end if;
  insert into public.student_contributions(student_id,course_id,title,body,kind,created_by)
    values(p_student_id,p_course_id,p_title,p_body,p_kind,auth.uid()) returning id into result;return result;
end;$$;
create or replace function private.set_learning_plan_complete(p_id uuid,p_complete boolean) returns void
language plpgsql security definer set search_path='' as $$
declare item public.learning_records;
begin
  select * into item from public.learning_records where id=p_id for update;
  if not found or item.kind<>'plan' or not private.read_learning_item(item.course_id,item.student_id,item.published)
    or not(private.teaches(item.course_id) or private.account_feature_enabled('learning.records'))
    then raise exception 'Learning plan access required';end if;
  update public.learning_records set completed_at=case when p_complete then now() end where id=p_id;
end;$$;

-- Optional certificate deployment remains optional. Update it only if installed.
-- Its staged install also checks account sections, so either deployment order works.
do $optional$ begin
  if to_regclass('public.certificates') is not null then
    execute 'create policy account_certificate_section on public.certificates as restrictive for select to authenticated using(private.has_permission(''certificates'') or private.account_feature_enabled(''certificates.issued''))';
    execute 'create policy account_certificate_request_section on public.certificate_requests as restrictive for select to authenticated using(private.has_permission(''certificates'') or private.account_feature_enabled(''certificates.issued''))';
    execute 'alter function private.request_certificate(text,text,date,text,uuid) rename to request_certificate_before_sections';
    execute 'revoke all on function private.request_certificate_before_sections(text,text,date,text,uuid) from public,anon,authenticated';
    execute $definition$
      create function private.request_certificate(p_kind text,p_recipient_name text,p_event_date date,p_notes text,p_client_key uuid)
      returns uuid language plpgsql security definer set search_path='' as $body$
      begin
        if not private.account_feature_enabled('certificates.issued') then raise exception 'This account section is disabled.';end if;
        return private.request_certificate_before_sections(p_kind,p_recipient_name,p_event_date,p_notes,p_client_key);
      end;$body$;
    $definition$;
    execute 'revoke all on function private.request_certificate(text,text,date,text,uuid) from public,anon';
    execute 'grant execute on function private.request_certificate(text,text,date,text,uuid) to authenticated,service_role';
  end if;
end;$optional$;

revoke all on function private.valid_account_features(jsonb),private.account_feature_enabled(text,uuid),private.can_read_account_settings(uuid),
  private.lock_account_settings(uuid),private.check_account_settings_version(uuid,integer),private.bump_account_settings(uuid[]),
  private.account_settings_snapshot(uuid,boolean),private.filter_member_journey(jsonb),private.account_learning_context(),
  private.version_learning_account_links() from public,anon,authenticated;
grant execute on function private.account_feature_enabled(text,uuid),private.account_learning_context() to authenticated,service_role;
revoke all on function public.get_my_account_access(),public.get_account_access(uuid),public.save_account_access(uuid,jsonb,integer),
  public.link_account(uuid,uuid,text,integer),public.unlink_account(uuid,uuid,integer),public.list_account_link_students(text),
  public.link_account_student(uuid,uuid,text,integer),public.unlink_account_student(uuid,uuid,integer),
  public.read_member_journey(text),public.save_member_journey(text,text,jsonb,integer),public.my_member_home(),public.my_community_invoices(),
  public.save_community_campaign(uuid,jsonb,integer) from public,anon;
grant execute on function public.get_my_account_access(),public.get_account_access(uuid),public.save_account_access(uuid,jsonb,integer),
  public.link_account(uuid,uuid,text,integer),public.unlink_account(uuid,uuid,integer),public.list_account_link_students(text),
  public.link_account_student(uuid,uuid,text,integer),public.unlink_account_student(uuid,uuid,integer),
  public.read_member_journey(text),public.save_member_journey(text,text,jsonb,integer),public.my_member_home(),public.my_community_invoices(),
  public.save_community_campaign(uuid,jsonb,integer) to authenticated;
commit;
