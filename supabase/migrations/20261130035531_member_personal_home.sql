-- Personal plans belong to the signed-in member. They do not grant staff or family access.
begin;
create table private.member_journeys (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null check(subject='self' or subject ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  data jsonb not null default '{}'::jsonb check(jsonb_typeof(data)='object' and octet_length(data::text)<=131072),
  version integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key(owner_id,subject)
);
alter table private.member_journeys enable row level security;
revoke all on private.member_journeys from public,anon,authenticated;

create function private.member_subject_access(p_subject text) returns boolean
language sql stable security definer set search_path='' as $$
  select private.active_account(auth.uid()) and case
    when p_subject='self' then true
    when p_subject ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then private.own_student(p_subject::uuid)
    else false end;
$$;
revoke all on function private.member_subject_access(text) from public,anon,authenticated;

create function public.read_member_journey(p_subject text default 'self') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare j private.member_journeys;
begin
  if not coalesce(private.member_subject_access(p_subject),false) then raise exception 'Active account or linked family access required.';end if;
  select * into j from private.member_journeys where owner_id=auth.uid() and subject=p_subject;
  return jsonb_build_object('subject',p_subject,'data',coalesce(j.data,'{}'::jsonb),'version',coalesce(j.version,0),'updated_at',j.updated_at);
end;$$;
revoke all on function public.read_member_journey(text) from public,anon;
grant execute on function public.read_member_journey(text) to authenticated;

create function public.save_member_journey(p_subject text,p_section text,p_value jsonb,p_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare j private.member_journeys; pair record; plan_pair record; day_value jsonb; plan_days integer; a jsonb;
begin
  if not coalesce(private.member_subject_access(p_subject),false) then raise exception 'Active account or linked family access required.';end if;
  if p_section is null or p_section not in ('preferences','quran','fajr','qada') or p_value is null
     or jsonb_typeof(p_value)<>'object' or octet_length(p_value::text)>65536 or p_version is null or p_version<0
    then raise exception 'Check the personal plan before saving.';end if;
  if p_section='preferences' then
    if coalesce(p_value->>'ageBand','unset') not in ('unset','adult','teen','child') then raise exception 'Choose an age group.';end if;
    p_value:=jsonb_build_object('ageBand',coalesce(p_value->>'ageBand','unset'));
  end if;
  if p_section='qada' then
    if exists(select 1 from jsonb_object_keys(p_value) k where k not in ('fajr','dhuhr','asr','maghrib','isha','witr')) then raise exception 'Choose a recognised prayer.';end if;
    for pair in select * from jsonb_each(p_value) loop
      if jsonb_typeof(pair.value)<>'number' or pair.value::text !~ '^[0-9]{1,6}$' or (pair.value::text)::integer>100000 then raise exception 'Use a whole number between 0 and 100000.';end if;
    end loop;
  end if;
  if p_section='fajr' then
    if exists(select 1 from jsonb_object_keys(p_value) k where k not in ('version','goal','days','lessons'))
      or (p_value ? 'version' and p_value->'version'<>'1'::jsonb)
      or (p_value ? 'goal' and p_value->'goal' not in ('7'::jsonb,'14'::jsonb))
      or (p_value ? 'days' and jsonb_typeof(p_value->'days')<>'array')
      or (p_value ? 'lessons' and jsonb_typeof(p_value->'lessons')<>'array') then raise exception 'Check the Fajr journey.';end if;
    if jsonb_array_length(coalesce(p_value->'days','[]'::jsonb))>366 or jsonb_array_length(coalesce(p_value->'lessons','[]'::jsonb))>2 then raise exception 'Fajr journey is too large.';end if;
    for day_value in select * from jsonb_array_elements(coalesce(p_value->'days','[]'::jsonb)) loop
      if jsonb_typeof(day_value)<>'string' or trim(both '"' from day_value::text) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Check the Fajr journey dates.';end if;
      if (trim(both '"' from day_value::text))::date>(now() at time zone 'Europe/London')::date then raise exception 'A future day cannot be completed.';end if;
    end loop;
    if exists(select 1 from jsonb_array_elements_text(coalesce(p_value->'lessons','[]'::jsonb)) x where x is null or x not in ('dawn','sunnah')) then raise exception 'Choose a Fajr lesson.';end if;
  end if;
  if p_section='quran' then
    if (select count(*) from jsonb_object_keys(p_value))>40 then raise exception 'Too many reading plans.';end if;
    for pair in select * from jsonb_each(p_value) loop
      if pair.key !~ '^[a-zA-Z0-9:_-]{1,100}$' or pair.key in ('__proto__','constructor','prototype') or jsonb_typeof(pair.value)<>'object' then raise exception 'Check the reading plan.';end if;
      if pair.key='reader' then
        if exists(select 1 from jsonb_object_keys(pair.value) k where k<>'savedVerse') then raise exception 'Check the reading bookmark.';end if;
        a:=pair.value->'savedVerse';
        if a is not null and a<>'null'::jsonb then
          if jsonb_typeof(a)<>'object' then raise exception 'Check the reading bookmark.';end if;
          if exists(select 1 from jsonb_object_keys(a) k where k not in ('surah','ayah')) or jsonb_typeof(a->'surah') is distinct from 'number' or jsonb_typeof(a->'ayah') is distinct from 'number' then raise exception 'Check the reading bookmark.';end if;
        end if;
        if a is not null and a<>'null'::jsonb and (jsonb_typeof(a)<>'object' or coalesce(a->>'surah','') !~ '^[0-9]{1,3}$' or coalesce(a->>'ayah','') !~ '^[0-9]{1,3}$') then raise exception 'Check the reading bookmark.';end if;
        if a is not null and a<>'null'::jsonb and ((a->>'surah')::integer not between 1 and 114 or (a->>'ayah')::integer not between 1 and 286) then raise exception 'Check the reading bookmark.';end if;
        if a is not null and a<>'null'::jsonb and (a->>'ayah')::integer>(array[7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6])[(a->>'surah')::integer] then raise exception 'Check the reading bookmark.';end if;
      else
        if exists(select 1 from jsonb_object_keys(pair.value) k where k not in ('activeDays','plans'))
          or (pair.value ? 'activeDays' and pair.value->'activeDays' not in ('29'::jsonb,'30'::jsonb,'60'::jsonb,'90'::jsonb))
          or (pair.value ? 'plans' and jsonb_typeof(pair.value->'plans')<>'object') then raise exception 'Check the reading plan pace.';end if;
        for plan_pair in select * from jsonb_each(coalesce(pair.value->'plans','{}'::jsonb)) loop
          if plan_pair.key not in ('29','30','60','90') or jsonb_typeof(plan_pair.value)<>'array' then raise exception 'Check the reading plan days.';end if;
          plan_days:=plan_pair.key::integer;
          if jsonb_array_length(plan_pair.value)>plan_days then raise exception 'Too many completed reading days.';end if;
          for day_value in select * from jsonb_array_elements(plan_pair.value) loop
            if jsonb_typeof(day_value)<>'number' or day_value::text !~ '^[0-9]{1,2}$' then raise exception 'Check the completed reading day.';end if;
            if (day_value::text)::integer not between 1 and plan_days then raise exception 'Check the completed reading day.';end if;
          end loop;
        end loop;
      end if;
    end loop;
  end if;
  insert into private.member_journeys(owner_id,subject) values(auth.uid(),p_subject) on conflict do nothing;
  select * into j from private.member_journeys where owner_id=auth.uid() and subject=p_subject for update;
  if j.version<>p_version then raise exception 'Your progress changed in another window. Refresh before saving.';end if;
  update private.member_journeys set data=jsonb_set(data,array[p_section],p_value,true),version=version+1,updated_at=now()
    where owner_id=auth.uid() and subject=p_subject returning * into j;
  return jsonb_build_object('subject',p_subject,'data',j.data,'version',j.version,'updated_at',j.updated_at);
end;$$;
revoke all on function public.save_member_journey(text,text,jsonb,integer) from public,anon;
grant execute on function public.save_member_journey(text,text,jsonb,integer) to authenticated;

create function public.clear_member_journey(p_subject text,p_version integer) returns void
language plpgsql security definer set search_path='' as $$
declare j private.member_journeys;
begin
  if not coalesce(private.member_subject_access(p_subject),false) then raise exception 'Active account or linked family access required.';end if;
  insert into private.member_journeys(owner_id,subject) values(auth.uid(),p_subject) on conflict do nothing;
  select * into j from private.member_journeys where owner_id=auth.uid() and subject=p_subject for update;
  if j.version is distinct from p_version then raise exception 'Your progress changed. Refresh before clearing it.';end if;
  -- Keep a monotonically increasing version so a stale open tab cannot restore cleared data.
  update private.member_journeys set data='{}'::jsonb,version=version+1,updated_at=now() where owner_id=auth.uid() and subject=p_subject;
end;$$;
revoke all on function public.clear_member_journey(text,integer) from public,anon;
grant execute on function public.clear_member_journey(text,integer) to authenticated;

create function public.my_member_home() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not coalesce(private.active_account(auth.uid()),false) then raise exception 'Active account required.';end if;
  return jsonb_build_object(
    'membership_kind',(select coalesce(to_jsonb(p)->>'member_kind','member') from public.profiles p where p.id=auth.uid()),
    'family',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'display_name',s.display_name) order by s.display_name)
      from public.learning_students s where private.own_student(s.id)),'[]'::jsonb),
    'activities',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from (
      select s.id,s.kind,s.status,s.created_at,coalesce(nullif(f.title,''),case s.kind when 'funeral' then 'Funeral support' when 'hall' then 'Hall booking' when 'ramadan' then 'Ramadan sponsorship' when 'madrassah' then 'Madrassah enquiry' else 'Your enquiry' end) as title
      from public.form_submissions s left join public.custom_forms f on f.id=s.custom_form_id
      where s.submitter_id=auth.uid() order by s.created_at desc limit 50) a),'[]'::jsonb),
    'courses',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'department',c.department,'student_id',s.id,'student_name',s.display_name))
      from public.learning_enrolments e join public.learning_students s on s.id=e.student_id join public.learning_courses c on c.id=e.course_id
      where e.active and not c.archived and private.own_student(s.id)),'[]'::jsonb),
    'fundraisers',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'slug',c.slug,'status',c.status))
      from public.community_campaigns c where c.owner_id=auth.uid()),'[]'::jsonb),
    'invoices',jsonb_build_object('count',(select count(*) from public.community_invoices where member_id=auth.uid() and status<>'draft'))
  );
end;$$;
revoke all on function public.my_member_home() from public,anon;
grant execute on function public.my_member_home() to authenticated;
commit;
