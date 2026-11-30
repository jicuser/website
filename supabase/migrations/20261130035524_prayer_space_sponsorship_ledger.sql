-- Prayer-space sponsorship allocation. Existing confirmed payments remain the money ledger.
-- No donor names or assignments are stored in publicly readable page_content.
begin;

create table private.prayer_space_catalog (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.community_campaigns(id),
  space_id text not null check(space_id ~ '^[A-Z]-[0-9]{3}$' and right(space_id,3)<>'000'),
  target_pence integer not null check(target_pence between 1 and 100000000),
  active boolean not null default true,
  assignment_name text not null default '' check(char_length(assignment_name)<=100),
  assignment_public boolean not null default false,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  unique(campaign_id,space_id),
  check(not assignment_public or char_length(trim(assignment_name))>=2)
);
alter table private.prayer_space_catalog enable row level security;
revoke all on private.prayer_space_catalog from public,anon,authenticated;

create table private.prayer_space_allocations (
  id uuid primary key default gen_random_uuid(),
  catalog_id uuid not null references private.prayer_space_catalog(id),
  payment_id uuid not null references public.community_payments(id),
  amount_pence integer not null check(amount_pence between 1 and 100000000),
  donor_name text not null default '' check(char_length(donor_name)<=100),
  publish_name boolean not null default false,
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  voided_at timestamptz,
  voided_by uuid references public.profiles(id) on delete set null,
  void_reason text check(char_length(void_reason) between 5 and 500),
  check(not publish_name or char_length(trim(donor_name))>=2),
  check((voided_at is null and void_reason is null) or (voided_at is not null and void_reason is not null))
);
create index prayer_space_allocations_catalog on private.prayer_space_allocations(catalog_id);
create index prayer_space_allocations_payment on private.prayer_space_allocations(payment_id);
alter table private.prayer_space_allocations enable row level security;
revoke all on private.prayer_space_allocations from public,anon,authenticated;

create function private.prayer_space_config() returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare v text;
begin
  select content_value into v from public.page_content where content_key='prayer_space_appeal';
  begin return coalesce(v::jsonb,'{}'::jsonb); exception when invalid_text_representation then return '{}'::jsonb; end;
end;$$;
revoke all on function private.prayer_space_config() from public,anon,authenticated;

create function private.prayer_space_public_record(p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'space_id',c.space_id,'target_pence',c.target_pence,
    'raised_pence',coalesce((select sum(a.amount_pence) from private.prayer_space_allocations a
      join public.community_payments p on p.id=a.payment_id
      where a.catalog_id=c.id and a.voided_at is null and p.amount_pence>0
        and not exists(select 1 from public.community_payments r where r.reversal_of=p.id)),0),
    'assignment',case when c.assignment_name='' then null else jsonb_build_object(
      'display_name',case when c.assignment_public then c.assignment_name else 'Anonymous' end,
      'anonymous',not c.assignment_public) end,
    'sponsors',coalesce((select jsonb_agg(jsonb_build_object('display_name',s.label,'anonymous',s.anonymous,'amount_pence',s.amount) order by s.label)
      from (select case when a.publish_name then a.donor_name else 'Anonymous' end as label,
        not a.publish_name as anonymous,sum(a.amount_pence) as amount
        from private.prayer_space_allocations a join public.community_payments p on p.id=a.payment_id
        where a.catalog_id=c.id and a.voided_at is null and p.amount_pence>0
          and not exists(select 1 from public.community_payments r where r.reversal_of=p.id)
        group by case when a.publish_name then a.donor_name else 'Anonymous' end,not a.publish_name) s),'[]'::jsonb),
    'updated_at',greatest(c.updated_at,(select max(a.updated_at) from private.prayer_space_allocations a where a.catalog_id=c.id)))
  from private.prayer_space_catalog c where c.id=p_id
$$;
revoke all on function private.prayer_space_public_record(uuid) from public,anon,authenticated;

-- Deliberately small public projection; neither names without consent nor payment references leave here.
create function public.public_prayer_space_funding(p_slug text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c public.community_campaigns; cfg jsonb; empty_result jsonb := '{"campaign_id":null,"catalog_ready":false,"spaces":[]}'::jsonb;
begin
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_slug)>120 then return empty_result;end if;
  cfg:=private.prayer_space_config();
  if cfg->>'campaignSlug' is distinct from p_slug then return empty_result;end if;
  if exists(select 1 from public.page_content where content_key in (
      'page-visibility:/fund-a-prayer-space','page-visibility:/fundraise','page-visibility:/fundraise/'||p_slug)
      and content_value='false') then return empty_result;end if;
  select * into c from public.community_campaigns where slug=p_slug and status in ('published','closed');
  if not found then return empty_result;end if;
  return jsonb_build_object('campaign_id',c.id,
    'catalog_ready',exists(select 1 from private.prayer_space_catalog s where s.campaign_id=c.id and s.active),
    'spaces',coalesce((select jsonb_agg(private.prayer_space_public_record(s.id) order by s.space_id)
      from private.prayer_space_catalog s where s.campaign_id=c.id and s.active),'[]'::jsonb));
