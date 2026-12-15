import { createClient } from 'npm:@supabase/supabase-js@2.30.0';
import { handleAdminCredentials } from './handler.mjs';

// Each provider/RPC request has a deadline shorter than the database lease.
// Abort does not prove whether a native Auth write happened: the operation
// binding is retained and retries resolve it before attempting another create.
const boundedFetch: typeof fetch = (input, init = {}) => {
  const timeout = AbortSignal.timeout(20_000);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(input, { ...init, signal });
};

Deno.serve((req) => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: boundedFetch },
  });
  return handleAdminCredentials(req, db);
});
