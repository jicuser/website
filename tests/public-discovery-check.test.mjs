import test from 'node:test';
import assert from 'node:assert/strict';
import { SITE_ORIGIN } from '../src/lib/pageMetadata.js';
import { checkPublicDiscovery } from '../scripts/check-public-discovery.mjs';

const env = {
  VITE_SUPABASE_URL: 'https://ci-validation.supabase.co',
  VITE_SUPABASE_ANON_KEY: 'sb_publishable_test',
};
const paths = ['/about', '/madrassah', '/services/nikah', '/services/hall-booking'];
function stub(handler = () => null) {
  return async (url, options) => {
    const { pathname } = new URL(url);
    const special = handler(pathname, options);
    if (special) return special;
    if (pathname.endsWith('/get_public_form')) {
      assert.equal(options.headers.apikey, env.VITE_SUPABASE_ANON_KEY);
      assert.equal(options.headers.Authorization, undefined);
      return Response.json({ slug: JSON.parse(options.body).p_slug, version: 1 });
    }
    assert.ok(!options.method);
    if (pathname === '/sitemap.xml')
      return new Response(paths.map((p) => `<loc>${SITE_ORIGIN}${p}</loc>`).join(''));
    return new Response(
      `<head><title>JIC page</title><link href="${SITE_ORIGIN}${pathname}" rel="canonical"></head>`,
    );
  };
}

test('public release check only reads landing pages and anonymous form definitions', async () => {
  const checks = await checkPublicDiscovery({ env, fetcher: stub() });
  assert.equal(checks.length, 9);
  assert.ok(checks.every(({ ok }) => ok));
});

test('public release check distinguishes discovery, geoblocking and form availability failures', async () => {
  const checks = await checkPublicDiscovery({
    env,
    fetcher: stub((path, options) => {
      if (path === '/sitemap.xml') return new Response('Blocked', { status: 403 });
      if (path === '/madrassah')
        return new Response(
          `<head><title>Madrassah</title><link rel="canonical" href="${SITE_ORIGIN}/madrassah"></head>`,
          { headers: { 'x-robots-tag': 'noindex' } },
        );
      if (path.endsWith('/get_public_form') && JSON.parse(options.body).p_slug === 'contact-us')
        return Response.json(null);
    }),
  });
  const failures = checks.filter(({ ok }) => !ok);
  assert.deepEqual(failures.map(({ name }) => name), ['Sitemap', 'Page /madrassah', 'Form contact-us']);
  assert.match(failures[0].issue, /403/);
  assert.match(failures[1].issue, /not to index/);
  assert.match(failures[2].issue, /No published form/);
});

test('public release check rejects a privileged key before making requests', async () => {
  await assert.rejects(
    checkPublicDiscovery({
      env: { ...env, VITE_SUPABASE_ANON_KEY: 'sb_secret_must_not_leave_server' },
      fetcher: () => assert.fail('network should not be called'),
    }),
    /server-only key/,
  );
});
