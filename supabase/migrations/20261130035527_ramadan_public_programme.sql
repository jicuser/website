-- Public Ramadan programme, kept beside its existing season and publication state.
begin;

alter table public.ramadan_seasons
  add column programme jsonb not null default '{}'::jsonb
    check(jsonb_typeof(programme)='object' and octet_length(programme::text)<=12000),
  add column programme_revision integer not null default 0 check(programme_revision>=0);

create function private.reset_ramadan_date_confirmation()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.start_date is distinct from old.start_date or new.day_count is distinct from old.day_count then
    new.programme:=jsonb_set(new.programme,'{dates_confirmed}','false'::jsonb,true);
    new.programme_revision:=old.programme_revision+1;
  end if;
  return new;
end;$$;
revoke all on function private.reset_ramadan_date_confirmation() from public,anon,authenticated;
create trigger ramadan_dates_require_confirmation before update of start_date,day_count
  on public.ramadan_seasons for each row execute function private.reset_ramadan_date_confirmation();

create function public.save_ramadan_programme(p_season uuid,p_programme jsonb,p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  current_row public.ramadan_seasons;
  saved public.ramadan_seasons;
  clean jsonb:='{}'::jsonb;
  field text;
  value text;
  maximum integer;
  arrival integer;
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
  update public.ramadan_seasons set programme=clean,programme_revision=programme_revision+1,updated_at=now()
    where id=p_season returning * into saved;
  perform private.calendar_audit('ramadan_seasons',p_season,'UPDATE');
  return jsonb_build_object('programme',saved.programme,'programme_revision',saved.programme_revision);
end;$$;
revoke all on function public.save_ramadan_programme(uuid,jsonb,integer) from public,anon,authenticated;
grant execute on function public.save_ramadan_programme(uuid,jsonb,integer) to authenticated;

-- ramadan_calendar_public already selects only the published season with to_jsonb;
-- its existing public allow-list for sponsorship details and names is unchanged.
commit;
