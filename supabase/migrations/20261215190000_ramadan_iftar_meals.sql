-- Date-specific public Iftar meal facts, using the existing season publication and editor.
-- This does not touch pledges, sponsorship records, bookings or permissions.
begin;

alter table public.ramadan_seasons alter column programme set default '{"iftar_days":{}}'::jsonb;
update public.ramadan_seasons
set programme = programme || '{"iftar_days":{}}'::jsonb,
    programme_revision = programme_revision+1
where not programme ? 'iftar_days';

create or replace function private.reset_ramadan_date_confirmation()
returns trigger language plpgsql set search_path='' as $$
declare
  retained_meals jsonb;
begin
  if new.start_date is distinct from old.start_date or new.day_count is distinct from old.day_count then
    new.programme:=jsonb_set(new.programme,'{dates_confirmed}','false'::jsonb,true);
    select coalesce(jsonb_object_agg(entry.key,entry.value),'{}'::jsonb) into retained_meals
    from jsonb_each(coalesce(new.programme->'iftar_days','{}'::jsonb)) entry
    where exists (
      select from generate_series(0,new.day_count-1) as day_offset(n)
      where to_char(new.start_date+day_offset.n,'YYYY-MM-DD')=entry.key
    );
    new.programme:=jsonb_set(new.programme,'{iftar_days}',retained_meals,true);
    new.programme_revision:=old.programme_revision+1;
  end if;
  return new;
end;$$;

create or replace function public.save_ramadan_programme(p_season uuid,p_programme jsonb,p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  current_row public.ramadan_seasons;
  saved public.ramadan_seasons;
  clean jsonb:='{}'::jsonb;
  field text;
  value text;
  maximum integer;
  arrival integer;
  meals jsonb;
  meal_date text;
  meal jsonb;
  date_in_range boolean;
  menu text;
  people_count integer;
  meal_cost integer;
  clean_meals jsonb := '{}'::jsonb;
begin
  if auth.uid() is null or not(private.has_permission('fundraising') or private.has_permission('finance')) then
    raise exception 'Ramadan management access required.';
  end if;
  if p_programme is null or jsonb_typeof(p_programme)<>'object' or octet_length(p_programme::text)>12000
     or p_expected_revision is null or p_expected_revision<0 then
    raise exception 'Provide a valid Ramadan programme and revision.';
  end if;
  select * into current_row from public.ramadan_seasons where id=p_season for update;
  if not found then raise exception 'This Ramadan no longer exists.';end if;
  if current_row.programme_revision<>p_expected_revision then
    raise exception 'This Ramadan programme changed in another editor. Reload before saving.';
  end if;
  foreach field in array array['iftar_location','iftar_details','taraweeh_details','announcement'] loop
    maximum:=case field when 'iftar_location' then 180 when 'iftar_details' then 1000 else 600 end;
    if jsonb_typeof(p_programme->field) is distinct from 'string' then raise exception 'Enter valid programme text.';end if;
    value:=trim(p_programme->>field);
    if char_length(value)>maximum then raise exception 'Programme text exceeds its length limit.';end if;
    clean:=clean||jsonb_build_object(field,value);
  end loop;
  foreach field in array array['dates_confirmed','reading_plan_enabled','prayer_space_enabled'] loop
    if jsonb_typeof(p_programme->field) is distinct from 'boolean' then raise exception 'Choose a valid programme option.';end if;
    clean:=clean||jsonb_build_object(field,(p_programme->>field)::boolean);
  end loop;
  if p_programme->'iftar_arrival_minutes' is not null and p_programme->'iftar_arrival_minutes'<>'null'::jsonb then
    if jsonb_typeof(p_programme->'iftar_arrival_minutes')<>'number' or (p_programme->>'iftar_arrival_minutes')!~'^\d+$' then
      raise exception 'Enter whole minutes before Maghrib.';
    end if;
    arrival:=(p_programme->>'iftar_arrival_minutes')::integer;
    if arrival<0 or arrival>120 then raise exception 'Arrival must be 0 to 120 minutes before Maghrib.';end if;
  end if;
  clean:=clean||jsonb_build_object('iftar_arrival_minutes',arrival);
  meals := coalesce(p_programme->'iftar_days', current_row.programme->'iftar_days', '{}'::jsonb);
  if jsonb_typeof(meals) <> 'object' then raise exception 'Choose valid Iftar meal dates.'; end if;
  if (select count(*) from jsonb_each(meals)) > 30 then raise exception 'Enter no more than 30 Iftar days.'; end if;
  for meal_date, meal in select entry.key,entry.value from jsonb_each(meals) entry loop
    select exists (
      select from generate_series(0,current_row.day_count-1) as day_offset(n)
      where to_char(current_row.start_date+day_offset.n,'YYYY-MM-DD')=meal_date
    ) into date_in_range;
    if not date_in_range or jsonb_typeof(meal)<>'object' then
      raise exception 'Choose an Iftar meal date within this Ramadan.';
    end if;

    if coalesce(jsonb_typeof(meal->'menu'),'null') not in ('null','string') then
      raise exception 'Enter the Iftar dishes as text.';
    end if;
    menu := coalesce(trim(meal->>'menu'),'');
    if char_length(menu)>180 then raise exception 'Keep Iftar dishes within 180 characters.'; end if;

    people_count := null;
    meal_cost := null;
    if coalesce(jsonb_typeof(meal->'people'),'null')<>'null' then
      if jsonb_typeof(meal->'people')<>'number' or (meal->>'people') !~ '^[1-9][0-9]{0,4}$' then
        raise exception 'Enter between 1 and 10000 people served.';
      end if;
      people_count := (meal->>'people')::integer;
      if people_count>10000 then raise exception 'Enter between 1 and 10000 people served.'; end if;
    end if;
    if coalesce(jsonb_typeof(meal->'cost_pence'),'null')<>'null' then
      if jsonb_typeof(meal->'cost_pence')<>'number' or (meal->>'cost_pence') !~ '^[1-9][0-9]{0,7}$' then
        raise exception 'Enter a meal cost between 1p and £100,000.';
      end if;
      meal_cost := (meal->>'cost_pence')::integer;
      if meal_cost>10000000 then raise exception 'Enter a meal cost between 1p and £100,000.'; end if;
    end if;

    if menu<>'' or people_count is not null or meal_cost is not null then
      clean_meals := clean_meals || jsonb_build_object(meal_date,jsonb_build_object('menu',menu,'people',people_count,'cost_pence',meal_cost));
    end if;
  end loop;
  clean := clean || jsonb_build_object('iftar_days',clean_meals);
  update public.ramadan_seasons set programme=clean,programme_revision=programme_revision+1,updated_at=now()
    where id=p_season returning * into saved;
  perform private.calendar_audit('ramadan_seasons',p_season,'UPDATE');
  return jsonb_build_object('programme',saved.programme,'programme_revision',saved.programme_revision);
end;$$;
revoke all on function public.save_ramadan_programme(uuid,jsonb,integer) from public,anon,authenticated;
grant execute on function public.save_ramadan_programme(uuid,jsonb,integer) to authenticated;

commit;