end;$$;
revoke all on function public.public_prayer_space_funding(text) from public;
grant execute on function public.public_prayer_space_funding(text) to anon,authenticated;

create function public.prayer_space_admin_state(p_slug text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c public.community_campaigns; v_finance boolean; v_manage boolean; v_content text;
begin
  v_finance:=private.has_permission('finance');
  v_manage:=v_finance or private.has_permission('fundraising');
  if auth.uid() is null or not(v_manage or private.has_permission('content')) then raise exception 'Prayer-space management permission required.';end if;
  select * into c from public.community_campaigns where slug=p_slug and status in ('published','closed');
  if not found then raise exception 'Choose a published or closed fundraising campaign.';end if;
  select content_value into v_content from public.page_content where content_key='prayer_space_appeal';
  return jsonb_build_object('campaign',jsonb_build_object('id',c.id,'title',c.title,'slug',c.slug,'status',c.status),
    'can_allocate',v_finance,'can_assign',v_manage,'config_version',md5(coalesce(v_content,'')),
    'page_config',private.prayer_space_config(),
    'spaces',coalesce((select jsonb_agg(private.prayer_space_public_record(s.id)||jsonb_build_object(
      'id',s.id,'active',s.active,'version',s.version,'assignment_name',case when v_manage then s.assignment_name else '' end,
      'assignment_public',s.assignment_public) order by s.active desc,s.space_id)
      from private.prayer_space_catalog s where s.campaign_id=c.id),'[]'::jsonb),
    'payments',case when v_finance then coalesce((select jsonb_agg(jsonb_build_object(
      'id',p.id,'amount_pence',p.amount_pence,'happened_on',p.happened_on,'method',p.method,'reference',p.reference,
      'available_pence',p.amount_pence-coalesce((select sum(a.amount_pence) from private.prayer_space_allocations a where a.payment_id=p.id and a.voided_at is null),0))
      order by p.happened_on desc,p.created_at desc) from public.community_payments p
      where p.campaign_id=c.id and p.amount_pence>0 and not exists(select 1 from public.community_payments r where r.reversal_of=p.id)),'[]'::jsonb) else '[]'::jsonb end,
    'allocations',case when v_finance then coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'space_id',s.space_id,'payment_id',a.payment_id,'amount_pence',a.amount_pence,
      'donor_name',a.donor_name,'publish_name',a.publish_name,'version',a.version,'created_at',a.created_at,
      'voided_at',a.voided_at,'void_reason',a.void_reason,
      'payment_reversed',exists(select 1 from public.community_payments r where r.reversal_of=a.payment_id))
      order by a.created_at desc) from private.prayer_space_allocations a join private.prayer_space_catalog s on s.id=a.catalog_id
      where s.campaign_id=c.id),'[]'::jsonb) else '[]'::jsonb end);
end;$$;
revoke all on function public.prayer_space_admin_state(text) from public,anon;
grant execute on function public.prayer_space_admin_state(text) to authenticated;

