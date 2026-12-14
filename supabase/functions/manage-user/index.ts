import { createClient } from 'npm:@supabase/supabase-js@2.30.0';
import { readJson } from '../_shared/read-json.mjs';
import { accountSetupUrl } from './site-url.mjs';
import { AccountDeletionError, deleteStaffAccount } from './delete-account.mjs';
import { accountRequestPage, genericAccountRequestPayload } from '../_shared/account-request.mjs';
import {
  approveAccountRequest,
  regenerateAccountSetup,
  listAccountRequestReviews,
} from './account-activation.ts';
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
    if (body.action === 'prepare_access_request') {
      // Authorised people managers can originate a request. Its access and
      // identity must still be checked by the existing approval workflow.
      const prepared = genericAccountRequestPayload({
        display_name: body.display_name,
        email: body.email,
        consent: body.confirmed === true,
        message: 'Prepared by JIC staff after confirming the person’s request.',
      });
      const digest = await crypto.subtle.digest(
        'SHA-256', new TextEncoder().encode('jic-staff-account-request:' + user.id),
      );
      const sourceKey = Array.from(new Uint8Array(digest), (b) =>
        b.toString(16).padStart(2, '0')).join('');
      const { error: submitError } = await db.rpc('submit_account_request', {
        p_body: prepared, p_source_key: sourceKey,
      });
      if (submitError)
        throw new Error(submitError.message === 'request_rate_limit'
          ? 'Account preparation limit reached. Please try again in an hour.'
          : 'The account request could not be prepared. Refresh Pending requests.');
      const { data: pending, error: pendingError } = await db
        .from('account_access_requests').select('id,created_at')
        .eq('email', prepared.email).in('status', ['pending', 'approving']).single();
      if (pendingError || !pending)
        throw new Error('Refresh Pending requests to find the prepared account.');
      // Find its review page without downloading other people's details.
      const { count, error: countError } = await db
        .from('account_access_requests').select('id', { count: 'exact', head: true })
        .in('status', ['pending', 'approving']).lt('created_at', pending.created_at);
      if (countError)
        throw new Error('The request was prepared. Open Pending requests to review it.');
      await db.from('audit_log').insert({
        actor_id: user.id, actor_name: actor.display_name || 'Staff',
        table_name: 'account_access_requests', record_id: pending.id,
        action: 'PREPARE_ACCOUNT_REQUEST',
      });
      return Response.json({
        ok: true, request_id: pending.id, offset: Math.floor((count || 0) / 25) * 25,
      }, { headers });
    }
    if (body.action === 'list_access_requests') {
      const { offset, limit } = accountRequestPage(body);
      const result = await listAccountRequestReviews(db, actor, body.scope, offset, limit);
      return Response.json(result, { headers });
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
    if (
      body.action === 'approve_access_request' ||
      body.action === 'regenerate_request_setup_link'
    ) {
      const env = {
        siteUrl: Deno.env.get('JIC_SITE_URL'),
        supabaseUrl: Deno.env.get('SUPABASE_URL')!,
      };
      const result =
        body.action === 'approve_access_request'
          ? await approveAccountRequest(db, actor, body, env)
          : await regenerateAccountSetup(db, actor, body, env);
      return Response.json(result, { headers });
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
