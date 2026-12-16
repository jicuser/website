-- Staged private account identity and username authentication.
-- Auth email and Supabase password remain the canonical identity and credential.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';

create table private.account_identity (
  account_id uuid primary key references public.profiles(id) on delete cascade,
  username text unique check(username is null or (username ~ '^[a-z0-9][a-z0-9_.-]{2,31}$' and username !~ '[_.-]{2}' and username not in ('admin','administrator','root','superadmin','support','jic','system'))),
  bio text not null default '' check(length(bio)<=500),
  affiliations text[] not null default '{}' check(cardinality(affiliations)<=10 and array_position(affiliations,null) is null
    and affiliations <@ array['member','staff','volunteer','committee','madrasah','teacher','student','parent','vip','other']::text[]),
  version integer not null default 0 check(version>=0),
  updated_at timestamptz not null default now()
);
alter table private.account_identity enable row level security;
revoke all on private.account_identity from public,anon,authenticated;

create table private.username_login_attempts (
  kind text not null check(kind in('name','source')),
  digest text not null check(digest ~ '^[0-9a-f]{64}$'),
  bucket bigint not null,
  attempts integer not null check(attempts>0),
  primary key(kind,digest,bucket)
);
create index username_login_attempts_bucket on private.username_login_attempts(bucket);
alter table private.username_login_attempts enable row level security;
revoke all on private.username_login_attempts from public,anon,authenticated;

create function private.account_identity_snapshot(p_account uuid,p_include_bio boolean) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('account_id',p_account,'username',i.username,
    'bio',case when p_include_bio then coalesce(i.bio,'') else '' end,
    'affiliations',coalesce(to_jsonb(i.affiliations),'[]'::jsonb),'version',coalesce(i.version,0))
  from (select p_account as id)x left join private.account_identity i on i.account_id=x.id;
$$;