-- A staff-approved catalog is the authority for IDs. Retired records and their history are retained.
create function public.sync_prayer_space_catalog(p_slug text,p_space_ids text[],p_config_version text) returns integer
language plpgsql security definer set search_path='' as $$
declare c public.community_campaigns; cfg jsonb; v_content text; v_target bigint; v_id text; v_record record;
begin
  if auth.uid() is null or not(private.has_permission('finance') or private.has_permission('fundraising') or private.has_permission('content')) then raise exception 'Prayer-space management permission required.';end if;
  select * into c from public.community_campaigns where slug=p_slug and status in ('published','closed') for update;
  if not found then raise exception 'Choose an approved campaign.';end if;
  select content_value into v_content from public.page_content where content_key='prayer_space_appeal' for share;
  if md5(coalesce(v_content,'')) is distinct from p_config_version then raise exception 'The page settings changed. Reload before updating its spaces.';end if;
  cfg:=private.prayer_space_config();
  if cfg->>'campaignSlug' is distinct from p_slug then raise exception 'Save this campaign in the appeal settings first.';end if;
  if coalesce(cfg->>'unitTargetPence','') !~ '^[0-9]{1,9}$' then raise exception 'Save an agreed amount per space in the appeal settings first.';end if;
  v_target:=(cfg->>'unitTargetPence')::bigint;
  if v_target not between 1 and 100000000 then raise exception 'Choose a valid amount per space.';end if;
  if p_space_ids is null or cardinality(p_space_ids) not between 1 and 10000
    or exists(select 1 from unnest(p_space_ids) x where x is null or x !~ '^[A-Z]-[0-9]{3}$' or right(x,3)='000')
    or (select count(distinct x) from unnest(p_space_ids) x)<>cardinality(p_space_ids)
    then raise exception 'Choose distinct valid spaces from the saved hall.';end if;
  for v_record in select s.id,s.space_id from private.prayer_space_catalog s where s.campaign_id=c.id and s.space_id=any(p_space_ids) loop
    if (private.prayer_space_public_record(v_record.id)->>'raised_pence')::bigint>v_target then raise exception 'The new target is below confirmed funding for %. Keep its existing target or correct its allocations first.',v_record.space_id;end if;
  end loop;
  update private.prayer_space_catalog set active=false,version=version+1,updated_at=now(),updated_by=auth.uid()
    where campaign_id=c.id and active and not(space_id=any(p_space_ids));
  foreach v_id in array p_space_ids loop
    insert into private.prayer_space_catalog(campaign_id,space_id,target_pence,updated_by) values(c.id,v_id,v_target,auth.uid())
    on conflict(campaign_id,space_id) do update set active=true,target_pence=excluded.target_pence,
      version=private.prayer_space_catalog.version+1,updated_at=now(),updated_by=auth.uid();
  end loop;
  perform private.operations_audit('prayer_space_catalog',c.id,'SYNC_CATALOG');
  return cardinality(p_space_ids);
end;$$;
revoke all on function public.sync_prayer_space_catalog(text,text[],text) from public,anon;
grant execute on function public.sync_prayer_space_catalog(text,text[],text) to authenticated;

create function public.assign_prayer_space(p_catalog_id uuid,p_name text,p_publish boolean,p_version integer) returns void
language plpgsql security definer set search_path='' as $$
declare s private.prayer_space_catalog; v_campaign uuid;
begin
  if auth.uid() is null or not(private.has_permission('finance') or private.has_permission('fundraising')) then raise exception 'Fundraising permission required to assign a space.';end if;
  select campaign_id into v_campaign from private.prayer_space_catalog where id=p_catalog_id;
  perform 1 from public.community_campaigns where id=v_campaign for update;
  select * into s from private.prayer_space_catalog where id=p_catalog_id for update;
  if not found or not s.active or s.version is distinct from p_version then raise exception 'This space changed. Reload before assigning it.';end if;
  if p_publish is null or char_length(trim(coalesce(p_name,'')))>100 or (trim(coalesce(p_name,''))<>'' and char_length(trim(p_name))<2)
    or (p_publish and char_length(trim(coalesce(p_name,'')))<2) then raise exception 'Enter a name, or leave it blank to clear the assignment.';end if;
  update private.prayer_space_catalog set assignment_name=trim(coalesce(p_name,'')),assignment_public=p_publish,
    version=version+1,updated_at=now(),updated_by=auth.uid() where id=p_catalog_id;
  perform private.operations_audit('prayer_space_catalog',p_catalog_id,'ASSIGN');
end;$$;
revoke all on function public.assign_prayer_space(uuid,text,boolean,integer) from public,anon;
grant execute on function public.assign_prayer_space(uuid,text,boolean,integer) to authenticated;

