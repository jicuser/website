-- Owner-controlled account metadata roundtrips. Imports never grant access or delete accounts.
begin;

alter table public.profiles
  add column member_kind text not null default 'member'
    check(member_kind in ('member','parent_guardian','student','volunteer')),
  add column roster_version integer not null default 1 check(roster_version>0);

create function private.bump_account_roster_version() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  new.roster_version:=old.roster_version+1;
  return new;
end;$$;
revoke all on function private.bump_account_roster_version() from public,anon,authenticated;
create trigger account_roster_version before update on public.profiles
  for each row execute function private.bump_account_roster_version();

create table private.account_roster_batches (
  request_key uuid primary key,
  actor_id uuid not null references public.profiles(id),
  body_hash text not null,
  affected_count integer not null,
  created_at timestamptz not null default now()
);
alter table private.account_roster_batches enable row level security;
revoke all on private.account_roster_batches from public,anon,authenticated;

create function public.owner_account_roster()
returns table(id uuid,roster_version integer,display_name text,member_kind text,email text,is_active boolean,is_owner boolean,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_active and p.is_owner)
    then raise exception 'Owner access is required to read or export account details.';end if;
  return query select p.id,p.roster_version,p.display_name,p.member_kind,u.email::text,p.is_active,p.is_owner,p.created_at
    from public.profiles p left join auth.users u on u.id=p.id order by p.id;
end;$$;
revoke all on function public.owner_account_roster() from public,anon;
grant execute on function public.owner_account_roster() to authenticated;

create function public.update_account_roster(p_rows jsonb,p_request_key uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare actor public.profiles; target public.profiles; entry jsonb;
  previous private.account_roster_batches; changed integer:=0; body_hash text;
begin
  if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and is_active and is_owner)
    then raise exception 'Owner access is required to update account details.';end if;
  if p_request_key is null or p_rows is null or jsonb_typeof(p_rows)<>'array'
    then raise exception 'Choose a valid reviewed account update.';end if;
  if jsonb_array_length(p_rows) not between 1 and 1000 or octet_length(p_rows::text)>1048576
    then raise exception 'Update between 1 and 1000 existing accounts at a time.';end if;
  for entry in select value from jsonb_array_elements(p_rows) loop
    if jsonb_typeof(entry)<>'object' then raise exception 'Each account update must be a complete row.';end if;
    if exists(select 1 from jsonb_object_keys(entry) k where k not in ('id','version','display_name','member_kind'))
      or not(entry ?& array['id','version','display_name','member_kind'])
      or jsonb_typeof(entry->'id')<>'string' or (entry->>'id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or jsonb_typeof(entry->'version')<>'number' or (entry->>'version') !~ '^[1-9][0-9]{0,8}$'
      or jsonb_typeof(entry->'display_name')<>'string' or char_length(trim(entry->>'display_name')) not between 1 and 120
      or (entry->>'display_name') ~ '[[:cntrl:]]'
      or jsonb_typeof(entry->'member_kind')<>'string' or (entry->>'member_kind') not in ('member','parent_guardian','student','volunteer')
      then raise exception 'Only a stable account ID, current version, name and recognised member type may be updated.';end if;
  end loop;
  if (select count(distinct value->>'id') from jsonb_array_elements(p_rows))<>jsonb_array_length(p_rows)
    then raise exception 'An account appears more than once. Use one row per account.';end if;
  -- Lock actor and every target in a single deterministic order, as access management does.
  perform 1 from public.profiles where id=auth.uid() or id in(select (value->>'id')::uuid from jsonb_array_elements(p_rows)) order by id for update;
  select * into actor from public.profiles where id=auth.uid();
  if not actor.is_active or not actor.is_owner then raise exception 'Active owner access is required.';end if;
  body_hash:=md5(p_rows::text);
  select * into previous from private.account_roster_batches where request_key=p_request_key;
  if found then
    if previous.actor_id=auth.uid() and previous.body_hash=body_hash then return previous.affected_count;end if;
    raise exception 'This request key belongs to another update. Refresh the preview.';
  end if;
  -- Every version is checked before any update. One conflict rolls back the entire batch.
  for entry in select value from jsonb_array_elements(p_rows) loop
    select * into target from public.profiles where id=(entry->>'id')::uuid;
    if not found then raise exception 'Account % no longer exists. Export the current accounts again.',entry->>'id';end if;
    if target.roster_version<>(entry->>'version')::integer then raise exception 'Account % changed after export. Reload and preview again.',entry->>'id';end if;
  end loop;
  for entry in select value from jsonb_array_elements(p_rows) loop
    select * into target from public.profiles where id=(entry->>'id')::uuid;
    if target.display_name is distinct from trim(entry->>'display_name') or target.member_kind is distinct from entry->>'member_kind' then
      update public.profiles set display_name=trim(entry->>'display_name'),member_kind=entry->>'member_kind',updated_at=now() where id=target.id;
      insert into public.audit_log(actor_id,actor_name,table_name,record_id,action,old_data,new_data)
        values(auth.uid(),coalesce(actor.display_name,'Owner'),'profiles',target.id::text,'UPDATE_MEMBER_DETAILS',
          jsonb_build_object('display_name',target.display_name,'member_kind',target.member_kind,'version',target.roster_version),
          jsonb_build_object('display_name',trim(entry->>'display_name'),'member_kind',entry->>'member_kind','version',target.roster_version+1));
      changed:=changed+1;
    end if;
  end loop;
  insert into private.account_roster_batches(request_key,actor_id,body_hash,affected_count) values(p_request_key,auth.uid(),body_hash,changed);
  return changed;
end;$$;
revoke all on function public.update_account_roster(jsonb,uuid) from public,anon;
grant execute on function public.update_account_roster(jsonb,uuid) to authenticated;

commit;
