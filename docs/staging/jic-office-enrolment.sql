-- STAGING ONLY: not picked up by Supabase migrations; do not run in production.
-- The caller validates the office reviewer, request and Auth identity before
-- issuing. This spike exercises storage and single consumption, not issuance.
begin;

create table private.jic_office_enrolments (
  request_id uuid primary key references public.account_access_requests (id),
  account_id uuid not null unique references auth.users (id),
  -- Pass a keyed 256-bit digest. Never pass a plaintext setup credential to SQL.
  credential_digest bytea not null unique check (octet_length(credential_digest) = 32),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  claimed_at timestamptz,
  check (expires_at > issued_at and expires_at <= issued_at + interval '30 minutes')
);

alter table private.jic_office_enrolments enable row level security;
revoke all on table private.jic_office_enrolments from public, anon, authenticated;
-- There is intentionally no exposed RPC, no service grant, and no integration
-- with the existing Auth flow. Only the staging database role runs this test.
commit;
