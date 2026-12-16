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
  const nonce = '10000000-0000-4000-8000-000000000004';
  const email = 'fixture@example.test';
  const setupUrl = 'https://jicmasjid.org/admin/setup';
  const secret = 'fixture-one-time-token-12345678';
  const actionLink = `https://account-fixture.invalid/auth/v1/verify?type=invite&token=${secret}&redirect_to=${encodeURIComponent(setupUrl)}`;
  const handoffLink = `${setupUrl}#invite_token=${secret}`;
  let status = 'pending',
    delivery = 'email',
    existing = false,
    owned = false,
    activated = false;
  let claimDenied = false,
    completeDenied = false,
    rateLimited = false,
    createUncertain = false,
    emailFailure = false,
    linkProviderUnavailable = false;
  let generatedOverride: Record<string, unknown> = {};
  const nativeUser = () => ({
    id: target,
    email,
    email_confirmed_at: activated ? '2026-11-30T10:00:00Z' : null,
    last_sign_in_at: activated ? '2026-11-30T10:00:00Z' : null,
    app_metadata: owned
      ? { jic_account_request_id: requestId, jic_account_creation_nonce: nonce }
      : {},
  });
  const trustedContext = () => ({
    request_id: requestId,
    email,
    display_name: 'Fixture member',
    creation_nonce: nonce,
    delivery,
    target_id: existing ? target : null,
    request_owned: existing && owned,
    setup_eligible: existing && owned && !activated,
    account_usable: existing,
    already_activated: existing && owned && activated,
    status,
  });
  const reset = () => {
    calls.length = 0;
    status = 'pending';
    delivery = 'email';
    existing = false;
    owned = false;
    activated = false;
    claimDenied = false;
    completeDenied = false;
    createUncertain = false;
    emailFailure = false;
    linkProviderUnavailable = false;
    generatedOverride = {};
  };
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
    calls.push({ url, body });
    if (url.pathname === '/rest/v1/rpc/submit_account_request')
      return rateLimited ? json({ message: 'request_rate_limit', code: 'P0001' }, 400) : json(null);
    if (url.pathname === '/auth/v1/user') return json({ id: actor });
    if (url.pathname === '/rest/v1/profiles')
      return json({ id: actor, is_active: true, is_owner: true, permissions: [], staff_kinds: [] });
    if (url.pathname === '/rest/v1/account_access_requests')
      return json({ id: requestId, status, requested_permissions: [], approved_staff_kinds: [] });
    if (url.pathname === '/rest/v1/rpc/list_account_request_reviews')
      return json({
        requests: [{ id: requestId, email, status, delivery, processing_until: null }],
        count: 26,
        offset: body.p_offset,
        limit: body.p_limit,
        has_more: true,
        scope: body.p_scope,
      });
    if (url.pathname === '/rest/v1/rpc/claim_account_request_activation') {
      if (claimDenied)
        return json(
          { message: 'This account setup is already running. Refresh shortly.', code: 'P0001' },
          400,
        );
      if (status === 'pending') delivery = body.p_delivery;
      status = 'approving';
      return json(trustedContext());
    }
    if (url.pathname === '/rest/v1/rpc/account_request_review_context')
      return json(trustedContext());
    if (url.pathname === '/rest/v1/rpc/claim_account_request_setup') return json(trustedContext());
    if (url.pathname === '/auth/v1/admin/users') {
      existing = true;
      owned = true;
      return createUncertain
        ? json({ message: `Provider detail ${actionLink}` }, 400)
        : json(nativeUser());
    }
    if (url.pathname === '/auth/v1/admin/generate_link')
      return linkProviderUnavailable
        ? json({ message: `Provider temporary error ${actionLink}` }, 503)
        : json({
            ...nativeUser(),
            action_link: actionLink,
            email_otp: 'never-return-this',
            hashed_token: secret,
            verification_type: 'invite',
            redirect_to: setupUrl,
            ...generatedOverride,
          });
    if (url.pathname === '/auth/v1/invite')
      return emailFailure
        ? json({ message: 'Private SMTP provider detail' }, 400)
        : json(nativeUser());
    if (
      url.pathname === '/rest/v1/rpc/complete_account_request_activation' ||
      url.pathname === '/rest/v1/rpc/complete_account_request_setup'
    ) {
      if (completeDenied)
        return json({ message: `Provider detail ${actionLink}`, code: 'P0001' }, 400);
      status = 'approved';
      return json(null);
    }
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
    await t.step('staff can add a person without bypassing approval or creating credentials', async () => {
      reset();
      const response = await post(manage, {
        action: 'create_access_request',
        request: {
          display_name: 'Fixture person', email: 'fixture@example.test',
          consent: true, message: 'Connection to JIC: Teacher, Student',
          requested_role: 'teacher', permissions: ['users'], is_owner: true,
        },
      });
      assert(response.status === 200, await response.clone().text());
      const call = calls.find((item) => item.url.pathname.endsWith('/submit_account_request'))!;
      const payload = call.body.p_body as Record<string, unknown>;
      assert(payload.requested_role === 'member' && payload.message === 'Connection to JIC: Teacher, Student');
      assert(!('permissions' in payload) && !('is_owner' in payload));
      assert(!calls.some((item) => item.url.pathname.includes('/auth/v1/admin/')));
      reset();
      const refused = await post(manage, {
        action: 'create_access_request',
        request: { display_name: 'Fixture person', email: 'fixture@example.test', consent: false },
      });
      assert(refused.status === 400);
      assert(!calls.some((item) => item.url.pathname.endsWith('/submit_account_request')));
    });
    const approve = (extra: Record<string, unknown> = {}) =>
      post(manage, {
        action: 'approve_access_request',
        request_id: requestId,
        permissions: [],
        staff_kinds: [],
        ...extra,
      });
    const hasCall = (suffix: string) => calls.some((call) => call.url.pathname.endsWith(suffix));
    await t.step(
      'private queues use the safe paginated RPC, with separate pending/setup scopes',
      async () => {
        for (const scope of ['pending', 'needs_setup']) {
          reset();
          const response = await post(manage, {
            action: 'list_access_requests',
            scope,
            offset: 25,
            limit: 25,
          });
          assert(response.status === 200, await response.clone().text());
          const result = await response.json();
          assert(
            result.count === 26 && result.has_more && result.limit === 25 && result.scope === scope,
          );
          assert(
            !JSON.stringify(result).includes(nonce) &&
              !JSON.stringify(result).includes('processing_token'),
          );
          const rpc = calls.find((call) =>
            call.url.pathname.endsWith('/list_account_request_reviews'),
          )!;
          assert(
            rpc.body.p_actor === actor && rpc.body.p_scope === scope && rpc.body.p_offset === 25,
          );
        }
      },
    );
    await t.step('claim must succeed before any account or invitation action', async () => {
      reset();
      claimDenied = true;
      const response = await approve({ delivery: 'manual_link' });
      assert(response.status === 400, await response.clone().text());
      assert(
        !calls.some(
          (call) =>
            call.url.pathname.startsWith('/auth/v1/admin/') ||
            call.url.pathname.endsWith('/invite'),
        ),
      );
    });
    await t.step(
      'manual delivery creates a bound unconfirmed user, generates without email, then finalises',
      async () => {
        reset();
        const response = await approve({
          delivery: 'manual_link',
          app_metadata: { is_owner: true },
        });
        assert(response.status === 200, await response.clone().text());
        const result = await response.json();
        assert(
          result.created && result.delivery === 'manual_link' && result.setup_link === handoffLink,
        );
        assert(result.recipient.email === email && !JSON.stringify(result).includes(nonce));
        assert(!JSON.stringify(result).includes(actionLink));
        const handoff = new URL(result.setup_link);
        assert(handoff.origin === 'https://jicmasjid.org' && handoff.pathname === '/admin/setup');
        assert(handoff.search === '');
        assert(new URLSearchParams(handoff.hash.slice(1)).get('invite_token') === secret);
        assert(!hasCall('/auth/v1/verify'));
        assert(!('email_otp' in result) && !('user' in result) && !('properties' in result));
        assert(!hasCall('/invite'));
        const createIndex = calls.findIndex((call) => call.url.pathname.endsWith('/admin/users'));
        const generateIndex = calls.findIndex((call) =>
          call.url.pathname.endsWith('/generate_link'),
        );
        const completeIndex = calls.findIndex((call) =>
          call.url.pathname.endsWith('/complete_account_request_activation'),
        );
        assert(createIndex < generateIndex && generateIndex < completeIndex);
        const creation = calls[createIndex].body;
        assert(creation.email_confirm === false && !('password' in creation));
        assert(
          JSON.stringify(creation.app_metadata) ===
            JSON.stringify({
              jic_account_request_id: requestId,
              jic_account_creation_nonce: nonce,
            }),
        );
        assert(calls[completeIndex].body.p_link_issued === true);
        assert(
          calls[completeIndex].body.p_token ===
            calls.find((call) => call.url.pathname.endsWith('/claim_account_request_activation'))!
              .body.p_token,
        );
      },
    );
    await t.step(
      'missing delivery preserves email invitation, and SMTP failure offers Needs setup honestly',
      async () => {
        for (const fail of [false, true]) {
          reset();
          emailFailure = fail;
          const response = await approve();
          assert(response.status === 200, await response.clone().text());
          const result = await response.json();
          assert(result.created && result.delivery === 'email' && result.invitation_sent === !fail);
          assert(result.needs_setup === fail && !('setup_link' in result));
          assert(hasCall('/invite') && !hasCall('/generate_link'));
        }
      },
    );
    await t.step(
      'an interrupted request resumes with a checked first-party site-root fallback',
      async () => {
        for (const fallback of ['https://jicmasjid.org', 'https://www.jicmasjid.org/']) {
          reset();
          status = 'approving';
          delivery = 'manual_link';
          existing = true;
          owned = true;
          const native = new URL(actionLink);
          native.searchParams.set('redirect_to', fallback);
          generatedOverride = { redirect_to: fallback, action_link: native.href };
          const response = await approve({ delivery: 'manual_link' });
          assert(response.status === 200, await response.clone().text());
          const result = await response.json();
          assert(result.setup_link === handoffLink && status === 'approved');
          assert(result.account_id === target && result.needs_setup === false);
          assert(!hasCall('/admin/users') && !hasCall('/auth/v1/verify') && !hasCall('/invite'));
          assert(
            calls.find((call) => call.url.pathname.endsWith('/complete_account_request_activation'))
              ?.body.p_link_issued === true,
          );
        }
      },
    );
    await t.step(
      'a manual provider outage leaves one approved account recoverable without returning a credential',
      async () => {
        reset();
        linkProviderUnavailable = true;
        const response = await approve({ delivery: 'manual_link' });
        assert(response.status === 200, await response.clone().text());
        const result = await response.json();
        assert(
          status === 'approved' && result.account_id === target && result.needs_setup === true,
        );
        assert(!('setup_link' in result) && !JSON.stringify(result).includes(secret));
        assert(
          calls.find((call) => call.url.pathname.endsWith('/complete_account_request_activation'))
            ?.body.p_link_issued === false,
        );
        linkProviderUnavailable = false;
        calls.length = 0;
        const resume = await post(manage, {
          action: 'regenerate_request_setup_link',
          request_id: requestId,
        });
        assert(resume.status === 200, await resume.clone().text());
        assert((await resume.json()).setup_link === handoffLink);
        assert(!hasCall('/admin/users') && !hasCall('/invite') && !hasCall('/auth/v1/verify'));
      },
    );
    await t.step('unrelated existing accounts never receive manual login links', async () => {
      reset();
      existing = true;
      const response = await approve({ delivery: 'manual_link' });
      assert(response.status === 200, await response.clone().text());
      const result = await response.json();
      assert(result.created === false && !('setup_link' in result));
      assert(!hasCall('/admin/users') && !hasCall('/generate_link') && !hasCall('/invite'));
      assert(
        calls.find((call) => call.url.pathname.endsWith('/complete_account_request_activation'))!
          .body.p_link_issued === false,
      );
    });
    await t.step(
      'lost creation response resumes its trusted identity, not replacement grants or delivery',
      async () => {
        reset();
        createUncertain = true;
        const first = await approve({ delivery: 'manual_link' });
        assert(first.status === 400);
        assert(!(await first.text()).includes(secret));
        assert(existing && owned && status === 'approving');
        createUncertain = false;
        calls.length = 0;
        const retry = await approve({
          permissions: ['users'],
          staff_kinds: ['trustee'],
          delivery: 'email',
        });
        assert(retry.status === 200, await retry.clone().text());
        const result = await retry.json();
        assert(
          result.created && result.delivery === 'manual_link' && result.setup_link === handoffLink,
        );
        assert(!hasCall('/admin/users') && hasCall('/generate_link'));
        const claim = calls.find((call) =>
          call.url.pathname.endsWith('/claim_account_request_activation'),
        )!;
        assert(
          JSON.stringify(claim.body.p_permissions) === '[]' &&
            JSON.stringify(claim.body.p_kinds) === '[]',
        );
      },
    );
    await t.step(
      'an already activated request-owned resume completes without creating another link',
      async () => {
        reset();
        status = 'approving';
        delivery = 'manual_link';
        existing = true;
        owned = true;
        activated = true;
        const response = await approve();
        assert(response.status === 200, await response.clone().text());
        const result = await response.json();
        assert(
          result.created === false &&
            result.already_activated === true &&
            !('setup_link' in result),
        );
        assert(!hasCall('/generate_link') && !hasCall('/admin/users'));
      },
    );
    await t.step(
      'approved email-created accounts can regenerate a manual setup link after a lost handoff',
      async () => {
        reset();
        status = 'approved';
        delivery = 'email';
        existing = true;
        owned = true;
        const response = await post(manage, {
          action: 'regenerate_request_setup_link',
          request_id: requestId,
        });
        assert(response.status === 200, await response.clone().text());
        const result = await response.json();
        assert(
          result.created && result.delivery === 'manual_link' && result.setup_link === handoffLink,
        );
        assert(
          hasCall('/generate_link') &&
            hasCall('/complete_account_request_setup') &&
            !hasCall('/admin/users') &&
            !hasCall('/invite'),
        );
      },
    );
    await t.step(
      'wrong returned identity, ownership, redirect, link type or origin never releases a credential',
      async () => {
        for (const patch of [
          { id: actor },
          { app_metadata: {} },
          { email: 'different@example.test' },
          { email_confirmed_at: '2026-11-30T10:00:00Z' },
          { redirect_to: 'https://jicmasjid.org/' }, // distinct redirect from the one inside the link
          { hashed_token: 'different-fixture-credential' },
          ...[
            'https://jicmasjid.org.attacker.invalid/',
            'https://jicmasjid.org/?next=wrong',
            'https://jicmasjid.org/portal',
            'http://jicmasjid.org/',
            'https://login@jicmasjid.org/',
          ].map((redirect_to) => {
            const native = new URL(actionLink);
            native.searchParams.set('redirect_to', redirect_to);
            return { redirect_to, action_link: native.href };
          }),
          { action_link: actionLink.replace('account-fixture.invalid', 'attacker.invalid') },
          { action_link: actionLink.replace('type=invite', 'type=recovery') },
        ]) {
          reset();
          generatedOverride = patch;
          const response = await approve({ delivery: 'manual_link' });
          assert(response.status === 400);
          assert(!(await response.text()).includes(secret));
          assert(!hasCall('/complete_account_request_activation'));
        }
      },
    );
    await t.step(
      'revoked authority or changed lease at finalisation discards the generated link',
      async () => {
        reset();
        completeDenied = true;
        const response = await approve({ delivery: 'manual_link' });
        assert(response.status === 400);
        const result = await response.json();
        assert(!JSON.stringify(result).includes(secret) && !('setup_link' in result));
        assert(hasCall('/generate_link'));
        assert(response.headers.get('cache-control') === 'no-store');
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(originals))
      value === undefined ? Deno.env.delete(key) : Deno.env.set(key, value);
  }
});
