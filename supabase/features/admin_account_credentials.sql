-- Administrator-managed native Auth credentials. Deploy after account_identity.sql.
-- No password, password hash, invitation credential or session is stored here.
-- Operation and lease UUIDs coordinate retries; they do not authenticate a user.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- Keep the existing request status, delivery checks and pending-email index.
-- A held request remains pending in storage, so duplicate submissions continue
-- to use the established unique index. Review responses project its UI status.
alter table public.account_access_requests
  add column on_hold boolean not null default false,
  add column uses_admin_credentials boolean not null default false,
  add column archived_at timestamptz,
  add column archived_by uuid references public.profiles(id) on delete set null,
  add constraint account_requests_archive_status_check
    check (archived_at is null or status='rejected');

create table private.account_credential_operations (
  operation_id uuid primary key,
  actor_id uuid not null references public.profiles(id),
  kind text not null check(kind in ('create_account','set_credentials')),
  request_id uuid references public.account_access_requests(id) on delete set null,
  target_id uuid references public.profiles(id) on delete set null,
  username text not null,
  display_name text not null default '',
  login_email text not null,
  permissions text[] not null default '{}',
  staff_kinds text[] not null default '{}',
  password_requested boolean not null,
  identity_version integer not null default 0,
  creation_nonce uuid not null default gen_random_uuid(),
  status text not null default 'pending' check(status in ('pending','prepared','completed')),
  lease_token uuid,
  lease_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index account_credentials_reserved_username
  on private.account_credential_operations(username) where status <> 'completed';
create unique index account_credentials_reserved_target
  on private.account_credential_operations(target_id) where target_id is not null and status <> 'completed';
create unique index account_credentials_reserved_request
  on private.account_credential_operations(request_id) where request_id is not null and status <> 'completed';
alter table private.account_credential_operations enable row level security;
revoke all on private.account_credential_operations from public,anon,authenticated;

-- Match the existing account-manager hierarchy. Only an active owner may edit
-- their own credentials; all other self-edits and every other owner are protected.
create function private.lock_admin_credentials(p_actor uuid,p_target uuid default null)
returns public.profiles language plpgsql security definer set search_path='' as $$
declare a public.profiles; t public.profiles;
begin
  perform 1 from public.profiles where id in(p_actor,p_target) order by id for update;
  select * into a from public.profiles where id=p_actor;
  if a.id is null or not a.is_active or not(a.is_owner or 'users'=any(a.permissions))
    then raise exception 'Account management permission required.';end if;
  if p_target is not null then
    select * into t from public.profiles where id=p_target;
    if t.id is null then raise exception 'Account not found.';end if;
    if (a.id=t.id and not a.is_owner) or (a.id<>t.id and t.is_owner)
      then raise exception 'This account is protected.';end if;
    if not a.is_owner and not(t.permissions<@a.permissions)
      then raise exception 'You can only manage accounts within your permissions.';end if;
  end if;
  return a;
end;$$;

create function private.lock_login_name(p_username text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_username is not null then
    perform pg_advisory_xact_lock(hashtextextended('jic.account.username.'||p_username,0));
  end if;
end;$$;

create function private.guard_reserved_login_name() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform private.lock_login_name(new.username);
  if exists(select 1 from private.account_credential_operations o where o.status<>'completed'
    and o.username=new.username and o.target_id is distinct from new.account_id)
    then raise exception 'That username is unavailable.';end if;
  return new;
end;$$;
create trigger account_identity_reserved_username before insert or update of username
  on private.account_identity for each row execute function private.guard_reserved_login_name();

-- A member can update their private biography, never their login alias.
create or replace function public.save_my_account_identity(p_username text,p_bio text,p_version integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare name text:=private.normalise_login_name(p_username); current_name text;
begin
  perform 1 from public.profiles where id=auth.uid() and is_active for update;
  if not found then raise exception 'Active account required.';end if;
  if p_bio is null or length(p_bio)>500 then raise exception 'Keep the biography within 500 characters.';end if;
  if exists(select 1 from private.account_credential_operations where target_id=auth.uid() and status<>'completed')
    then raise exception 'An account credential update is in progress.';end if;
  perform private.lock_account_identity(auth.uid(),p_version);
  select username into current_name from private.account_identity where account_id=auth.uid();
  if name is distinct from current_name then raise exception 'Ask an administrator to change your username.';end if;
  update private.account_identity set bio=trim(p_bio),version=version+1,updated_at=now() where account_id=auth.uid();
  return private.account_identity_snapshot(auth.uid(),true);
end;$$;

-- Preserve the existing managed identity editor, including its hierarchy checks,
-- while an in-flight native credential update owns the target identity version.
alter function public.save_managed_account_identity(uuid,text,text[],integer) rename to save_managed_account_identity_before_credentials;
alter function public.save_managed_account_identity_before_credentials(uuid,text,text[],integer) set schema private;
revoke all on function private.save_managed_account_identity_before_credentials(uuid,text,text[],integer) from public,anon,authenticated;
create function public.save_managed_account_identity(p_account uuid,p_username text,p_affiliations text[],p_version integer)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform private.lock_account_settings(p_account);
  if exists(select 1 from private.account_credential_operations where target_id=p_account and status<>'completed')
    then raise exception 'An account credential update is in progress.';end if;
  return private.save_managed_account_identity_before_credentials(p_account,p_username,p_affiliations,p_version);
end;$$;
revoke all on function public.save_managed_account_identity(uuid,text,text[],integer) from public,anon;
grant execute on function public.save_managed_account_identity(uuid,text,text[],integer) to authenticated;

create function private.credential_context(p_operation uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('operation_id',operation_id,'kind',kind,'request_id',request_id,
    'target_id',target_id,'username',username,'email',login_email,'display_name',display_name,
    'creation_nonce',creation_nonce,'status',status,'password_requested',password_requested)
  from private.account_credential_operations where operation_id=p_operation;
$$;

create function public.claim_admin_credential_operation(
  p_actor uuid,p_operation uuid,p_kind text,p_request uuid,p_account uuid,p_username text,
  p_display_name text,p_email text,p_permissions text[],p_kinds text[],p_password_requested boolean,p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.profiles; t public.profiles; r public.account_access_requests; u auth.users;
  o private.account_credential_operations; name text:=private.normalise_login_name(p_username);
  v_email text; display text; grants text[]; kinds text[]; v_version integer;
begin
  if p_operation is null or p_token is null or p_kind not in ('create_account','set_credentials') or p_kind is null
    or name is null or p_password_requested is null then raise exception 'Choose valid account details.';end if;
  -- Request-first lock order agrees with the existing request review workflow.
  if p_request is not null then
    select * into r from public.account_access_requests where id=p_request for update;
    if not found then raise exception 'Account request not found.';end if;
  end if;
  a:=private.lock_admin_credentials(p_actor,case when p_kind='set_credentials' then p_account else null end);
  perform private.lock_login_name(name);
  select * into o from private.account_credential_operations where operation_id=p_operation for update;
  -- A refreshed form may lose its local operation UUID. Recover only this same
  -- administrator's matching unfinished operation; canonical fields are checked below.
  if o.operation_id is null then
    select * into o from private.account_credential_operations
      where username=name and status<>'completed' and actor_id=p_actor and kind=p_kind
        and request_id is not distinct from p_request
        and (p_kind='create_account' or target_id is not distinct from p_account) for update;
    if o.operation_id is not null then p_operation:=o.operation_id;end if;
  end if;
  if o.operation_id is not null then
    if o.actor_id<>p_actor or o.kind<>p_kind or o.request_id is distinct from p_request
      or (p_kind='set_credentials' and o.target_id is distinct from p_account)
      or o.username<>name or o.password_requested<>p_password_requested
      then raise exception 'This operation belongs to different account details.';end if;
    if o.status<>'completed' and o.lease_until>now() then raise exception 'This account update is still running. Try again shortly.';end if;
  end if;
  if p_kind='create_account' then
    if p_account is not null or not p_password_requested then raise exception 'Choose valid account details.';end if;
    if p_request is not null then
      if (o.operation_id is null and r.status<>'pending')
        or (o.operation_id is not null and o.status<>'completed' and (r.status<>'approving' or not r.uses_admin_credentials))
        or (o.status='completed' and (r.status<>'approved' or not r.uses_admin_credentials or r.auth_user_id is distinct from o.target_id))
        then raise exception 'This request has already been reviewed.';end if;
      display:=r.display_name; v_email:=lower(r.email);
    else
      display:=coalesce(nullif(trim(coalesce(p_display_name,'')),''),name); v_email:=nullif(lower(trim(coalesce(p_email,''))),'');
      if length(display) not between 2 and 120 or display ~ '[[:cntrl:]]'
        then raise exception 'Enter a name between 2 and 120 characters.';end if;
      if v_email is null then v_email:='jic-'||p_operation::text||'@example.invalid';end if;
    end if;
    if length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      then raise exception 'Enter a valid email address or leave it blank.';end if;
    grants:=array(select distinct x from unnest(p_permissions)x order by x);
    kinds:=array(select distinct x from unnest(p_kinds)x order by x);
    if p_permissions is null or p_kinds is null or array_position(p_permissions,null) is not null
      or array_position(p_kinds,null) is not null or cardinality(p_permissions)>22 or cardinality(p_kinds)>10
      or not(p_permissions<@array['content','media','events','announcements','prayer_times','team','livestream','tv','broadcast','forms_contact','forms_madrassah','forms_itikaaf','forms_manage','forms_custom','certificates','finance','fundraising','safeguarding','users','audit','delete_content']::text[])
      or not(p_kinds<@array['imam','teacher','volunteer','office','media','tv_team','treasurer','secretary','trustee','safeguarding_lead']::text[])
      then raise exception 'Choose valid account access.';end if;
    if not a.is_owner and not(grants<@a.permissions)
      then raise exception 'You can only manage accounts within your permissions.';end if;
    if o.operation_id is not null and (o.login_email<>v_email or o.display_name<>display or o.permissions<>grants or o.staff_kinds<>kinds)
      then raise exception 'This operation belongs to different account details.';end if;
    if o.status='completed' then return private.credential_context(o.operation_id);end if;
    if o.operation_id is null and exists(select 1 from auth.users where lower(auth.users.email)=v_email)
      then raise exception 'An account already uses that email. Open it in Accounts.';end if;
    if o.operation_id is not null then
      select * into u from auth.users where lower(auth.users.email)=v_email;
      if u.id is not null then
        if u.deleted_at is not null or u.raw_app_meta_data->>'jic_credential_operation' is distinct from o.operation_id::text
          or u.raw_app_meta_data->>'jic_credential_nonce' is distinct from o.creation_nonce::text
          then raise exception 'The account no longer matches this operation.';end if;
        -- Recover a native create whose response was lost before the bind RPC.
        perform private.lock_admin_credentials(p_actor,u.id);
        update private.account_credential_operations set target_id=u.id where operation_id=p_operation;
      end if;
    end if;
  else
    if p_account is null or p_request is not null then raise exception 'Choose an account.';end if;
    select * into t from public.profiles where id=p_account;
    if not t.is_active then raise exception 'Activate this account before changing its credentials.';end if;
    select lower(existing.email) into v_email from auth.users existing where existing.id=p_account and existing.deleted_at is null
      and (existing.banned_until is null or existing.banned_until<=now());
    if v_email is null then raise exception 'This account is unavailable.';end if;
    display:='';grants:='{}';kinds:='{}';
    if o.status='completed' then return private.credential_context(o.operation_id);end if;
  end if;
  if exists(select 1 from private.account_identity where username=name and account_id is distinct from p_account)
    then raise exception 'That username is unavailable.';end if;
  if o.operation_id is null then
    select coalesce((select version from private.account_identity where account_id=p_account),0) into v_version;
    begin
      insert into private.account_credential_operations(operation_id,actor_id,kind,request_id,target_id,username,
        display_name,login_email,permissions,staff_kinds,password_requested,identity_version)
      values(p_operation,p_actor,p_kind,p_request,p_account,name,display,v_email,grants,kinds,p_password_requested,v_version);
    exception when unique_violation then raise exception 'An account credential update is already pending. Retry the original update.';end;
    insert into public.audit_log(actor_id,actor_name,table_name,record_id,action,new_data)
      values(p_actor,a.display_name,'account_credentials',p_operation::text,'BEGIN',
        jsonb_build_object('kind',p_kind,'account_id',p_account,'request_id',p_request,'password_change',p_password_requested));
  end if;
  update private.account_credential_operations set lease_token=p_token,lease_until=now()+interval '5 minutes',updated_at=now()
    where operation_id=p_operation;
  if p_request is not null then
    update public.account_access_requests set status='approving',on_hold=false,delivery='manual_link',
      uses_admin_credentials=true,requested_permissions=grants,
      approved_staff_kinds=kinds,processing_token=p_token,processing_until=now()+interval '5 minutes',
      reviewed_by=coalesce(reviewed_by,p_actor),reviewed_at=coalesce(reviewed_at,now()) where id=p_request;
  end if;
  return private.credential_context(p_operation);
end;$$;

-- Bind only a user whose service-owned metadata proves that this operation
-- created it. An email collision can never reset or adopt another account.
create function public.prepare_admin_credential_operation(p_actor uuid,p_operation uuid,p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o private.account_credential_operations; a public.profiles; t public.profiles; u auth.users;
begin
  select * into o from private.account_credential_operations where operation_id=p_operation;
  if o.request_id is not null then perform 1 from public.account_access_requests where id=o.request_id for update;end if;
  if o.kind='create_account' then select * into u from auth.users where lower(email)=o.login_email;
  else select * into u from auth.users where id=o.target_id;end if;
  a:=private.lock_admin_credentials(p_actor,u.id);
  select * into o from private.account_credential_operations where operation_id=p_operation for update;
  if o.operation_id is null or o.actor_id<>p_actor or o.status='completed' or o.lease_token is distinct from p_token
    or o.lease_until is null or o.lease_until<=now() then raise exception 'This account update has changed. Refresh before continuing.';end if;
  if u.id is null or lower(u.email) is distinct from o.login_email or u.deleted_at is not null
    then raise exception 'The account no longer matches this operation.';end if;
  select * into t from public.profiles where id=u.id;
  if o.kind='create_account' then
    if u.raw_app_meta_data->>'jic_credential_operation' is distinct from o.operation_id::text
      or u.raw_app_meta_data->>'jic_credential_nonce' is distinct from o.creation_nonce::text
      or t.id is null or t.is_owner or cardinality(t.permissions)>0
      then raise exception 'The account no longer matches this operation.';end if;
    if not a.is_owner and not(o.permissions<@a.permissions)
      then raise exception 'You can only manage accounts within your permissions.';end if;
    if o.status='pending' then
      update public.profiles set is_active=false,updated_at=now() where id=u.id;
    elsif t.is_active then raise exception 'The account no longer matches this operation.';end if;
  elsif not t.is_active or (u.banned_until is not null and u.banned_until>now()) then
    raise exception 'This account is unavailable.';
  end if;
  if coalesce((select version from private.account_identity where account_id=u.id),0)<>o.identity_version
    then raise exception 'Profile changed. Refresh before saving.';end if;
  update private.account_credential_operations set target_id=u.id,status='prepared',updated_at=now() where operation_id=p_operation;
  return private.credential_context(p_operation);
end;$$;

create function public.complete_admin_credential_operation(p_actor uuid,p_operation uuid,p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o private.account_credential_operations; a public.profiles; u auth.users; old_name text;
begin
  perform public.prepare_admin_credential_operation(p_actor,p_operation,p_token);
  select * into o from private.account_credential_operations where operation_id=p_operation for update;
  a:=private.lock_admin_credentials(p_actor,o.target_id);
  select * into u from auth.users where id=o.target_id for share;
  if o.password_requested and (u.email_confirmed_at is null or (u.banned_until is not null and u.banned_until>now()))
    then raise exception 'The native account credential update is not complete.';end if;
  perform private.lock_login_name(o.username);
  perform private.lock_account_identity(o.target_id,o.identity_version);
  select username into old_name from private.account_identity where account_id=o.target_id;
  begin
    update private.account_identity set username=o.username,version=version+1,updated_at=now() where account_id=o.target_id;
  exception when unique_violation then raise exception 'That username is unavailable.';end;
  if o.kind='create_account' then
    perform public.manage_staff_access(p_actor,o.target_id,o.permissions,o.staff_kinds,true);
    if o.request_id is not null then
      if not exists(select 1 from public.account_access_requests where id=o.request_id and status='approving'
        and processing_token=p_token and uses_admin_credentials) then raise exception 'This account review has changed. Refresh before continuing.';end if;
      update public.account_access_requests set status='approved',auth_user_id=o.target_id,processing_token=null,
        processing_until=null,reviewed_by=p_actor,reviewed_at=now() where id=o.request_id;
    end if;
  end if;
  update private.account_credential_operations set status='completed',lease_token=null,lease_until=null,updated_at=now()
    where operation_id=p_operation;
  insert into public.audit_log(actor_id,actor_name,table_name,record_id,action,new_data)
    values(p_actor,a.display_name,'account_credentials',o.target_id::text,
      case when o.kind='create_account' then 'CREATE_ACCOUNT' else 'SET_CREDENTIALS' end,
      jsonb_build_object('operation_id',o.operation_id,'username_changed',old_name is distinct from o.username,'password_changed',o.password_requested));
  return jsonb_build_object('ok',true,'account_id',o.target_id,'username',o.username,'operation_id',o.operation_id,'operation_status','done');
end;$$;

-- Release only this handler's lease after a handled failure. Keep the binding
-- and reservation so a retry cannot create a second user or target another one.
create function public.release_admin_credential_operation(p_actor uuid,p_operation uuid,p_token uuid,p_provider_updated boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare o private.account_credential_operations;
begin
  select * into o from private.account_credential_operations where operation_id=p_operation;
  if o.request_id is not null then perform 1 from public.account_access_requests where id=o.request_id for update;end if;
  select * into o from private.account_credential_operations where operation_id=p_operation for update;
  if o.actor_id is distinct from p_actor or o.lease_token is distinct from p_token or o.status='completed' then return;end if;
  update private.account_credential_operations set lease_until=now(),updated_at=now() where operation_id=p_operation;
  if o.request_id is not null then update public.account_access_requests set processing_until=now()
    where id=o.request_id and processing_token=p_token;end if;
  if p_provider_updated then
    insert into public.audit_log(actor_id,actor_name,table_name,record_id,action,new_data)
      select p_actor,display_name,'account_credentials',o.target_id::text,'PROVIDER_UPDATE_PENDING',
        jsonb_build_object('operation_id',o.operation_id) from public.profiles where id=p_actor;
  end if;
end;$$;

create function public.manage_account_request_queue(p_actor uuid,p_request uuid,p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.account_access_requests; a public.profiles;
begin
  select * into r from public.account_access_requests where id=p_request for update;
  a:=private.lock_admin_credentials(p_actor,null);
  if r.id is null or r.archived_at is not null then raise exception 'Account request not found.';end if;
  if p_action is null or p_action not in ('hold_request','resume_request','delete_request')
    then raise exception 'Choose a request action.';end if;
  if r.status='approving' or r.processing_until>now() or exists(select 1 from private.account_credential_operations
    where request_id=p_request and status<>'completed') then raise exception 'This account request is already being processed.';end if;
  if p_action='delete_request' then
    if r.status not in ('pending','rejected') or r.auth_user_id is not null
      then raise exception 'An approved account request cannot be deleted here.';end if;
    -- Remove the request from the active queue while retaining its private record.
    update public.account_access_requests set status='rejected',on_hold=false,
      archived_at=now(),archived_by=p_actor where id=p_request;
  elsif p_action='hold_request' then
    if r.status<>'pending' then raise exception 'Only a pending request can be put on hold.';end if;
    update public.account_access_requests set on_hold=true where id=p_request;
  else
    if r.status<>'pending' or not r.on_hold then raise exception 'Only a held request can be resumed.';end if;
    update public.account_access_requests set on_hold=false where id=p_request;
  end if;
  insert into public.audit_log(actor_id,actor_name,table_name,record_id,action,new_data)
    values(p_actor,a.display_name,'account_access_requests',p_request::text,
      case when p_action='delete_request' then 'ARCHIVE_REQUEST' else upper(p_action) end,
      jsonb_build_object('previous_status',case when r.status='pending' and r.on_hold then 'held' else r.status end));
  return jsonb_build_object('ok',true);
end;$$;

create or replace function public.list_account_request_reviews(p_actor uuid,p_scope text default 'pending',p_offset integer default 0,p_limit integer default 50)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.profiles; v_result jsonb;
begin
  select * into a from public.profiles where id=p_actor;
  if not coalesce(a.is_active and (a.is_owner or 'users'=any(a.permissions)),false)
    then raise exception 'Staff management permission required.';end if;
  if p_scope is null or p_scope not in ('pending','needs_setup') or p_offset is null or p_limit is null
    or p_offset not between 0 and 100000 or p_limit not between 1 and 100
    then raise exception 'Choose a valid request page.';end if;
  with eligible as (
    select r.*,u.id is not null as account_exists,
      o.operation_id as credential_operation_id,o.username as credential_username,
      coalesce(r.status='approved' and u.id=r.auth_user_id
        and u.raw_app_meta_data->>'jic_account_request_id'=r.id::text
        and u.raw_app_meta_data->>'jic_account_creation_nonce'=r.creation_nonce::text
        and u.email_confirmed_at is null and u.last_sign_in_at is null and u.deleted_at is null
        and (u.banned_until is null or u.banned_until<=now())
        and p.is_active and not p.is_owner and p.id<>p_actor
        and (a.is_owner or p.permissions <@ a.permissions),false) as can_issue_setup_link
    from public.account_access_requests r left join auth.users u on lower(u.email)=lower(r.email)
      left join public.profiles p on p.id=u.id
      left join private.account_credential_operations o on o.request_id=r.id and o.status<>'completed' and o.actor_id=p_actor
    where r.archived_at is null and
      ((p_scope='pending' and r.status in ('pending','approving')) or (p_scope='needs_setup' and r.status='approved'))
  ), visible as (
    select * from eligible where p_scope='pending' or can_issue_setup_link
  ), page as (
    select * from visible order by created_at,id offset p_offset limit p_limit
  )
  select jsonb_build_object('requests',coalesce((select jsonb_agg(jsonb_build_object(
    'id',id,'display_name',display_name,'email',email,'requested_role',requested_role,
    'requested_features',requested_features,'message',message,'requested_permissions',requested_permissions,
    'approved_staff_kinds',approved_staff_kinds,
    'status',case when status='pending' and on_hold then 'held' else status end,'created_at',created_at,
    'reviewed_at',reviewed_at,'reviewed_by',reviewed_by,'auth_user_id',auth_user_id,
    'processing_until',processing_until,
    'delivery',case when uses_admin_credentials then 'admin_password' else delivery end,
    'setup_link_generated_at',setup_link_generated_at,
    'account_exists',account_exists,'can_issue_setup_link',can_issue_setup_link,
    'credential_operation_id',credential_operation_id,'credential_username',credential_username
    ) order by created_at,id) from page),'[]'::jsonb),
    'count',(select count(*) from visible),'offset',p_offset,'limit',p_limit,
    'has_more',p_offset+(select count(*) from page)<(select count(*) from visible),'scope',p_scope) into v_result;
  return v_result;
end;$$;

-- Keep held requests and native credential operations out of the older
-- invitation workflow. Preserve its authorization, locks and permission merge.
create or replace function public.claim_account_request_review(p_actor uuid,p_request uuid,p_permissions text[],p_kinds text[],p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.account_access_requests; a public.profiles; t public.profiles; v_target uuid;
  v_permissions text[]; v_kinds text[];
begin
  if p_token is null then raise exception 'Choose a valid account review.';end if;
  select * into r from public.account_access_requests where id=p_request for update;
  if not found or r.status not in ('pending','approving') then raise exception 'This request has already been reviewed.';end if;
  select u.id into v_target from auth.users u where lower(u.email)=lower(r.email) limit 1;
  perform 1 from public.profiles where id in(p_actor,v_target) order by id for update;
  select * into a from public.profiles where id=p_actor;
  select * into t from public.profiles where id=v_target;
  if not coalesce(a.is_active and (a.is_owner or 'users'=any(a.permissions)),false)
    then raise exception 'Staff management permission required.';end if;
  if r.on_hold then raise exception 'Resume this request before approving access.';end if;
  if r.uses_admin_credentials then raise exception 'This account request is already being processed.';end if;
  if v_target=p_actor or coalesce(t.is_owner,false) then raise exception 'This account is protected.';end if;
  v_permissions:=case when r.status='approving' then r.requested_permissions else p_permissions end;
  v_kinds:=case when r.status='approving' then r.approved_staff_kinds else p_kinds end;
  if v_permissions is null or v_kinds is null or array_position(v_permissions,null) is not null or array_position(v_kinds,null) is not null
    or not(v_permissions <@ array['content','media','events','announcements','prayer_times','team','livestream','tv','broadcast','forms_contact','forms_madrassah','forms_itikaaf','forms_manage','forms_custom','certificates','finance','fundraising','safeguarding','users','audit','delete_content']::text[])
    or not(v_kinds <@ array['imam','teacher','volunteer','office','media','tv_team','treasurer','secretary','trustee','safeguarding_lead']::text[])
    then raise exception 'Choose valid account access.';end if;
  if not a.is_owner and (not(v_permissions <@ a.permissions) or (t.id is not null and not(t.permissions <@ a.permissions)))
    then raise exception 'You can only manage permissions you hold.';end if;
  if r.status='approving' and r.processing_until>now()
    then raise exception 'This account setup is already running. Refresh shortly.';end if;
  update public.account_access_requests set status='approving',requested_permissions=v_permissions,approved_staff_kinds=v_kinds,
    reviewed_by=coalesce(reviewed_by,p_actor),reviewed_at=coalesce(reviewed_at,now()),processing_token=p_token,processing_until=now()+interval '2 minutes'
    where id=p_request;
  insert into public.audit_log(actor_id,actor_name,table_name,record_id,action,new_data)
    values(p_actor,a.display_name,'account_access_requests',p_request,case when r.status='pending' then 'APPROVE_FOR_CREATION' else 'RESUME_CREATION' end,
      jsonb_build_object('permissions',v_permissions,'staff_kinds',v_kinds));
  return jsonb_build_object('email',r.email,'display_name',r.display_name,'permissions',v_permissions,'staff_kinds',v_kinds);
end;$$;
revoke all on function public.claim_account_request_review(uuid,uuid,text[],text[],uuid) from public,anon,authenticated;
grant execute on function public.claim_account_request_review(uuid,uuid,text[],text[],uuid) to service_role;

-- Keep existing capability fields rather than replacing the previous snapshot.
alter function public.get_my_account_access() rename to get_my_account_access_before_admin_credentials;
alter function public.get_my_account_access_before_admin_credentials() set schema private;
revoke all on function private.get_my_account_access_before_admin_credentials() from public,anon,authenticated;
create function public.get_my_account_access() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  return private.get_my_account_access_before_admin_credentials()||jsonb_build_object('admin_credentials_supported',true);
end;$$;
revoke all on function public.get_my_account_access() from public,anon;
grant execute on function public.get_my_account_access() to authenticated;

revoke all on function private.lock_admin_credentials(uuid,uuid),private.lock_login_name(text),private.guard_reserved_login_name(),private.credential_context(uuid) from public,anon,authenticated;
revoke all on function public.claim_admin_credential_operation(uuid,uuid,text,uuid,uuid,text,text,text,text[],text[],boolean,uuid),
  public.prepare_admin_credential_operation(uuid,uuid,uuid),public.complete_admin_credential_operation(uuid,uuid,uuid),
  public.release_admin_credential_operation(uuid,uuid,uuid,boolean),public.manage_account_request_queue(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.claim_admin_credential_operation(uuid,uuid,text,uuid,uuid,text,text,text,text[],text[],boolean,uuid),
  public.prepare_admin_credential_operation(uuid,uuid,uuid),public.complete_admin_credential_operation(uuid,uuid,uuid),
  public.release_admin_credential_operation(uuid,uuid,uuid,boolean),public.manage_account_request_queue(uuid,uuid,text) to service_role;
commit;
