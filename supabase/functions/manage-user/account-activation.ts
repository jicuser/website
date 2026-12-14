import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.30.0';
import { validateAccess, validateDelegation } from '../_shared/access.js';
import { accountSetupUrl, isSetupProviderRedirect } from './site-url.mjs';

type Actor = {
  id: string;
  is_active: boolean;
  is_owner: boolean;
  permissions: string[];
  staff_kinds?: string[];
};
type Context = {
  request_id: string;
  email: string;
  display_name: string;
  creation_nonce: string;
  delivery: 'manual_link' | 'email';
  target_id: string | null;
  request_owned: boolean;
  setup_eligible: boolean;
  account_usable: boolean;
  already_activated: boolean;
  status: 'approving' | 'approved';
};
type Environment = { siteUrl?: string; supabaseUrl: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_WORKFLOW_ERRORS = new Set([
  'This account review has changed. Refresh before continuing.',
  'Staff management permission required.',
  'This account is protected.',
  'You can only manage permissions you hold.',
  'The account no longer matches this request.',
  'This account is unavailable. Manage its access separately.',
  'A setup link is not available for this account.',
  'This account setup is already running. Refresh shortly.',
  'This request has already been reviewed.',
  'Choose how to provide account setup.',
  'Choose a valid request page.',
]);

// Never relay provider errors: they may contain an email, URL or credential.
async function workflow(db: SupabaseClient, name: string, args: Record<string, unknown>) {
  let result;
  try {
    result = await db.rpc(name, args);
  } catch {
    throw new Error('Account setup could not be confirmed. Refresh before trying again.');
  }
  if (result.error) {
    const message = result.error.message;
    throw new Error(
      SAFE_WORKFLOW_ERRORS.has(message)
        ? message
        : 'Account setup could not be confirmed. Refresh before trying again.',
    );
  }
  return result.data;
}

function context(value: unknown): Context {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Account setup could not be confirmed. Refresh before trying again.');
  const result = value as Context;
  if (
    !UUID.test(result.request_id) ||
    !UUID.test(result.creation_nonce) ||
    typeof result.email !== 'string' ||
    typeof result.display_name !== 'string' ||
    !['email', 'manual_link'].includes(result.delivery) ||
    (result.target_id !== null && !UUID.test(result.target_id)) ||
    typeof result.request_owned !== 'boolean' ||
    typeof result.setup_eligible !== 'boolean' ||
    typeof result.account_usable !== 'boolean' ||
    typeof result.already_activated !== 'boolean'
  )
    throw new Error('Account setup could not be confirmed. Refresh before trying again.');
  return result;
}

function boundUser(user: unknown, request: Context): boolean {
  if (!user || typeof user !== 'object' || !request.target_id) return false;
  const value = user as Record<string, unknown>;
  const metadata = value.app_metadata as Record<string, unknown> | undefined;
  return (
    value.id === request.target_id &&
    typeof value.email === 'string' &&
    value.email.toLowerCase() === request.email.toLowerCase() &&
    metadata?.jic_account_request_id === request.request_id &&
    metadata?.jic_account_creation_nonce === request.creation_nonce
  );
}

function checkedSetupLink(
  data: unknown,
  request: Context,
  setupUrl: string,
  supabaseUrl: string,
): string {
  if (!data || typeof data !== 'object')
    throw new Error('The setup link could not be prepared. Refresh and try again.');
  const result = data as { user?: Record<string, unknown>; properties?: Record<string, unknown> };
  if (
    !boundUser(result.user, request) ||
    result.user?.email_confirmed_at ||
    result.user?.last_sign_in_at ||
    result.user?.deleted_at
  )
    throw new Error('A setup link is not available for this account.');
  const properties = result.properties;
  const value = properties?.action_link;
  if (
    typeof value !== 'string' ||
    value.length > 8192 ||
    properties?.verification_type !== 'invite' ||
    typeof properties.redirect_to !== 'string' ||
    !isSetupProviderRedirect(properties.redirect_to, setupUrl)
  )
    throw new Error('Account setup is not configured correctly. Check the setup redirect.');
  try {
    const url = new URL(value);
    const authUrl = new URL(supabaseUrl);
    if (
      url.protocol !== 'https:' ||
      url.origin !== authUrl.origin ||
      url.pathname !== '/auth/v1/verify' ||
      url.username ||
      url.password ||
      url.hash ||
      url.searchParams.get('type') !== 'invite' ||
      url.searchParams.get('redirect_to') !== properties.redirect_to ||
      (properties.hashed_token != null &&
        properties.hashed_token !== url.searchParams.get('token')) ||
      !/^[A-Za-z0-9_-]{16,2048}$/.test(url.searchParams.get('token') || '') ||
      ['type', 'redirect_to', 'token'].some((key) => url.searchParams.getAll(key).length !== 1) ||
      [...url.searchParams.keys()].some((key) => !['type', 'redirect_to', 'token'].includes(key))
    )
      throw new Error('Invalid setup destination');
    // A native verification GET consumes the invitation. Hand off a first-party
    // page instead; fragments are not sent in HTTP requests or referrers. That
    // page verifies only after an explicit user action. Native `token` is already
    // the TokenHash expected by verifyOtp, so do not hash it again.
    const handoff = new URL(setupUrl);
    handoff.hash = new URLSearchParams({ invite_token: url.searchParams.get('token')! }).toString();
    return handoff.toString();
  } catch {
    throw new Error('Account setup is not configured correctly. Check the setup redirect.');
  }
}

class SetupDeliveryUnavailable extends Error {}
const DELIVERY_ERROR = 'The setup link could not be prepared. Refresh and try again.';

async function generateSetupLink(db: SupabaseClient, request: Context, env: Environment) {
  if (!request.request_owned || !request.setup_eligible)
    throw new Error('A setup link is not available for this account.');
  const setupUrl = accountSetupUrl(env.siteUrl);
  let generated;
  try {
    generated = await db.auth.admin.generateLink({
      type: 'invite',
      email: request.email,
      options: { redirectTo: setupUrl },
    });
  } catch {
    throw new SetupDeliveryUnavailable(DELIVERY_ERROR);
  }
  if (generated.error) {
    const status = generated.error.status;
    if (typeof status === 'number' && (status === 0 || status === 429 || status >= 500))
      throw new SetupDeliveryUnavailable(DELIVERY_ERROR);
    throw new Error(DELIVERY_ERROR);
  }
  return checkedSetupLink(generated.data, request, setupUrl, env.supabaseUrl);
}

function requestId(value: unknown): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new Error('Choose an account request.');
  return value;
}

