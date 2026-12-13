-- These switches only organise the signed-in home. Existing account permissions,
-- row policies, course assignments and family links remain unchanged.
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
        'forms','forms.submissions','finance','finance.invoices','certificates','certificates.issued','work','work.tasks','work.updates',
        'hubs','hubs.staff','hubs.volunteer','hubs.committee','hubs.madrasah')) end;
$$;

create or replace function public.get_account_access(p_account uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.can_read_account_settings(p_account) then raise exception 'Account management permission required.';end if;
  return private.account_settings_snapshot(p_account,true) || jsonb_build_object('hub_visibility_supported',true);
end;$$;

commit;
