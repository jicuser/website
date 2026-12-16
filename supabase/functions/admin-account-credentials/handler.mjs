import { readJson } from '../_shared/read-json.mjs';
import { hasPermission, validateAccess, validateDelegation } from '../_shared/access.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QUEUE_ACTIONS = new Set(['hold_request', 'resume_request', 'delete_request']);
const RESERVED = new Set(['admin', 'administrator', 'root', 'superadmin', 'support', 'jic', 'system']);
const SAFE_ERRORS = new Set([
  'Account management permission required.', 'Account not found.', 'This account is protected.',
  'You can only manage accounts within your permissions.', 'That username is unavailable.',
  'Choose valid account details.', 'Account request not found.', 'This operation belongs to different account details.',
  'This account update is still running. Try again shortly.', 'This request has already been reviewed.',
  'Enter a name between 2 and 120 characters.', 'Enter a valid email address or leave it blank.',
  'Choose valid account access.', 'An account already uses that email. Open it in Accounts.',
  'Choose an account.', 'Activate this account before changing its credentials.', 'This account is unavailable.',
  'An account credential update is already pending. Retry the original update.',
  'This account update has changed. Refresh before continuing.', 'The account no longer matches this operation.',
  'Profile changed. Refresh before saving.', 'The native account credential update is not complete.',
  'This account review has changed. Refresh before continuing.', 'Choose a request action.',
  'This account request is already being processed.', 'An approved account request cannot be deleted here.',
  'Only a pending request can be put on hold.', 'Only a held request can be resumed.',
]);
const PENDING_MESSAGE = 'The account update is not finished. Retry with the same details.';
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};

class CredentialError extends Error {
  constructor(message, status = 400, pending = false, passwordRejected = false) {
    super(message);
    this.status = status;
    this.pending = pending;
    this.passwordRejected = passwordRejected;
  }
}
const fail = (message, status = 400) => { throw new CredentialError(message, status); };
const identifier = (value, message) => typeof value === 'string' && UUID.test(value) ? value : fail(message);

export function credentialPayload(body, actor) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Choose valid account details.');
  if (QUEUE_ACTIONS.has(body.action)) {
    return { action: body.action, request_id: identifier(body.request_id, 'Choose an account request.') };
  }
  if (!['create_account', 'set_credentials'].includes(body.action)) fail('Choose an account action.');
  const operation_id = identifier(body.operation_id, 'Choose a valid account update.');
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  if (!/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(username) || /[_.-]{2}/.test(username) || RESERVED.has(username))
    fail('Use a username of 3–32 letters, numbers, dots, underscores or hyphens.');
  const password = body.password === undefined || body.password === '' ? null : body.password;
  if ((body.action === 'create_account' && password === null) ||
    (password !== null && (typeof password !== 'string' || password.length < 12 ||
      password.length > 72 || new TextEncoder().encode(password).length > 72)))
    fail('Use a password of 12–72 characters.');
  if (body.action === 'set_credentials') {
    return { action: body.action, operation_id,
      account_id: identifier(body.account_id, 'Choose an account.'), username, password };
  }
  const request_id = body.request_id == null ? null : identifier(body.request_id, 'Choose an account request.');
  if (body.display_name != null && typeof body.display_name !== 'string') fail('Enter a valid name.');
  const display_name = typeof body.display_name === 'string' && body.display_name.trim() ? body.display_name.trim() : username;
  const email = body.email == null || body.email === '' ? null :
    typeof body.email === 'string' ? body.email.trim().toLowerCase() : fail('Enter a valid email address or leave it blank.');
  if (!request_id && (display_name.length < 2 || display_name.length > 120 || /[\u0000-\u001f\u007f]/.test(display_name)))
    fail('Enter a name between 2 and 120 characters.');
  if (!request_id && email !== null && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
    fail('Enter a valid email address or leave it blank.');
  let access;
  try {
    access = validateDelegation(actor, validateAccess({ permissions: body.permissions ?? [], staff_kinds: body.staff_kinds ?? [] }));
  } catch { fail('Choose valid account access.'); }
  return { action: body.action, operation_id, request_id, display_name, email,
    username, password, permissions: access.permissions.sort(), staff_kinds: access.staff_kinds.sort() };
}

async function workflow(db, name, args) {
  let result;
  try { result = await db.rpc(name, args); } catch { throw new CredentialError(PENDING_MESSAGE, 503, true); }
  if (result.error) {
    const message = SAFE_ERRORS.has(result.error.message) ? result.error.message : PENDING_MESSAGE;
    const running = message === 'This account update is still running. Try again shortly.';
    throw new CredentialError(message, running ? 409 : 400, running || message === PENDING_MESSAGE);
  }
  return result.data;
}

function checkedContext(value, expectedKind) {
  if (!value || typeof value !== 'object' || !UUID.test(value.operation_id) ||
    value.kind !== expectedKind || !['pending', 'prepared', 'completed'].includes(value.status) ||
    typeof value.username !== 'string' || typeof value.email !== 'string' ||
    !UUID.test(value.creation_nonce) || (value.target_id !== null && !UUID.test(value.target_id)))
    throw new CredentialError(PENDING_MESSAGE, 503);
  return value;
}

function belongsToOperation(user, context) {
  return user && typeof user.id === 'string' && UUID.test(user.id) &&
    typeof user.email === 'string' && user.email.toLowerCase() === context.email.toLowerCase() &&
    user.app_metadata?.jic_credential_operation === context.operation_id &&
    user.app_metadata?.jic_credential_nonce === context.creation_nonce;
}