create function public.get_account_identity(p_account uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare target uuid:=coalesce(p_account,auth.uid());
begin
  if not private.active_account(auth.uid()) or target is null or
    (target<>auth.uid() and not private.can_read_account_settings(target))
    then raise exception 'Account access required.';end if;
  return private.account_identity_snapshot(target,target=auth.uid());
end;$$;

create function private.normalise_login_name(p_username text) returns text
language plpgsql immutable set search_path='' as $$
declare name text:=nullif(lower(trim(coalesce(p_username,''))),'');
begin
  if name is not null and (name !~ '^[a-z0-9][a-z0-9_.-]{2,31}$' or name ~ '[_.-]{2}'
    or name in ('admin','administrator','root','superadmin','support','jic','system'))
    then raise exception 'Choose a username of 3–32 letters, numbers, dots, underscores or hyphens.';end if;
  return name;
end;$$;

create function private.lock_account_identity(p_account uuid,p_version integer) returns void
language plpgsql security definer set search_path='' as $$
declare v integer;
begin
  insert into private.account_identity(account_id) values(p_account) on conflict do nothing;
  select version into v from private.account_identity where account_id=p_account for update;
  if p_version is distinct from v then raise exception 'Profile changed. Refresh before saving.';end if;
end;$$;

create function public.save_my_account_identity(p_username text,p_bio text,p_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare name text:=private.normalise_login_name(p_username);
begin
  perform 1 from public.profiles where id=auth.uid() and is_active for update;
  if not found then raise exception 'Active account required.';end if;
  if p_bio is null or length(p_bio)>500 then raise exception 'Keep the biography within 500 characters.';end if;
  perform private.lock_account_identity(auth.uid(),p_version);
  begin
    update private.account_identity set username=name,bio=trim(p_bio),version=version+1,updated_at=now() where account_id=auth.uid();
  exception when unique_violation then raise exception 'That username is unavailable.';end;
  return private.account_identity_snapshot(auth.uid(),true);
end;$$;

create function public.save_managed_account_identity(p_account uuid,p_username text,p_affiliations text[],p_version integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare name text:=private.normalise_login_name(p_username); old_groups text[];
begin
  perform private.lock_account_settings(p_account);
  if p_affiliations is null or cardinality(p_affiliations)>10 or array_position(p_affiliations,null) is not null
    or not(p_affiliations <@ array['member','staff','volunteer','committee','madrasah','teacher','student','parent','vip','other']::text[])
    then raise exception 'Choose valid affiliations.';end if;
  perform private.lock_account_identity(p_account,p_version);
  select affiliations into old_groups from private.account_identity where account_id=p_account;
  begin
    update private.account_identity set username=name,affiliations=array(select distinct x from unnest(p_affiliations)x order by x),version=version+1,updated_at=now()
      where account_id=p_account;
  exception when unique_violation then raise exception 'That username is unavailable.';end;
  insert into public.audit_log(actor_id,actor_name,table_name,record_id,action,old_data,new_data)
    select auth.uid(),coalesce(display_name,'Staff'),'account_identity',p_account::text,'UPDATE',
      jsonb_build_object('affiliations',old_groups),jsonb_build_object('affiliations',p_affiliations) from public.profiles where id=auth.uid();
  return private.account_identity_snapshot(p_account,false);
end;$$;

-- Directory metadata only. Never use affiliations to grant access to student or staff data.
create function public.list_account_identities(p_accounts uuid[]) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.has_permission('users') or p_accounts is null or cardinality(p_accounts)>200
    then raise exception 'Account management required.';end if;
  return coalesce((select jsonb_agg(jsonb_build_object('account_id',i.account_id,'username',i.username,'affiliations',i.affiliations))
    from private.account_identity i where i.account_id=any(p_accounts)
      and (i.account_id=auth.uid() or private.can_read_account_settings(i.account_id))),'[]'::jsonb);
end;$$;

-- Service-only rate limiting, fixed five-minute buckets; keys are HMACs, never raw IPs.
create function public.claim_username_login_attempt(p_name_key text,p_source_key text) returns boolean
language plpgsql security definer set search_path='' as $$
declare b bigint:=floor(extract(epoch from clock_timestamp())/300); n integer; s integer;
begin
  if p_name_key is null or p_name_key !~ '^[0-9a-f]{64}$' or p_source_key is null or p_source_key !~ '^[0-9a-f]{64}$' then return false;end if;
  delete from private.username_login_attempts where bucket<b-2;
  insert into private.username_login_attempts(kind,digest,bucket,attempts) values('name',p_name_key,b,1)
    on conflict(kind,digest,bucket) do update set attempts=least(username_login_attempts.attempts+1,1000000) returning attempts into n;
  insert into private.username_login_attempts(kind,digest,bucket,attempts) values('source',p_source_key,b,1)
    on conflict(kind,digest,bucket) do update set attempts=least(username_login_attempts.attempts+1,1000000) returning attempts into s;
  return n<=10 and s<=40;
end;$$;

-- Never expose an email lookup to anonymous or authenticated clients.
create function public.resolve_username_login(p_username text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',u.id,'email',u.email) from private.account_identity i join auth.users u on u.id=i.account_id
  join public.profiles p on p.id=i.account_id where i.username=lower(trim(p_username)) and p.is_active
    and u.email_confirmed_at is not null and u.email is not null;
$$;

create or replace function public.get_my_account_access() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.active_account(auth.uid()) then raise exception 'Active account required.';end if;
  return private.account_settings_snapshot(auth.uid(),false)||jsonb_build_object('identity_supported',true);
end;$$;

revoke all on function private.account_identity_snapshot(uuid,boolean),private.normalise_login_name(text),private.lock_account_identity(uuid,integer) from public,anon,authenticated;
revoke all on function public.get_account_identity(uuid),public.save_my_account_identity(text,text,integer),public.save_managed_account_identity(uuid,text,text[],integer),public.list_account_identities(uuid[]) from public,anon;
grant execute on function public.get_account_identity(uuid),public.save_my_account_identity(text,text,integer),public.save_managed_account_identity(uuid,text,text[],integer),public.list_account_identities(uuid[]) to authenticated;
revoke all on function public.claim_username_login_attempt(text,text),public.resolve_username_login(text) from public,anon,authenticated;
grant execute on function public.claim_username_login_attempt(text,text),public.resolve_username_login(text) to service_role;
commit;
