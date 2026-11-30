-- Native Auth account creation is tied to one reviewed request before a setup
-- link can be handed to an administrator. No credential or link is stored here.
begin;

alter table public.account_access_requests
  add column creation_nonce uuid not null default gen_random_uuid(),
  add column delivery text not null default 'email' check (delivery in ('email','manual_link')),
  add column setup_link_generated_at timestamptz;
create index account_requests_setup_candidates_idx
  on public.account_access_requests(auth_user_id) where status='approved';

-- The original five-argument approval claim remains compatible with the earlier
-- handler during deployment. New handlers use the activation wrapper below.
create function public.account_request_review_context(p_actor uuid,p_request uuid,p_token uuid,p_setup_only boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.account_access_requests; a public.profiles; t public.profiles;
  u auth.users; v_target uuid; v_owned boolean; v_eligible boolean; v_usable boolean;
begin
  select * into r from public.account_access_requests where id=p_request for update;
  if not found or r.status<>(case when p_setup_only then 'approved' else 'approving' end)
    or p_token is null or r.processing_token is distinct from p_token
    or r.processing_until is null or r.processing_until<=now()
    then raise exception 'This account review has changed. Refresh before continuing.';end if;
  if p_setup_only then v_target:=r.auth_user_id;
  else select id into v_target from auth.users where lower(email)=lower(r.email) limit 1;end if;
  perform 1 from public.profiles where id in(p_actor,v_target) order by id for update;
  select * into a from public.profiles where id=p_actor;
  select * into t from public.profiles where id=v_target;
  -- Keep Auth identity/binding/activation state stable until this RPC finishes.
  select * into u from auth.users where id=v_target for share;
  if not coalesce(a.is_active and (a.is_owner or 'users'=any(a.permissions)),false)
    then raise exception 'Staff management permission required.';end if;
  if p_actor=v_target or coalesce(t.is_owner,false) then raise exception 'This account is protected.';end if;
  if not a.is_owner and ((t.id is not null and not(t.permissions <@ a.permissions))
    or (not p_setup_only and not(r.requested_permissions <@ a.permissions)))
    then raise exception 'You can only manage permissions you hold.';end if;
  if v_target is not null and (u.id is null or t.id is null or lower(u.email) is distinct from lower(r.email))
    then raise exception 'The account no longer matches this request.';end if;
  v_owned:=coalesce(u.raw_app_meta_data->>'jic_account_request_id'=r.id::text
    and u.raw_app_meta_data->>'jic_account_creation_nonce'=r.creation_nonce::text,false);
  v_usable:=u.id is not null and coalesce(t.is_active and not t.is_owner,false) and u.deleted_at is null
    and (u.banned_until is null or u.banned_until<=now());
  v_eligible:=v_owned and v_usable and u.email_confirmed_at is null and u.last_sign_in_at is null;
  if p_setup_only and not v_eligible then raise exception 'A setup link is not available for this account.';end if;
  return jsonb_build_object('request_id',r.id,'email',r.email,'display_name',r.display_name,
    'creation_nonce',r.creation_nonce,'delivery',r.delivery,'target_id',v_target,
    'request_owned',v_owned,'setup_eligible',v_eligible,'account_usable',v_usable,
    'already_activated',v_owned and v_usable and (u.email_confirmed_at is not null or u.last_sign_in_at is not null),'status',r.status);
end;$$;
revoke all on function public.account_request_review_context(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.account_request_review_context(uuid,uuid,uuid,boolean) to service_role;

create function public.claim_account_request_activation(p_actor uuid,p_request uuid,p_permissions text[],p_kinds text[],p_token uuid,p_delivery text default 'email')
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.account_access_requests; v_context jsonb;
begin
  select * into r from public.account_access_requests where id=p_request for update;
  if not found or r.status not in ('pending','approving') then raise exception 'This request has already been reviewed.';end if;
  if p_delivery is null or p_delivery not in ('email','manual_link') then raise exception 'Choose how to provide account setup.';end if;
  perform public.claim_account_request_review(p_actor,p_request,p_permissions,p_kinds,p_token);
  if r.status='pending' then
    update public.account_access_requests set delivery=p_delivery where id=p_request;
  end if;
  v_context:=public.account_request_review_context(p_actor,p_request,p_token,false);
  if v_context->>'target_id' is not null and not (v_context->>'account_usable')::boolean
    then raise exception 'This account is unavailable. Manage its access separately.';end if;
  return v_context;
end;$$;
revoke all on function public.claim_account_request_activation(uuid,uuid,text[],text[],uuid,text) from public,anon,authenticated;
grant execute on function public.claim_account_request_activation(uuid,uuid,text[],text[],uuid,text) to service_role;

-- Preserve the earlier no-link completion signature for the deployed handler.
-- Issuance uses the stricter activation wrapper below.
create or replace function public.complete_account_request_review(p_actor uuid,p_request uuid,p_target uuid,p_token uuid)
returns void language plpgsql security definer set search_path='' as $$
declare r public.account_access_requests; a public.profiles; t public.profiles;
  v_context jsonb; v_permissions text[];v_kinds text[];
begin
  v_context:=public.account_request_review_context(p_actor,p_request,p_token,false);
  if (v_context->>'target_id')::uuid is distinct from p_target or p_target is null
    then raise exception 'The account no longer matches this request.';end if;
  -- Context holds the request and both profile locks before this latest merge.
  select * into r from public.account_access_requests where id=p_request;
  select * into a from public.profiles where id=p_actor;
  select * into t from public.profiles where id=p_target;
  select array(select distinct unnest(t.permissions||r.requested_permissions)),
    array(select distinct unnest(t.staff_kinds||r.approved_staff_kinds)) into v_permissions,v_kinds;
  perform public.manage_staff_access(p_actor,p_target,v_permissions,v_kinds,t.is_active);
  update public.account_access_requests set status='approved',auth_user_id=p_target,
    processing_token=null,processing_until=null where id=p_request;
  insert into public.audit_log(actor_id,actor_name,table_name,record_id,action,new_data)
    values(p_actor,a.display_name,'account_access_requests',p_request,'APPROVE',jsonb_build_object('delivery',r.delivery));
end;$$;
revoke all on function public.complete_account_request_review(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.complete_account_request_review(uuid,uuid,uuid,uuid) to service_role;

create function public.complete_account_request_activation(p_actor uuid,p_request uuid,p_target uuid,p_token uuid,p_link_issued boolean)
returns void language plpgsql security definer set search_path='' as $$
declare v_context jsonb;
begin
  v_context:=public.account_request_review_context(p_actor,p_request,p_token,false);
  if p_link_issued is null then raise exception 'Choose how to provide account setup.';end if;
  if p_link_issued and (not (v_context->>'request_owned')::boolean or not (v_context->>'setup_eligible')::boolean)
    then raise exception 'A setup link is not available for this account.';end if;
  if not p_link_issued and not (v_context->>'account_usable')::boolean
    then raise exception 'A setup link is not available for this account.';end if;
  perform public.complete_account_request_review(p_actor,p_request,p_target,p_token);
  if p_link_issued then
    update public.account_access_requests set setup_link_generated_at=now() where id=p_request;
    insert into public.audit_log(actor_id,actor_name,table_name,record_id,action,new_data)
      select p_actor,display_name,'account_access_requests',p_request,'ISSUE_SETUP_LINK',jsonb_build_object('delivery','manual_link') from public.profiles where id=p_actor;
  end if;
end;$$;
revoke all on function public.complete_account_request_activation(uuid,uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.complete_account_request_activation(uuid,uuid,uuid,uuid,boolean) to service_role;

create function public.claim_account_request_setup(p_actor uuid,p_request uuid,p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.account_access_requests; v_context jsonb;
begin
  select * into r from public.account_access_requests where id=p_request for update;
  if not found or r.status<>'approved' or p_token is null
    then raise exception 'A setup link is not available for this account.';end if;
  if r.processing_until>now() then raise exception 'This account setup is already running. Refresh shortly.';end if;
  update public.account_access_requests set processing_token=p_token,processing_until=now()+interval '2 minutes' where id=p_request;
  v_context:=public.account_request_review_context(p_actor,p_request,p_token,true);
  insert into public.audit_log(actor_id,actor_name,table_name,record_id,action)
    select p_actor,display_name,'account_access_requests',p_request,'REQUEST_SETUP_LINK' from public.profiles where id=p_actor;
  return v_context;
end;$$;
revoke all on function public.claim_account_request_setup(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_account_request_setup(uuid,uuid,uuid) to service_role;

create function public.complete_account_request_setup(p_actor uuid,p_request uuid,p_target uuid,p_token uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_context jsonb;
begin
  v_context:=public.account_request_review_context(p_actor,p_request,p_token,true);
  if (v_context->>'target_id')::uuid is distinct from p_target or p_target is null
    then raise exception 'The account no longer matches this request.';end if;
  update public.account_access_requests set processing_token=null,processing_until=null,setup_link_generated_at=now() where id=p_request;
  insert into public.audit_log(actor_id,actor_name,table_name,record_id,action,new_data)
    select p_actor,display_name,'account_access_requests',p_request,'ISSUE_SETUP_LINK',jsonb_build_object('delivery','manual_link') from public.profiles where id=p_actor;
end;$$;
revoke all on function public.complete_account_request_setup(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.complete_account_request_setup(uuid,uuid,uuid,uuid) to service_role;

-- Safe admin projection. Never return creation_nonce, processing_token, Auth
-- metadata, passwords, OTPs or generated links in an account list.
create function public.list_account_request_reviews(p_actor uuid,p_scope text default 'pending',p_offset integer default 0,p_limit integer default 50)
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
      coalesce(r.status='approved' and u.id=r.auth_user_id
        and u.raw_app_meta_data->>'jic_account_request_id'=r.id::text
        and u.raw_app_meta_data->>'jic_account_creation_nonce'=r.creation_nonce::text
        and u.email_confirmed_at is null and u.last_sign_in_at is null and u.deleted_at is null
        and (u.banned_until is null or u.banned_until<=now())
        and p.is_active and not p.is_owner and p.id<>p_actor
        and (a.is_owner or p.permissions <@ a.permissions),false) as can_issue_setup_link
    from public.account_access_requests r left join auth.users u on lower(u.email)=lower(r.email)
      left join public.profiles p on p.id=u.id
    where (p_scope='pending' and r.status in ('pending','approving')) or (p_scope='needs_setup' and r.status='approved')
  ), visible as (
    select * from eligible where p_scope='pending' or can_issue_setup_link
  ), page as (
    select * from visible order by created_at,id offset p_offset limit p_limit
  )
  select jsonb_build_object('requests',coalesce((select jsonb_agg(jsonb_build_object(
    'id',id,'display_name',display_name,'email',email,'requested_role',requested_role,
    'requested_features',requested_features,'message',message,'requested_permissions',requested_permissions,
    'approved_staff_kinds',approved_staff_kinds,'status',status,'created_at',created_at,
    'reviewed_at',reviewed_at,'reviewed_by',reviewed_by,'auth_user_id',auth_user_id,
    'processing_until',processing_until,'delivery',delivery,'setup_link_generated_at',setup_link_generated_at,
    'account_exists',account_exists,'can_issue_setup_link',can_issue_setup_link
    ) order by created_at,id) from page),'[]'::jsonb),
    'count',(select count(*) from visible),'offset',p_offset,'limit',p_limit,
    'has_more',p_offset+(select count(*) from page)<(select count(*) from visible),'scope',p_scope) into v_result;
  return v_result;
end;$$;
revoke all on function public.list_account_request_reviews(uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.list_account_request_reviews(uuid,text,integer,integer) to service_role;

alter table public.account_access_requests enable row level security;
revoke all on public.account_access_requests from public,anon,authenticated;
commit;