function done(context, requestedOperationId) {
  if (!UUID.test(context.target_id)) throw new CredentialError(PENDING_MESSAGE, 503);
  return { ok: true, account_id: context.target_id, username: context.username,
    operation_id: context.operation_id, requested_operation_id: requestedOperationId, operation_status: 'done' };
}

function checkPasswordRejection(error) {
  // The installed native SDK may omit provider error codes. A definite 4xx
  // password rejection is safe to classify, but its raw message stays private.
  if (error && [400, 422].includes(error.status) &&
    (error.code === 'weak_password' || (typeof error.message === 'string' && /password/i.test(error.message))))
    throw new CredentialError('This password was not accepted. Choose another password.', 400, true, true);
}

// Inject a fresh service client per request. This handler never sends mail and
// never returns provider objects, emails, metadata, credentials or session data.
export async function handleAdminCredentials(req, db, randomId = () => crypto.randomUUID()) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return Response.json({ error: 'Use POST.' }, { status: 405, headers });
  let operation;
  let lease;
  let actorId;
  let operationId;
  let requestedOperationId;
  let providerUpdated = false;
  try {
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || '';
    if (!token) fail('Sign in again.', 401);
    const verified = await db.auth.getUser(token);
    if (verified.error || !verified.data?.user?.id) fail('Sign in again.', 401);
    actorId = verified.data.user.id;
    const { data: actor, error: profileError } = await db.from('profiles').select('id,is_active,is_owner,permissions,staff_kinds').eq('id', actorId).single();
    if (profileError || !hasPermission(actor, 'users')) fail('Account management permission required.', 403);
    const body = credentialPayload(await readJson(req, 8192), actor);
    if (QUEUE_ACTIONS.has(body.action)) {
      await workflow(db, 'manage_account_request_queue', {
        p_actor: actorId, p_request: body.request_id, p_action: body.action,
      });
      return Response.json({ ok: true }, { headers });
    }
    operationId = body.operation_id;
    requestedOperationId = body.operation_id;
    lease = randomId();
    operation = checkedContext(await workflow(db, 'claim_admin_credential_operation', {
      p_actor: actorId, p_operation: operationId, p_kind: body.action,
      p_request: body.request_id ?? null, p_account: body.account_id ?? null,
      p_username: body.username, p_display_name: body.display_name ?? '', p_email: body.email ?? null,
      p_permissions: body.permissions ?? [], p_kinds: body.staff_kinds ?? [],
      p_password_requested: body.password !== null, p_token: lease,
    }), body.action);
    operationId = operation.operation_id;
    if (operation.status === 'completed') return Response.json(done(operation, requestedOperationId), { headers });
    if (body.action === 'create_account' && operation.target_id === null) {
      let created;
      try {
        created = await db.auth.admin.createUser({
          email: operation.email, password: body.password, email_confirm: false, ban_duration: '876000h',
          user_metadata: { display_name: operation.display_name },
          app_metadata: { jic_credential_operation: operationId, jic_credential_nonce: operation.creation_nonce },
        });
      } catch { throw new CredentialError(PENDING_MESSAGE, 503); }
      checkPasswordRejection(created.error);
      if (created.error || !belongsToOperation(created.data?.user, operation))
        throw new CredentialError(PENDING_MESSAGE, 503);
    }
    operation = checkedContext(await workflow(db, 'prepare_admin_credential_operation', {
      p_actor: actorId, p_operation: operationId, p_token: lease,
    }), body.action);
    if (!UUID.test(operation.target_id)) throw new CredentialError(PENDING_MESSAGE, 503);
    if (body.password !== null) {
      let updated;
      try {
        updated = await db.auth.admin.updateUserById(operation.target_id, {
          password: body.password, email_confirm: true,
          ...(body.action === 'create_account' ? { ban_duration: 'none' } : {}),
        });
      } catch { throw new CredentialError(PENDING_MESSAGE, 503); }
      checkPasswordRejection(updated.error);
      if (updated.error || updated.data?.user?.id !== operation.target_id ||
        (body.action === 'create_account' && !belongsToOperation(updated.data.user, operation)))
        throw new CredentialError(PENDING_MESSAGE, 503);
      providerUpdated = true;
    }
    const completed = await workflow(db, 'complete_admin_credential_operation', {
      p_actor: actorId, p_operation: operationId, p_token: lease,
    });
    if (completed?.ok !== true || completed.account_id !== operation.target_id ||
      completed.username !== operation.username || completed.operation_id !== operationId ||
      completed.operation_status !== 'done') throw new CredentialError(PENDING_MESSAGE, 503);
    return Response.json(done({ ...operation, status: 'completed' }, requestedOperationId), { headers });
  } catch (error) {
    const pending = Boolean(operation && operation.status !== 'completed') || error?.pending === true;
    if (operation && lease && operation.status !== 'completed') {
      try { await db.rpc('release_admin_credential_operation', {
        p_actor: actorId, p_operation: operationId, p_token: lease, p_provider_updated: providerUpdated,
      }); } catch { /* An uncertain lease is left to expire; no destructive rollback. */ }
    }
    const message = error instanceof CredentialError ? error.message :
      pending ? PENDING_MESSAGE : 'The account request could not be completed.';
    return Response.json({ error: message,
      ...(operationId ? { operation_id: operationId } : {}),
      ...(requestedOperationId ? { requested_operation_id: requestedOperationId } : {}),
      ...(error?.passwordRejected === true ? { password_rejected: true } : {}),
      operation_status: pending ? 'pending' : 'failed', retryable: pending,
    }, { status: error instanceof CredentialError ? error.status : 400, headers });
  }
}
