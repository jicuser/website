-- Staged learning operations. Requires the learning and account-section releases.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

create function private.department_manager(p_department text) returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce(p_department in ('adult','madrassah'),false) and private.learning_live()
    and private.active_account(auth.uid()) and
    (private.learning_owner() or exists(select 1 from public.learning_department_heads h
      where h.department=p_department and h.user_id=auth.uid()));
$$;

create function public.get_learning_operations_access() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.active_account(auth.uid()) then raise exception 'Active account required.';end if;
  return jsonb_build_object(
    'ready',true,
    'departments',coalesce((select jsonb_agg(d order by d) from unnest(array['adult','madrassah']) d where private.department_manager(d)),'[]'::jsonb),
    'teacher_qr',private.learning_live() and (private.learning_owner() or exists(
      select 1 from public.learning_courses c where not c.archived and private.teaches(c.id))),
    'student_qr',private.learning_live() and private.account_feature_enabled('learning.attendance') and exists(
      select 1 from public.learning_students s join public.learning_enrolments e on e.student_id=s.id
      join public.learning_courses c on c.id=e.course_id where s.user_id=auth.uid() and not s.archived and e.active and not c.archived)
  );
end;$$;

-- Only currently authorised departments are returned, with no unrelated profiles or contact data.
create function public.my_department_management() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not (private.department_manager('adult') or private.department_manager('madrassah'))
    then raise exception 'Department management required.';end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'department',d,
    'teachers',coalesce((select jsonb_agg(to_jsonb(t) order by t.display_name,t.id) from (
      select distinct p.id,p.display_name from public.learning_staff a
      join public.learning_courses c on c.id=a.course_id join public.profiles p on p.id=a.user_id
      where c.department=d and not c.archived and p.is_active)t),'[]'::jsonb),
    'courses',coalesce((select jsonb_agg(jsonb_build_object(
      'id',c.id,'title',c.title,'description',c.description,'capacity',c.capacity,'published',c.published,
      'students',(select count(*) from public.learning_enrolments e join public.learning_students s on s.id=e.student_id
        where e.course_id=c.id and e.active and not s.archived),
      'teachers',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'display_name',p.display_name,'role',a.role)
        order by p.display_name,p.id) from public.learning_staff a join public.profiles p on p.id=a.user_id
        where a.course_id=c.id and p.is_active),'[]'::jsonb),
      'sessions',(select count(*) from public.learning_sessions s where s.course_id=c.id),
      'upcoming',(select count(*) from public.learning_sessions s where s.course_id=c.id and s.starts_at>=now())
    ) order by c.title,c.id) from public.learning_courses c where c.department=d and not c.archived),'[]'::jsonb)
  ) order by d) from unnest(array['adult','madrassah']) d where private.department_manager(d)),'[]'::jsonb);
end;$$;

