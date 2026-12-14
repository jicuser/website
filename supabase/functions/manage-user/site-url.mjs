// Only server configuration selects an email destination; never trust a request origin.
export function accountSetupUrl(siteUrl = 'https://jicmasjid.org') {
  const site = new URL(siteUrl);
  if (
    site.protocol !== 'https:' ||
    site.username ||
    site.password ||
    site.search ||
    site.hash ||
    site.pathname !== '/'
  )
    throw new Error('JIC_SITE_URL must be an HTTPS website origin.');
  return new URL('/admin/setup', site).href;
}

// The native provider may fall back to the configured site root. The manual
// handoff always goes to the fixed first-party setup route, not that redirect.
export function isSetupProviderRedirect(value, setupUrl) {
  try {
    const redirect = new URL(value);
    const setup = new URL(setupUrl);
    const jicOrigins = ['https://jicmasjid.org', 'https://www.jicmasjid.org'];
    const sameSite = redirect.origin === setup.origin ||
      (jicOrigins.includes(setup.origin) && jicOrigins.includes(redirect.origin));
    return sameSite && redirect.protocol === 'https:' &&
      !redirect.username && !redirect.password && !redirect.search && !redirect.hash &&
      (redirect.pathname === '/' || redirect.pathname === setup.pathname);
  } catch {
    return false;
  }
}
