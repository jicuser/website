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

// Auth can fall back to its configured site root. Neither native redirect is
// followed: the administrator gets only a link to the fixed JIC setup page.
export function isSetupProviderRedirect(value, setupUrl) {
  try {
    const redirect = new URL(value);
    const setup = new URL(setupUrl);
    const production = ['https://jicmasjid.org', 'https://www.jicmasjid.org'];
    const sameSite =
      redirect.origin === setup.origin ||
      (production.includes(setup.origin) && production.includes(redirect.origin));
    return (
      sameSite &&
      setup.pathname === '/admin/setup' &&
      redirect.protocol === 'https:' &&
      !redirect.username &&
      !redirect.password &&
      !redirect.search &&
      !redirect.hash &&
      (redirect.pathname === '/' || redirect.pathname === setup.pathname)
    );
  } catch {
    return false;
  }
}
