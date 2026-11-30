// Run with: deno test --allow-env --deny-net tests/account-request-edge.test.ts
// Every external request is intercepted; no emails, users or live database writes.
const assert = (condition: unknown, message = 'Assertion failed') => {
  if (!condition) throw new Error(message);
};
type Handler = (request: Request) => Response | Promise<Response>;
let captured: Handler;
const originalServe = Deno.serve;
Deno.serve = ((fn: Handler) => {
  captured = fn;
  return {};
}) as typeof Deno.serve;
await import('../supabase/functions/request-access/index.ts');
const requestAccess = captured!;
await import('../supabase/functions/manage-user/index.ts');
const manage = captured!;
Deno.serve = originalServe;

Deno.test('account request and approval handlers preserve the request-only boundary', async (t) => {
  const env = {
    SUPABASE_URL: 'https://account-fixture.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-service-key',
    TURNSTILE_SECRET_KEY: '',
    JIC_SITE_URL: 'https://jicmasjid.org',
  };
  const originals = Object.fromEntries(Object.keys(env).map((key) => [key, Deno.env.get(key)]));
  for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
  const originalFetch = globalThis.fetch;
  const calls: { url: URL; body: Record<string, unknown> }[] = [];
  const actor = '10000000-0000-4000-8000-000000000001';
  const target = '10000000-0000-4000-8000-000000000002';
  const requestId = '10000000-0000-4000-8000-000000000003';
  let status = 'pending',
    claimDenied = false,
    existing = false,
    rateLimited = false;
  const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...headers },
    });
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
    calls.push({ url, body });
    if (url.pathname === '/rest/v1/rpc/submit_account_request')
      return rateLimited ? json({ message: 'request_rate_limit', code: 'P0001' }, 400) : json(null);
    if (url.pathname === '/auth/v1/user') return json({ id: actor });
    if (url.pathname === '/rest/v1/profiles')
      return json({ id: actor, is_active: true, is_owner: true, permissions: [], staff_kinds: [] });
    if (url.pathname === '/rest/v1/account_access_requests') {
      const row = {
        id: requestId,
        display_name: 'Fixture member',
        email: 'fixture@example.test',
        status,
        requested_permissions: [],
        approved_staff_kinds: [],
      };
      return url.searchParams.has('id')
        ? json(row)
        : json([row], 200, { 'Content-Range': '0-0/26' });
    }
    if (url.pathname === '/rest/v1/rpc/claim_account_request_review')
      return claimDenied
        ? json({ message: 'This account setup is already running.', code: 'P0001' }, 400)
        : json({ email: 'fixture@example.test', display_name: 'Fixture member' });
    if (url.pathname === '/rest/v1/rpc/account_request_user') return json(existing ? target : null);
    if (url.pathname === '/auth/v1/invite')
      return json({ id: target, email: 'fixture@example.test' });
    if (url.pathname === '/rest/v1/rpc/complete_account_request_review') return json(null);
    throw new Error(`Unmocked external request: ${url.pathname}`);
  }) as typeof fetch;
  const post = (handler: Handler, body: unknown) =>
    handler(
      new Request('https://edge-fixture.invalid', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer fixture-jwt',
          Origin: 'https://jicmasjid.org',
        },
        body: JSON.stringify(body),
      }),
    );
  try {
    await t.step(
      'public request saves only a sanitised need, with no account or email creation',
      async () => {
        calls.length = 0;
        const response = await post(requestAccess, {
          display_name: ' Fixture member ',
          email: 'Fixture@example.test',
          requested_role: 'member',
          requested_features: ['learning'],
          consent: true,
          permissions: ['users'],
          is_owner: true,
          status: 'approved',
        });
        assert(response.status === 200, await response.clone().text());
        assert(calls.length === 1 && calls[0].url.pathname.endsWith('/submit_account_request'));
        const payload = calls[0].body.p_body as Record<string, unknown>;
        assert(payload.email === 'fixture@example.test' && payload.requested_role === 'member');
        assert(!('permissions' in payload) && !('is_owner' in payload) && !('status' in payload));
        assert(/^[a-f0-9]{64}$/.test(String(calls[0].body.p_source_key)));
        assert(!JSON.stringify(payload).includes('fixture-service-key'));
        rateLimited = true;
        assert(
          (
            await post(requestAccess, {
              display_name: 'Fixture member',
              email: 'fixture@example.test',
              requested_role: 'member',
              consent: true,
            })
          ).status === 429,
        );
        rateLimited = false;
      },
    );
    await t.step('private queue is paginated and never selects review tokens', async () => {
      calls.length = 0;
      const response = await post(manage, { action: 'list_access_requests', offset: 0, limit: 25 });
      assert(response.status === 200, await response.clone().text());
      const result = await response.json();
      assert(result.count === 26 && result.has_more === true && result.limit === 25);
      const query = calls.find((call) => call.url.pathname.endsWith('/account_access_requests'))!
        .url.searchParams;
      assert(!query.get('select')?.includes('processing_token'));
      assert(query.get('select')?.includes('processing_until'));
      assert(query.get('select') !== '*');
    });
    await t.step('database claim must succeed before an invitation is attempted', async () => {
      calls.length = 0;
      claimDenied = true;
      const response = await post(manage, {
        action: 'approve_access_request',
        request_id: requestId,
        permissions: [],
        staff_kinds: [],
      });
      assert(response.status === 400, await response.clone().text());
      assert(
        !calls.some(
          (call) =>
            call.url.pathname.endsWith('/invite') ||
            call.url.pathname.endsWith('/complete_account_request_review'),
        ),
      );
      claimDenied = false;
    });
    await t.step(
      'approved new request claims, invites and completes with the same private token',
      async () => {
        calls.length = 0;
        const response = await post(manage, {
          action: 'approve_access_request',
          request_id: requestId,
          permissions: [],
          staff_kinds: [],
        });
        assert(response.status === 200, await response.clone().text());
        const result = await response.json();
        assert(result.created === true && !JSON.stringify(result).includes('token'));
        const claimIndex = calls.findIndex((call) =>
          call.url.pathname.endsWith('/claim_account_request_review'),
        );
        const inviteIndex = calls.findIndex((call) => call.url.pathname.endsWith('/invite'));
        const completeIndex = calls.findIndex((call) =>
          call.url.pathname.endsWith('/complete_account_request_review'),
        );
        assert(claimIndex < inviteIndex && inviteIndex < completeIndex);
        assert(calls[claimIndex].body.p_token === calls[completeIndex].body.p_token);
        assert(calls[completeIndex].body.p_target === target);
        assert(!('permissions' in ((calls[inviteIndex].body.data || {}) as object)));
      },
    );
    await t.step(
      'resuming looks up an existing invited account and uses recorded access',
      async () => {
        calls.length = 0;
        existing = true;
        status = 'approving';
        const response = await post(manage, {
          action: 'approve_access_request',
          request_id: requestId,
          permissions: ['users'],
          staff_kinds: ['trustee'],
        });
        assert(response.status === 200, await response.clone().text());
        assert((await response.json()).created === false);
        assert(!calls.some((call) => call.url.pathname.endsWith('/invite')));
        const claim = calls.find((call) =>
          call.url.pathname.endsWith('/claim_account_request_review'),
        )!;
        assert(
          JSON.stringify(claim.body.p_permissions) === '[]' &&
            JSON.stringify(claim.body.p_kinds) === '[]',
        );
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(originals))
      value === undefined ? Deno.env.delete(key) : Deno.env.set(key, value);
  }
});
