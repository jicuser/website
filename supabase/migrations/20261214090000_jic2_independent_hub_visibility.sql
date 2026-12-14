-- JIC 2.0: independent hub visibility switches. These switches only affect
-- navigation. They do not assign roles, trustee status or database permissions.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create or replace function private.valid_account_features(p_features jsonb) returns boolean
language sql immutable set search_path='' as $$
  select case when p_features is null or jsonb_typeof(p_features)<>'object' then false
    else octet_length(p_features::text)<=4096
    and not exists(select 1 from jsonb_each(p_features) e where jsonb_typeof(e.value)<>'boolean'
      or e.key not in ('personal','personal.quran','personal.fajr','personal.qada','personal.activities',
        'learning','learning.classes','learning.attendance','learning.records','learning.meetings','learning.resources',
        'forms','forms.submissions','finance','finance.invoices','certificates','certificates.issued',
        'work','work.tasks','work.updates',
        'hubs','hubs.staff','hubs.volunteer','hubs.committee','hubs.madrasah',
        'hubs.trustee','hubs.website_admin')) end;
$$;

create or replace function private.account_feature_enabled(p_key text,p_account uuid default auth.uid()) returns boolean
language sql stable security definer set search_path='' as $$
  select private.active_account(p_account) and p_key in (
    'personal','personal.quran','personal.fajr','personal.qada','personal.activities',
    'learning','learning.classes','learning.attendance','learning.records','learning.meetings','learning.resources',
    'forms','forms.submissions','finance','finance.invoices','certificates','certificates.issued',
    'work','work.tasks','work.updates',
    'hubs','hubs.staff','hubs.volunteer','hubs.committee','hubs.madrasah',
    'hubs.trustee','hubs.website_admin')
    and coalesce((select coalesce((features->>split_part(p_key,'.',1))::boolean,true)
      and coalesce((features->>p_key)::boolean,true)
      from private.account_sections where account_id=p_account),true);
$$;

commit;