-- A head can create unpublished classes and edit their own department's course details,
-- but cannot publish, archive, move departments, change billing or approve admissions here.
create function public.save_department_course(p_id uuid,p_department text,p_title text,p_description text,p_capacity integer,p_expected jsonb default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare c public.learning_courses; inserted uuid; active_places integer;
begin
  if not private.department_manager(p_department) then raise exception 'Department management required.';end if;
  if p_id is null or p_title is null or length(trim(p_title)) not between 1 and 160
    or length(coalesce(p_description,''))>6000 or (p_capacity is not null and p_capacity not between 1 and 1000)
    then raise exception 'Check the course name, description and capacity.';end if;
  select * into c from public.learning_courses where id=p_id for update;
  if not found then
    if p_expected is not null then raise exception 'Course changed. Refresh before saving.';end if;
    insert into public.learning_courses(id,department,title,description,capacity,published)
      values(p_id,p_department,trim(p_title),coalesce(p_description,''),p_capacity,false)
      on conflict(id) do nothing returning id into inserted;
    if inserted is null then raise exception 'Course changed. Refresh before saving.';end if;
    return inserted;
  end if;
  if c.department<>p_department or c.archived then raise exception 'Department management required.';end if;
  if p_expected is null then
    if c.title=trim(p_title) and c.description=coalesce(p_description,'') and c.capacity is not distinct from p_capacity
      then return c.id;end if;
    raise exception 'Course changed. Refresh before saving.';
  end if;
  if p_expected is distinct from jsonb_build_object('title',c.title,'description',c.description,'capacity',c.capacity)
    then raise exception 'Course changed. Refresh before saving.';end if;
  select count(*) into active_places from public.learning_enrolments e where e.course_id=c.id and e.active;
  if p_capacity is not null and p_capacity<active_places then raise exception 'Capacity cannot be below the active enrolments.';end if;
  update public.learning_courses set title=trim(p_title),description=coalesce(p_description,''),capacity=p_capacity where id=c.id;
  return c.id;
end;$$;

-- Reuse an existing approved teaching account in the department, never grant general staff access.
create function public.set_department_teacher(p_course uuid,p_user uuid,p_enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare c public.learning_courses;
begin
  select * into c from public.learning_courses where id=p_course and not archived for update;
  if not found or not private.department_manager(c.department) then raise exception 'Department management required.';end if;
  if p_user is null or p_enabled is null then raise exception 'Choose a teacher and action.';end if;
  if p_enabled then
    if not private.active_account(p_user) or not exists(select 1 from public.learning_staff a
      join public.learning_courses source on source.id=a.course_id
      where a.user_id=p_user and source.department=c.department and not source.archived)
      then raise exception 'Choose an existing teacher in this department.';end if;
    insert into public.learning_staff(course_id,user_id,role) values(c.id,p_user,'teacher')
      on conflict(course_id,user_id) do nothing;
  else
    delete from public.learning_staff where course_id=c.id and user_id=p_user and role='teacher';
  end if;
end;$$;

create table private.class_qr_codes (
  session_id uuid primary key references public.learning_sessions(id) on delete cascade,
  token_digest text not null,
  expires_at timestamptz not null,
  opened_by uuid references public.profiles(id) on delete set null
);
alter table private.class_qr_codes enable row level security;
revoke all on private.class_qr_codes from public,anon,authenticated;

create function private.class_qr_end(p_starts timestamptz,p_ends timestamptz) returns timestamptz
language sql immutable set search_path='' as $$
  select least(coalesce(p_ends,p_starts+interval '2 hours'),p_starts+interval '8 hours');
$$;

create function public.list_class_qr_sessions() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.active_account(auth.uid()) or not private.learning_live() then raise exception 'Learning access required.';end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.starts_at,x.id) from (
    select s.id,c.title as course,s.title,s.starts_at,private.class_qr_end(s.starts_at,s.ends_at) as ends_at,
      private.teaches(c.id) as teacher,
      (private.account_feature_enabled('learning.attendance') and exists(select 1 from public.learning_enrolments e join public.learning_students st on st.id=e.student_id where e.course_id=c.id and e.active and st.user_id=auth.uid() and not st.archived)) as student,
      exists(select 1 from private.class_qr_codes q where q.session_id=s.id and q.expires_at>now()) as qr_open,
      (select a.status from public.learning_attendance a join public.learning_students st on st.id=a.student_id
        where a.session_id=s.id and st.user_id=auth.uid() and private.account_feature_enabled('learning.attendance') limit 1) as my_status
    from public.learning_sessions s join public.learning_courses c on c.id=s.course_id
    where not c.archived and private.class_qr_end(s.starts_at,s.ends_at)>now()-interval '1 day'
      and s.starts_at<=now()+interval '7 days'
      and (private.teaches(c.id) or (private.account_feature_enabled('learning.attendance') and exists(
        select 1 from public.learning_enrolments e join public.learning_students st on st.id=e.student_id
        where e.course_id=c.id and e.active and st.user_id=auth.uid() and not st.archived)))
    order by s.starts_at,s.id limit 100)x),'[]'::jsonb);
end;$$;

