import { createClient } from 'npm:@supabase/supabase-js@2.30.0';
import { readJson } from '../_shared/read-json.mjs';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const denied = () => Response.json({ error: 'Sign-in failed. Check your details or use password recovery.' }, { status: 401, headers });
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
async function digest(secret: string, value: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return denied();
  try {
    const input = await readJson(req, 4096);
    const username = typeof input?.username === 'string' ? input.username.trim().toLowerCase() : '';
    const password = typeof input?.password === 'string' ? input.password : '';
    if (!/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(username) || !password || password.length > 1024) return denied();
    const url = Deno.env.get('SUPABASE_URL')!, serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    if (!url || !serviceKey || !anonKey) return denied();
    const admin = createClient(url, serviceKey, options);
    // The name limiter remains effective even if a forwarded address can be spoofed.
    const ip = (req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown').slice(0,128);
    const { data: permitted, error: rateError } = await admin.rpc('claim_username_login_attempt', {
      p_name_key: await digest(serviceKey, 'username:'+username),
      p_source_key: await digest(serviceKey, 'source:'+ip),
    });
    if (rateError || permitted !== true) return denied();
    const { data: identity, error: lookupError } = await admin.rpc('resolve_username_login', { p_username: username });
    if (lookupError) return denied();
    // Unknown aliases take the same provider path. Never return lookup data or provider errors.
    const auth = createClient(url, anonKey, options);
    const email = typeof identity?.email === 'string' ? identity.email : 'unregistered-' + crypto.randomUUID() + '@example.invalid';
    const { data, error } = await auth.auth.signInWithPassword({ email, password });
    if (error || !identity?.id || data.user?.id !== identity.id || data.session?.user?.id !== identity.id) {
      if (data?.session) await auth.auth.signOut().catch(() => {});
      return denied();
    }
    return Response.json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }, { headers });
  } catch { return denied(); }
});
