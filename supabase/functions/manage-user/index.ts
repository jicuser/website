import { createClient } from 'npm:@supabase/supabase-js@2.30.0';
import { readJson } from '../_shared/read-json.mjs';
import { accountSetupUrl } from './site-url.mjs';
import { AccountDeletionError, deleteStaffAccount } from './delete-account.mjs';
import { accountRequestPage } from '../_shared/account-request.mjs';
import {
  hasPermission,
  validateAccess,
  validateDelegation,
  canManageAccount,
} from '../_shared/access.js';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return Response.json({ error: 'Use POST' }, { status: 405, headers });
  try {
    const db = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || '';
    const {
      data: { user },
      error: authError,
    } = await db.auth.getUser(token);
    if (authError || !user)
      return Response.json({ error: 'Sign in again.' }, { status: 401, headers });
    const { data: actor } = await db.from('profiles').select('*').eq('id', user.id).single();
    if (!hasPermission(actor, 'users'))
      return Response.json(
        { error: 'Staff management permission required.' },
        { status: 403, headers },
      );
    const body = await readJson(req, 8000);
    if (body.action === 'list_access_requests') {
      const { offset, limit } = accountRequestPage(body);
      const { data, error, count } = await db
        .from('account_access_requests')
        .select(
          'id,display_name,email,requested_role,requested_features,message,requested_permissions,approved_staff_kinds,status,created_at,reviewed_at,reviewed_by,auth_user_id,processing_until',
          { count: 'exact' },
        )
        .in('status', ['pending', 'approving'])
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(offset, offset + limit - 1);
      if (error) throw error;
      return Response.json(
        {
          ok: true,
          requests: data || [],
          count: count ?? 0,
          offset,
          limit,
          has_more: offset + (data?.length || 0) < (count ?? 0),
        },
        { headers },
      );
    }
    if (body.action === 'reject_access_request') {
      if (typeof body.request_id !== 'string') throw new Error('Choose an access request.');
      const { error } = await db.rpc('resolve_account_request', {
        p_actor: user.id,
        p_request: body.request_id,
        p_target: null,
        p_permissions: [],
        p_kinds: [],
        p_approve: false,
      });
      if (error) throw error;
      return Response.json({ ok: true }, { headers });
    }
    if (body.action === 'approve_access_request') {
      if (typeof body.request_id !== 'string') throw new Error('Choose an access request.');
      const { data: request, error: requestError } = await db
        .from('account_access_requests')
        .select('*')
        .eq('id', body.request_id)
        .in('status', ['pending', 'approving'])
        .single();
      if (requestError || !request) throw new Error('This access request is no longer pending.');
      const access = validateDelegation(
        actor,
        validateAccess(
          request.status === 'approving'
            ? {
                permissions: request.requested_permissions,
                staff_kinds: request.approved_staff_kinds,
              }
            : body,
        ),
      );
      const reviewToken = crypto.randomUUID();
      const { data: approval, error: claimError } = await db.rpc('claim_account_request_review', {
        p_actor: user.id,
        p_request: request.id,
        p_permissions: access.permissions,
        p_kinds: access.staff_kinds,
        p_token: reviewToken,
      });
      if (claimError || !approval)
        throw new Error(
          claimError?.message || 'The review could not be started. Refresh and try again.',
        );
      const email = String(approval.email).trim().toLowerCase();
      const { data: existingId, error: lookupError } = await db.rpc('account_request_user', {
        p_request_id: request.id,
      });
      if (lookupError) throw lookupError;
      const created = !existingId;
      let targetUser = existingId ? { id: existingId } : null;
      if (!targetUser) {
        const invited = await db.auth.admin.inviteUserByEmail(email, {
          data: { display_name: approval.display_name },
          redirectTo: accountSetupUrl(Deno.env.get('JIC_SITE_URL')),
        });
        if (invited.error || !invited.data.user)
          throw new Error(invited.error?.message || 'Invitation could not be created.');
        targetUser = invited.data.user;
      }
      const { error: resolveError } = await db.rpc('complete_account_request_review', {
        p_actor: user.id,
        p_request: request.id,
        p_target: targetUser.id,
        p_token: reviewToken,
      });
      if (resolveError) throw resolveError;
      return Response.json({ ok: true, created }, { headers });
    }
    if (body.action === 'invite') {
      return Response.json(
        { error: 'New accounts require an account request. Review it in Pending requests.' },
        { status: 403, headers },
      );
    }
    if (typeof body.user_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.user_id))
      throw new Error('Choose a staff account.');
    const { data: target } = await db.from('profiles').select('*').eq('id', body.user_id).single();
    if (!target) throw new Error('Staff account not found.');
    if (body.action === 'delete') {
      const result = await deleteStaffAccount(db, actor, target, body.confirmation);
      return Response.json(result, { headers });
    }
    if (body.action === 'send_setup') {
      const setup = accountSetupUrl(Deno.env.get('JIC_SITE_URL'));
      if (!target.is_active || (target.id !== user.id && !canManageAccount(actor, target)))
        throw new Error('You cannot send a setup email for this account.');
      const { data, error } = await db.auth.admin.getUserById(target.id);
      if (error || !data.user?.email) throw new Error('This account has no email address.');
      const { error: sendError } = await db.auth.resetPasswordForEmail(data.user.email, {
        redirectTo: setup,
      });
      if (sendError) throw sendError;
      await db.from('audit_log').insert({
        actor_id: user.id,
        actor_name: actor.display_name || 'Staff',
        table_name: 'profiles',
        record_id: target.id,
        action: 'SEND_SETUP',
      });
      return Response.json({ ok: true }, { headers });
    }
    const args: Record<string, unknown> = { actor: user.id, target: target.id };
    if (body.action === 'set_permissions') {
      const access = validateDelegation(actor, validateAccess(body));
      args.new_permissions = access.permissions;
      args.new_kinds = access.staff_kinds;
    } else if (body.action === 'set_active' && typeof body.is_active === 'boolean')
      args.enabled = body.is_active;
    else throw new Error('Unsupported action.');
    const { error } = await db.rpc('manage_staff_access', args);
    if (error) throw error;
    return Response.json({ ok: true }, { headers });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Request failed.' },
      { status: error instanceof AccountDeletionError ? error.status : 400, headers },
    );
  }
});
