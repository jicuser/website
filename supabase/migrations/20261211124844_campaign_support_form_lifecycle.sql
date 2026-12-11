begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- Each reviewed campaign owns one form. Campaign ownership never grants access
-- to donor answers; the existing form ACL and responsible staff still apply.
alter table public.community_campaigns
  add column enquiry_form_id uuid unique references public.custom_forms(id);

create function private.campaign_enquiry_schema() returns jsonb
language sql immutable set search_path = '' as $function$
  select $campaign_schema$
{
  "fields": [
    {
      "id": "name",
      "label": "Your name",
      "type": "text",
      "required": true
    },
    {
      "id": "phone",
      "label": "Phone number",
      "type": "phone",
      "required": true
    },
    {
      "id": "email",
      "label": "Email address (optional)",
      "type": "email",
      "required": false
    },
    {
      "id": "intention",
      "label": "How can the team help?",
      "type": "select",
      "required": true,
      "options": [
        "I would like to give",
        "I have made a bank transfer",
        "I have a question"
      ]
    },
    {
      "id": "amount",
      "label": "Amount in pounds (£), if known (optional)",
      "type": "text",
      "required": false,
      "placeholder": "For example, 20 or 20.50",
      "help": "This is a proposed or reported amount. JIC must check any transfer before recording a payment."
    },
    {
      "id": "frequency",
      "label": "How often would you like to give? (optional)",
      "type": "select",
      "required": false,
      "options": [
        "One off",
        "Monthly",
        "Not sure"
      ],
      "help": "This does not set up a payment or a standing order."
    },
    {
      "id": "transferred_on",
      "label": "Date you made the bank transfer (optional)",
      "type": "date",
      "required": false,
      "show_when": {
        "field": "intention",
        "operator": "equals",
        "value": "I have made a bank transfer"
      }
    },
    {
      "id": "transfer_reference",
      "label": "Reference you used for the transfer (optional)",
      "type": "text",
      "required": false,
      "help": "Share only the transfer reference. Do not include bank account, card or login details.",
      "show_when": {
        "field": "intention",
        "operator": "equals",
        "value": "I have made a bank transfer"
      }
    },
    {
      "id": "message",
      "label": "Your question or anything else the campaign team should know (optional)",
      "type": "textarea",
      "required": false,
      "help": "Share only what the team needs to respond. Do not include bank or card details."
    }
  ]
}
$campaign_schema$::jsonb
$function$;
revoke all on function private.campaign_enquiry_schema() from public, anon, authenticated, service_role;