create function public.rotate_class_qr(p_session uuid,p_open boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.learning_sessions; raw text:=replace(gen_random_uuid()::text,'-',''); expiry timestamptz; result uuid;
begin
  if p_open is null then raise exception 'Choose a QR action.';end if;
  select ls.* into s from public.learning_sessions ls join public.learning_courses c on c.id=ls.course_id
    where ls.id=p_session and not c.archived and private.teaches(c.id) for share of ls,c;
  if not found then raise exception 'Class teaching permission required.';end if;
  if s.starts_at>now()+interval '15 minutes' or private.class_qr_end(s.starts_at,s.ends_at)<=now()
    then raise exception 'Open the QR close to the lesson start.';end if;
  expiry:=least(now()+interval '2 minutes',private.class_qr_end(s.starts_at,s.ends_at));
  if p_open then
    insert into private.class_qr_codes(session_id,token_digest,expires_at,opened_by)
      values(s.id,encode(sha256(convert_to(raw,'UTF8')),'hex'),expiry,auth.uid())
      on conflict(session_id) do update set token_digest=excluded.token_digest,expires_at=excluded.expires_at,opened_by=excluded.opened_by
      returning session_id into result;
  else
    update private.class_qr_codes set token_digest=encode(sha256(convert_to(raw,'UTF8')),'hex'),expires_at=expiry,opened_by=auth.uid()
      where session_id=s.id returning session_id into result;
  end if;
  if result is null then raise exception 'This classroom QR is closed.';end if;
  return jsonb_build_object('session_id',s.id,'token',raw,'expires_at',expiry,'ends_at',private.class_qr_end(s.starts_at,s.ends_at));
end;$$;

create function public.close_class_qr(p_session uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.learning_sessions s join public.learning_courses c on c.id=s.course_id
    where s.id=p_session and not c.archived and private.teaches(c.id)) then raise exception 'Class teaching permission required.';end if;
  delete from private.class_qr_codes where session_id=p_session;
end;$$;

-- A student must sign in personally. Guardian links do not mark a child present.
-- Existing teacher marks, including absence, are never overridden by a QR.
create function public.record_class_qr(p_session uuid,p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.learning_sessions; student uuid; result text; inserted boolean;
begin
  if not private.learning_live() or not private.active_account(auth.uid()) or not private.account_feature_enabled('learning.attendance')
    then raise exception 'Student attendance access required.';end if;
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then raise exception 'Scan the current classroom QR.';end if;
  select ls.* into s from public.learning_sessions ls join public.learning_courses c on c.id=ls.course_id
    where ls.id=p_session and not c.archived for share of ls,c;
  if not found or s.starts_at>now()+interval '15 minutes' or private.class_qr_end(s.starts_at,s.ends_at)<=now()
    then raise exception 'This lesson is closed.';end if;
  select st.id into student from public.learning_students st join public.learning_enrolments e on e.student_id=st.id
    where st.user_id=auth.uid() and not st.archived and e.course_id=s.course_id and e.active for share of st,e;
  if student is null then raise exception 'Your own active class enrolment is required.';end if;
  perform 1 from private.class_qr_codes q where q.session_id=s.id and q.expires_at>now()
    and q.token_digest=encode(sha256(convert_to(p_token,'UTF8')),'hex') for share;
  if not found then raise exception 'This classroom QR has expired or closed.';end if;
  insert into public.learning_attendance(session_id,student_id,status,note,marked_by)
    values(s.id,student,'present','QR check-in',auth.uid())
    on conflict(session_id,student_id) do nothing returning status into result;
  inserted:=found;
  if not inserted then select status into result from public.learning_attendance where session_id=s.id and student_id=student;end if;
  return jsonb_build_object('session_id',s.id,'status',result,'recorded',inserted);
end;$$;

revoke all on function private.department_manager(text),private.class_qr_end(timestamptz,timestamptz) from public,anon,authenticated;
revoke all on function public.get_learning_operations_access(),public.my_department_management(),
  public.save_department_course(uuid,text,text,text,integer,jsonb),public.set_department_teacher(uuid,uuid,boolean),
  public.list_class_qr_sessions(),public.rotate_class_qr(uuid,boolean),public.close_class_qr(uuid),public.record_class_qr(uuid,text) from public,anon;
grant execute on function public.get_learning_operations_access(),public.my_department_management(),
  public.save_department_course(uuid,text,text,text,integer,jsonb),public.set_department_teacher(uuid,uuid,boolean),
  public.list_class_qr_sessions(),public.rotate_class_qr(uuid,boolean),public.close_class_qr(uuid),public.record_class_qr(uuid,text) to authenticated;
commit;