create function public.allocate_prayer_space_payment(p_catalog_id uuid,p_payment_id uuid,p_amount integer,p_name text,p_publish boolean,p_key uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare s private.prayer_space_catalog; p public.community_payments; a private.prayer_space_allocations;
  v_campaign uuid; v_allocated bigint; v_raised bigint; v_id uuid;
begin
  if auth.uid() is null or not private.has_permission('finance') then raise exception 'Finance permission required to allocate confirmed donations.';end if;
  if p_amount is null or p_amount not between 1 and 100000000 or p_key is null or p_publish is null
    or char_length(trim(coalesce(p_name,'')))>100 or (p_publish and char_length(trim(coalesce(p_name,'')))<2)
    then raise exception 'Check the amount and public-name permission.';end if;
  select campaign_id into v_campaign from private.prayer_space_catalog where id=p_catalog_id;
  -- This is the same campaign lock used by record_community_payment and reverse_community_payment.
  perform 1 from public.community_campaigns where id=v_campaign and status in ('published','closed') for update;
  if not found then raise exception 'Choose an approved campaign space.';end if;
  select * into s from private.prayer_space_catalog where id=p_catalog_id for update;
  if not s.active then raise exception 'This space is archived. Choose a current space.';end if;
  select * into a from private.prayer_space_allocations where idempotency_key=p_key;
  if found then
    if a.catalog_id=p_catalog_id and a.payment_id=p_payment_id and a.amount_pence=p_amount and a.donor_name=trim(coalesce(p_name,'')) and a.publish_name=p_publish and a.voided_at is null then return a.id;end if;
    raise exception 'This request was already used for another allocation.';
  end if;
  select * into p from public.community_payments where id=p_payment_id and campaign_id=s.campaign_id and amount_pence>0;
  if not found or exists(select 1 from public.community_payments r where r.reversal_of=p_payment_id) then raise exception 'Choose an unreversed confirmed payment for this campaign.';end if;
  select coalesce(sum(amount_pence),0) into v_allocated from private.prayer_space_allocations where payment_id=p_payment_id and voided_at is null;
  if v_allocated+p_amount>p.amount_pence then raise exception 'This amount exceeds the unallocated payment balance.';end if;
  v_raised:=(private.prayer_space_public_record(s.id)->>'raised_pence')::bigint;
  if v_raised+p_amount>s.target_pence then raise exception 'This amount exceeds the space remaining target. Split it across spaces.';end if;
  insert into private.prayer_space_allocations(catalog_id,payment_id,amount_pence,donor_name,publish_name,idempotency_key,created_by)
    values(p_catalog_id,p_payment_id,p_amount,trim(coalesce(p_name,'')),p_publish,p_key,auth.uid()) returning id into v_id;
  perform private.operations_audit('prayer_space_allocations',v_id,'ALLOCATE');return v_id;
end;$$;
revoke all on function public.allocate_prayer_space_payment(uuid,uuid,integer,text,boolean,uuid) from public,anon;
grant execute on function public.allocate_prayer_space_payment(uuid,uuid,integer,text,boolean,uuid) to authenticated;

create function public.void_prayer_space_allocation(p_id uuid,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare v_campaign uuid; a private.prayer_space_allocations;
begin
  if auth.uid() is null or not private.has_permission('finance') then raise exception 'Finance permission required to correct an allocation.';end if;
  if char_length(trim(coalesce(p_reason,''))) not between 5 and 500 then raise exception 'Explain the correction in at least five characters.';end if;
  select s.campaign_id into v_campaign from private.prayer_space_allocations x join private.prayer_space_catalog s on s.id=x.catalog_id where x.id=p_id;
  perform 1 from public.community_campaigns where id=v_campaign for update;
  select * into a from private.prayer_space_allocations where id=p_id for update;
  if not found then raise exception 'Allocation not found.';end if;
  if a.voided_at is not null then return;end if;
  update private.prayer_space_allocations set voided_at=now(),voided_by=auth.uid(),void_reason=trim(p_reason),updated_at=now(),version=version+1 where id=p_id;
  perform private.operations_audit('prayer_space_allocations',p_id,'VOID_ALLOCATION');
end;$$;
revoke all on function public.void_prayer_space_allocation(uuid,text) from public,anon;
grant execute on function public.void_prayer_space_allocation(uuid,text) to authenticated;

create function public.set_prayer_space_sponsor_privacy(p_id uuid,p_name text,p_publish boolean,p_version integer) returns void
language plpgsql security definer set search_path='' as $$
declare v_campaign uuid; a private.prayer_space_allocations;
begin
  if auth.uid() is null or not private.has_permission('finance') then raise exception 'Finance permission required to update donor details.';end if;
  if p_publish is null or char_length(trim(coalesce(p_name,'')))>100 or (p_publish and char_length(trim(coalesce(p_name,'')))<2) then raise exception 'Check the public name and its permission.';end if;
  select s.campaign_id into v_campaign from private.prayer_space_allocations x join private.prayer_space_catalog s on s.id=x.catalog_id where x.id=p_id;
  perform 1 from public.community_campaigns where id=v_campaign for update;
  select * into a from private.prayer_space_allocations where id=p_id for update;
  if not found or a.version is distinct from p_version then raise exception 'This allocation changed. Reload before updating it.';end if;
  update private.prayer_space_allocations set donor_name=trim(coalesce(p_name,'')),publish_name=p_publish,updated_at=now(),version=version+1 where id=p_id;
  perform private.operations_audit('prayer_space_allocations',p_id,'UPDATE_PRIVACY');
end;$$;
revoke all on function public.set_prayer_space_sponsor_privacy(uuid,text,boolean,integer) from public,anon;
grant execute on function public.set_prayer_space_sponsor_privacy(uuid,text,boolean,integer) to authenticated;

commit;