create function private.ensure_campaign_enquiry(p_campaign_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  campaign public.community_campaigns;
  owner_id uuid;
  target uuid;
  form_slug text;
  form_title text;
  form_description text;
  form_schema jsonb;
begin
  select * into campaign from public.community_campaigns
    where id = p_campaign_id for update;
  if campaign.id is null then raise exception 'Campaign not found.'; end if;
  -- Reapproval never changes a form that staff have edited, reassigned or closed.
  if campaign.enquiry_form_id is not null then return campaign.enquiry_form_id; end if;
  select id into owner_id from public.profiles
    where is_active and is_owner order by id limit 1;
  if owner_id is null then
    raise exception 'An active owner is required to receive campaign enquiries';
  end if;
  form_slug := 'campaign-' || replace(campaign.id::text, '-', '') || '-support';
  -- Never adopt an unrelated form, even if its address matches this convention.
  if exists(select 1 from public.custom_forms where slug = form_slug) then
    raise exception 'Campaign enquiry address already in use. Ask a form manager to review it.';
  end if;
  form_title := campaign.title || ' — support enquiry';
  form_description := 'Ask about supporting ' || campaign.title ||
    ' or tell JIC about a bank transfer you have made. The team will confirm the purpose and arrangements. This form does not take a payment, confirm receipt of money or make a Gift Aid declaration.';
  form_schema := private.campaign_enquiry_schema();
  perform private.validate_custom_schema(form_schema);
  insert into public.custom_forms(
    slug, title, description, schema, published_version, enabled,
    task_title, due_hours, created_by
  ) values (
    form_slug, form_title, form_description, form_schema, 1, true,
    'Follow up: ' || campaign.title, 48, owner_id
  ) returning id into target;
  insert into public.custom_form_versions(
    form_id, version, title, description, schema, published_by
  ) values (target, 1, form_title, form_description, form_schema, owner_id);
  insert into public.custom_form_staff(form_id, user_id, role)
    values (target, owner_id, 'manager'), (target, owner_id, 'responsible');
  update public.community_campaigns set enquiry_form_id = target where id = campaign.id;
  return target;
end;
$$;
revoke all on function private.ensure_campaign_enquiry(uuid) from public, anon, authenticated, service_role;

-- Keep the existing review permission, row lock, version check and audit action.
-- Creation and campaign approval share a transaction, so a failed form cannot
-- leave a published campaign without an assigned recipient.
create or replace function public.review_community_campaign(
  p_id uuid, p_status text, p_note text, p_version integer
) returns void
language plpgsql security definer set search_path = '' as $$
declare campaign public.community_campaigns;
begin
  if not private.has_permission('fundraising') then
    raise exception 'Fundraising permission required.';
  end if;
  if p_status is null or p_status not in ('published', 'rejected', 'closed')
    or char_length(coalesce(p_note, '')) > 1000 then
    raise exception 'Choose a valid decision.';
  end if;
  if p_status = 'rejected' and char_length(trim(coalesce(p_note, ''))) < 5 then
    raise exception 'Explain what needs changing.';
  end if;
  select * into campaign from public.community_campaigns where id = p_id for update;
  if campaign.id is null or p_version is distinct from campaign.version then
    raise exception 'This campaign changed. Reload before reviewing.';
  end if;
  if p_status = 'published' then perform private.ensure_campaign_enquiry(p_id); end if;
  update public.community_campaigns
    set status = p_status, review_note = coalesce(p_note, ''), reviewed_by = auth.uid(),
      updated_at = now(), version = version + 1
    where id = p_id;
  perform private.operations_audit('community_campaigns', p_id, upper(p_status));
end;
$$;
revoke all on function public.review_community_campaign(uuid, text, text, integer) from public, anon;
grant execute on function public.review_community_campaign(uuid, text, text, integer) to authenticated;

-- Backfill only already-approved, published campaigns. Pending/rejected/closed
-- pages stay as they are; publication will create their form when appropriate.
do $$
declare campaign record;
begin
  for campaign in select id from public.community_campaigns
    where status = 'published' and enquiry_form_id is null order by id
  loop
    perform private.ensure_campaign_enquiry(campaign.id);
  end loop;
end;
$$;

-- Availability is enforced in the engine as well as on the campaign page.
-- Explicit form closures and missing eligible recipients remain independent
-- reasons to close a form, even after the campaign is reopened.
create function private.campaign_form_accepting(p_form_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.community_campaigns
    where enquiry_form_id = p_form_id and status <> 'published'
  )
$$;
revoke all on function private.campaign_form_accepting(uuid) from public, anon, authenticated, service_role;

create or replace function private.get_public_form(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', f.id, 'slug', f.slug, 'title', v.title, 'description', v.description,
    'version', v.version, 'schema', v.schema
  )
  from public.custom_forms f
  join public.custom_form_versions v on v.form_id = f.id and v.version = f.published_version
  where f.slug = p_slug and f.enabled and private.campaign_form_accepting(f.id)
    and exists (
      select 1 from public.custom_form_staff s
      where s.form_id = f.id and s.role = 'responsible'
        and private.staff_custom_form(f.id, s.user_id)
    )
$$;

create or replace function private.list_public_forms()
returns table(id uuid, slug text, title text, description text, version integer)
language sql stable security definer set search_path = '' as $$
  select f.id, f.slug, v.title, v.description, v.version
  from public.custom_forms f
  join public.custom_form_versions v on v.form_id = f.id and v.version = f.published_version
  where f.enabled and private.campaign_form_accepting(f.id)
    and exists (
      select 1 from public.custom_form_staff s
      where s.form_id = f.id and s.role = 'responsible'
        and private.staff_custom_form(f.id, s.user_id)
    )
  order by v.title limit 200
$$;

-- A CMS page linked to a campaign form shows the same availability as the
-- form engine, rather than advertising a form that the campaign has closed.
create or replace function private.public_site_page(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'slug', p.slug, 'title', p.title, 'body', p.body,
    'image_url', p.image_url, 'placement', p.placement, 'kind', p.kind,
    'schedule', p.schedule, 'registration', p.registration,
    'source_poster_id', p.source_poster_id,
    'form', case when f.id is null then null else jsonb_build_object(
      'id', f.id,
      'slug', case when f.published_version is not null then f.slug end,
      'open', private.get_public_form(f.slug) is not null
    ) end
  )
  from public.site_pages p left join public.custom_forms f on f.id = p.form_id
  where p.slug = p_slug and p.published
$$;

-- Preserve the existing submission engine (validation, idempotency, rate limits,
-- tasks and uploads), and add a non-bypassable campaign lock around it.
alter function public.submit_custom_form(text, integer, jsonb, text, uuid, uuid, jsonb)
  set schema private;
alter function private.submit_custom_form(text, integer, jsonb, text, uuid, uuid, jsonb)
  rename to submit_custom_form_before_campaigns;
revoke all on function private.submit_custom_form_before_campaigns(text, integer, jsonb, text, uuid, uuid, jsonb)
  from public, anon, authenticated, service_role;

create function public.submit_custom_form(
  p_slug text, p_version integer, p_answers jsonb, p_source_key text, p_attempt uuid,
  p_user_id uuid default null, p_uploads jsonb default '[]'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare campaign public.community_campaigns;
begin
  -- FOR SHARE serializes a submission with a concurrent close/reject decision.
  -- The lock lasts through the underlying insert and its assigned follow-up.
  select c.* into campaign
  from public.community_campaigns c join public.custom_forms f on f.id = c.enquiry_form_id
  where f.slug = p_slug for share of c;
  if campaign.id is not null and campaign.status <> 'published' then
    raise exception 'Form unavailable: this campaign is not accepting enquiries';
  end if;
  return private.submit_custom_form_before_campaigns(
    p_slug, p_version, p_answers, p_source_key, p_attempt, p_user_id, p_uploads
  );
end;
$$;
revoke all on function public.submit_custom_form(text, integer, jsonb, text, uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.submit_custom_form(text, integer, jsonb, text, uuid, uuid, jsonb)
  to service_role;

create or replace function public.public_community_campaigns(p_slug text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'slug', c.slug, 'reference', c.reference, 'title', c.title,
    'organiser', c.organiser, 'story', c.story, 'category', c.category,
    'target_pence', c.target_pence, 'status', c.status,
    'raised_pence', coalesce((select sum(p.amount_pence) from public.community_payments p where p.campaign_id = c.id), 0),
    'created_at', c.created_at,
    'enquiry_form_slug', f.slug,
    'enquiry_form_open', c.status = 'published' and coalesce(private.get_public_form(f.slug) is not null, false)
  ) order by c.created_at desc), '[]'::jsonb)
  from (
    select * from public.community_campaigns
    where status in ('published', 'closed') and (p_slug is null or slug = p_slug)
    order by created_at desc limit 100
  ) c
  left join public.custom_forms f on f.id = c.enquiry_form_id
$$;
revoke all on function public.public_community_campaigns(text) from public;
grant execute on function public.public_community_campaigns(text) to anon, authenticated;

commit;