export async function approveAccountRequest(
  db: SupabaseClient,
  actor: Actor,
  body: Record<string, unknown>,
  env: Environment,
) {
  const id = requestId(body.request_id);
  const delivery = body.delivery ?? 'email';
  if (delivery !== 'email' && delivery !== 'manual_link')
    throw new Error('Choose how to provide account setup.');
  const { data: row, error } = await db
    .from('account_access_requests')
    .select('id,status,requested_permissions,approved_staff_kinds')
    .eq('id', id)
    .in('status', ['pending', 'approving'])
    .single();
  if (error || !row) throw new Error('This request has already been reviewed.');
  const access = validateDelegation(
    actor,
    validateAccess(
      row.status === 'approving'
        ? { permissions: row.requested_permissions, staff_kinds: row.approved_staff_kinds }
        : body,
    ),
  );
  const token = crypto.randomUUID();
  let request = context(
    await workflow(db, 'claim_account_request_activation', {
      p_actor: actor.id,
      p_request: id,
      p_permissions: access.permissions,
      p_kinds: access.staff_kinds,
      p_token: token,
      p_delivery: delivery,
    }),
  );

  if (!request.target_id) {
    let created;
    try {
      created = await db.auth.admin.createUser({
        email: request.email,
        email_confirm: false,
        user_metadata: { display_name: request.display_name },
        app_metadata: {
          jic_account_request_id: id,
          jic_account_creation_nonce: request.creation_nonce,
        },
      });
    } catch {
      throw new Error('Account creation could not be confirmed. Refresh before trying again.');
    }
    if (created.error || !created.data.user)
      throw new Error('Account creation could not be confirmed. Refresh before trying again.');
    request = context(
      await workflow(db, 'account_request_review_context', {
        p_actor: actor.id,
        p_request: id,
        p_token: token,
        p_setup_only: false,
      }),
    );
    if (!boundUser(created.data.user, request))
      throw new Error('The account no longer matches this request.');
  }
  if (!request.target_id)
    throw new Error('Account creation could not be confirmed. Refresh before trying again.');
  if (!request.account_usable) throw new Error('A setup link is not available for this account.');

  let setupLink: string | undefined;
  let invitationSent = false;
  if (request.delivery === 'manual_link' && request.request_owned) {
    if (request.setup_eligible) {
      try {
        setupLink = await generateSetupLink(db, request, env);
      } catch (error) {
        // A temporary provider outage may leave this request-owned account
        // in Needs setup. Identity, permission and URL failures still fail closed.
        if (!(error instanceof SetupDeliveryUnavailable)) throw error;
      }
    } else if (!request.already_activated)
      throw new Error('A setup link is not available for this account.');
  } else if (request.delivery === 'email' && request.request_owned && request.setup_eligible) {
    // Native account creation has already bound this exact unconfirmed user. Mail
    // failure must not trap it: finish approval and offer Needs setup instead.
    try {
      const invited = await db.auth.admin.inviteUserByEmail(request.email, {
        redirectTo: accountSetupUrl(env.siteUrl),
      });
      if (!invited.error) {
        if (!boundUser(invited.data.user, request)) throw new Error('Account identity changed');
        invitationSent = true;
      }
    } catch {
      invitationSent = false;
    }
  }

  // This rechecks the lease, reviewer, exact Auth identity and (for manual links)
  // unused state after generation. No link leaves this function before success.
  await workflow(db, 'complete_account_request_activation', {
    p_actor: actor.id,
    p_request: id,
    p_target: request.target_id,
    p_token: token,
    p_link_issued: Boolean(setupLink),
  });
  const created = request.request_owned && request.setup_eligible;
  return {
    ok: true,
    account_id: request.target_id,
    created,
    delivery: request.delivery,
    recipient: { name: request.display_name, email: request.email },
    ...(setupLink ? { setup_link: setupLink } : {}),
    ...(request.delivery === 'email' ? { invitation_sent: invitationSent } : {}),
    needs_setup: created && !invitationSent && !setupLink,
    already_activated: request.already_activated,
  };
}

