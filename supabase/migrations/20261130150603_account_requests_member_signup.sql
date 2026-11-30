-- Account requests support an ordinary community member as well as family/team roles.
-- This does not create Auth users or grant any account permissions.
begin;

alter table public.account_access_requests add column approved_staff_kinds text[] not null default '{}',
  add column processing_token uuid, add column processing_until timestamptz;
alter table public.account_access_requests drop constraint if exists account_access_requests_status_check;
alter table public.account_access_requests add constraint account_access_requests_status_check
  check (status in ('pending','approving','approved','rejected'));
drop index if exists public.account_access_requests_pending_email;
create unique index account_access_requests_pending_email on public.account_access_requests(lower(email))
  where status in ('pending','approving');

alter table public.account_access_requests drop constraint if exists account_access_requests_requested_role_check;
alter table public.account_access_requests add constraint account_access_requests_requested_role_check
  check (requested_role in ('member','parent_guardian','student','teacher','volunteer','imam','office','treasurer','secretary','trustee','safeguarding_lead'));

create or replace function public.submit_account_request(p_body jsonb,p_source_key text) returns void
language plpgsql security definer set search_path='' as $$
declare v_count integer; v_features jsonb;
begin
  if p_source_key is null or p_source_key !~ '^[a-f0-9]{64}$'
    or p_body is null or jsonb_typeof(p_body)<>'object' then raise exception 'invalid_request';end if;
  if jsonb_typeof(p_body->'display_name') is distinct from 'string'
    or char_length(trim(p_body->>'display_name')) not between 2 and 120
    or (p_body->>'display_name') ~ '[[:cntrl:]]'
    or jsonb_typeof(p_body->'email') is distinct from 'string'
    or coalesce(p_body->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or char_length(p_body->>'email')>254
    or (p_body ? 'message' and jsonb_typeof(p_body->'message')<>'string')
    or char_length(coalesce(p_body->>'message',''))>2000
    or coalesce(p_body->>'requested_role','') not in ('member','parent_guardian','student','teacher','volunteer','imam','office','treasurer','secretary','trustee','safeguarding_lead')
    then raise exception 'invalid_request';end if;
  v_features:=coalesce(p_body->'requested_features','[]'::jsonb);
  if jsonb_typeof(v_features)<>'array' then raise exception 'invalid_request';end if;
  if jsonb_array_length(v_features)>8 then raise exception 'invalid_request';end if;
  if exists(select 1 from jsonb_array_elements(v_features) value
    where jsonb_typeof(value)<>'string' or (value #>> '{}') not in ('family_updates','learning','teacher_tools','forms','community','finance','fundraising','staff'))
    then raise exception 'invalid_request';end if;
  delete from private.community_request_limits where window_at<now()-interval '2 days';
  insert into private.community_request_limits as r(source_key) values(p_source_key)
    on conflict(source_key) do update set
    count=case when r.window_at<now()-interval '1 hour' then 1 else r.count+1 end,
    window_at=case when r.window_at<now()-interval '1 hour' then now() else r.window_at end
    returning count into v_count;
  if v_count>5 then raise exception 'request_rate_limit';end if;
  insert into public.account_access_requests(display_name,email,requested_role,requested_features,message)
    values(trim(p_body->>'display_name'),lower(trim(p_body->>'email')),p_body->>'requested_role',
      array(select distinct value from jsonb_array_elements_text(v_features)),trim(coalesce(p_body->>'message','')))
    on conflict(lower(email)) where status in ('pending','approving') do nothing;
end;$$;
revoke all on function public.submit_account_request(jsonb,text) from public,anon,authenticated;
grant execute on function public.submit_account_request(jsonb,text) to service_role;
-- Requests and the rate-limit ledger are never directly exposed to visitors or members.
alter table public.account_access_requests enable row level security;
revoke all on public.account_access_requests from anon,authenticated;
revoke all on private.community_request_limits from public,anon,authenticated;

create or replace function public.account_request_user(p_request_id uuid) returns uuid
language sql security definer set search_path='' as $$
  select u.id from auth.users u join public.account_access_requests r on lower(u.email)=lower(r.email)
  where r.id=p_request_id and r.status in ('pending','approving') limit 1
$$;
revoke all on function public.account_request_user(uuid) from public,anon,authenticated;
grant execute on function public.account_request_user(uuid) to service_role;

-- Record approval before an external invitation. A declined request can never race this claim.
-- Failed/uncertain invitations keep the approved decision. A short lease allows a safe resume.
create function public.claim_account_request_review(p_actor uuid,p_request uuid,p_permissions text[],p_kinds text[],p_token uuid)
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

create function public.complete_account_request_review(p_actor uuid,p_request uuid,p_target uuid,p_token uuid)
returns void language plpgsql security definer set search_path='' as $$
declare r public.account_access_requests; a public.profiles; t public.profiles; v_permissions text[];v_kinds text[];
begin
  select * into r from public.account_access_requests where id=p_request for update;
  if not found or r.status<>'approving' or p_token is null or r.processing_token is distinct from p_token
    or r.processing_until is null or r.processing_until<=now() then raise exception 'This account review has changed. Refresh before continuing.';end if;
  -- Lock BOTH profiles before reading and merging target grants. This preserves concurrent access changes.
  perform 1 from public.profiles where id in(p_actor,p_target) order by id for update;
  select * into a from public.profiles where id=p_actor;
  select * into t from public.profiles where id=p_target;
  if not coalesce(a.is_active and (a.is_owner or 'users'=any(a.permissions)),false)
    then raise exception 'Staff management permission required.';end if;
  if not a.is_owner and not(r.requested_permissions <@ a.permissions)
    then raise exception 'You can only manage permissions you hold.';end if;
  if not exists(select 1 from auth.users where id=p_target and lower(email)=lower(r.email))
    then raise exception 'Account email does not match this request.';end if;
  select array(select distinct unnest(t.permissions||r.requested_permissions)),array(select distinct unnest(t.staff_kinds||r.approved_staff_kinds))
    into v_permissions,v_kinds;
  perform public.manage_staff_access(p_actor,p_target,v_permissions,v_kinds,true);
  update public.account_access_requests set status='approved',auth_user_id=p_target,processing_token=null,processing_until=null where id=p_request;
  insert into public.audit_log(actor_id,actor_name,table_name,record_id,action)
    values(p_actor,a.display_name,'account_access_requests',p_request,'APPROVE');
end;$$;
revoke all on function public.complete_account_request_review(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.complete_account_request_review(uuid,uuid,uuid,uuid) to service_role;

-- Keep the existing decline endpoint. A decision already approved for creation cannot be declined mid-invitation.
create or replace function public.resolve_account_request(p_actor uuid,p_request uuid,p_target uuid,p_permissions text[],p_kinds text[],p_approve boolean)
returns void language plpgsql security definer set search_path='' as $$
declare r public.account_access_requests; a public.profiles;
begin
  select * into r from public.account_access_requests where id=p_request for update;
  if not found or r.status<>'pending' then raise exception 'This request has already been reviewed.';end if;
  select * into a from public.profiles where id=p_actor for update;
  if not coalesce(a.is_active and (a.is_owner or 'users'=any(a.permissions)),false)
    then raise exception 'Staff management permission required.';end if;
  if p_approve is distinct from false then raise exception 'Approve this request through the account review workflow.';end if;
  update public.account_access_requests set status='rejected',reviewed_at=now(),reviewed_by=p_actor where id=p_request;
  insert into public.audit_log(actor_id,actor_name,table_name,record_id,action)
    values(p_actor,a.display_name,'account_access_requests',p_request,'DECLINE');
end;$$;
revoke all on function public.resolve_account_request(uuid,uuid,uuid,text[],text[],boolean) from public,anon,authenticated;
grant execute on function public.resolve_account_request(uuid,uuid,uuid,text[],text[],boolean) to service_role;

commit;
