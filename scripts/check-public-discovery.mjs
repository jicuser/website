import { pathToFileURL } from 'node:url';
import { SITE_ORIGIN } from '../src/lib/pageMetadata.js';
import { validateBuildSettings } from './build-settings.mjs';

const pages = ['/about', '/madrassah', '/services/nikah', '/services/hall-booking'];
const forms = ['contact-us', 'madrassah-enquiry', 'nikah-enquiry', 'hall-booking'];

/** Release smoke check only: read public pages and metadata, never submit a form. */
export async function checkPublicDiscovery({ env, fetcher = fetch, origin = SITE_ORIGIN }) {
  validateBuildSettings(env);
  const api = new URL(env.VITE_SUPABASE_URL).origin;
  const request = async (name, url, options, check) => {
    let response;
    try {
      response = await fetcher(url, { ...options, signal: AbortSignal.timeout(12_000) });
    } catch {
      return { name, ok: false, issue: 'Network request failed or timed out.' };
    }
    if (!response.ok) return { name, ok: false, issue: `HTTP ${response.status}` };
    try {
      const issue = await check(response);
      return { name, ok: !issue, ...(issue ? { issue } : {}) };
    } catch {
      return { name, ok: false, issue: 'Unexpected response format.' };
    }
  };
  return Promise.all([
    request('Sitemap', `${origin}/sitemap.xml`, {}, async (r) => {
      const xml = await r.text();
      const missing = pages.filter((path) => !xml.includes(`<loc>${SITE_ORIGIN}${path}</loc>`));
      return missing.length ? `Missing canonical pages: ${missing.join(', ')}` : null;
    }),
    ...pages.map((path) =>
      request(`Page ${path}`, `${origin}${path}`, {}, async (r) => {
        const head = (await r.text()).split(/<\/head\s*>/i)[0];
        if (!/<title>[^<]+<\/title>/i.test(head)) return 'Missing title.';
        const canonical = head.match(/<link\b[^>]*\brel=["']canonical["'][^>]*>/i)?.[0];
        if (!canonical?.includes(`href="${SITE_ORIGIN}${path}"`))
          return 'Missing or incorrect canonical URL.';
        if (/<meta\b(?=[^>]*name=["'](?:robots|googlebot)["'])(?=[^>]*\bnoindex\b)[^>]*>/i.test(head))
          return 'Page asks search engines not to index it.';
        if (/\bnoindex\b/i.test(r.headers.get('x-robots-tag') || ''))
          return 'HTTP response asks search engines not to index it.';
        return null;
      }),
    ),
    ...forms.map((slug) =>
      request(
        `Form ${slug}`,
        `${api}/rest/v1/rpc/get_public_form`,
        {
          method: 'POST',
          headers: { apikey: env.VITE_SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ p_slug: slug }),
        },
        async (r) => {
          const form = await r.json();
          return form?.slug === slug && Number.isInteger(form.version) && form.version > 0
            ? null
            : 'No published form returned to a signed-out visitor.';
        },
      ),
    ),
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const checks = await checkPublicDiscovery({ env: process.env });
    for (const { name, ok, issue } of checks)
      console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${issue ? `: ${issue}` : ''}`);
    if (checks.some(({ ok }) => !ok)) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