export async function regenerateAccountSetup(
  db: SupabaseClient,
  actor: Actor,
  body: Record<string, unknown>,
  env: Environment,
) {
  const id = requestId(body.request_id);
  const token = crypto.randomUUID();
  const request = context(
    await workflow(db, 'claim_account_request_setup', {
      p_actor: actor.id,
      p_request: id,
      p_token: token,
    }),
  );
  const setupLink = await generateSetupLink(db, request, env);
  await workflow(db, 'complete_account_request_setup', {
    p_actor: actor.id,
    p_request: id,
    p_target: request.target_id,
    p_token: token,
  });
  return {
    ok: true,
    created: true,
    delivery: 'manual_link',
    setup_link: setupLink,
    recipient: { name: request.display_name, email: request.email },
    needs_setup: false,
  };
}

export async function listAccountRequestReviews(
  db: SupabaseClient,
  actor: Actor,
  scope: unknown,
  offset: number,
  limit: number,
) {
  if (scope !== undefined && scope !== 'pending' && scope !== 'needs_setup')
    throw new Error('Choose a valid request page.');
  const result = await workflow(db, 'list_account_request_reviews', {
    p_actor: actor.id,
    p_scope: scope || 'pending',
    p_offset: offset,
    p_limit: limit,
  });
  return { ok: true, ...result };
}
