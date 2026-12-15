/** Only known account destinations can be restored after authentication. */
export function portalDestination(value) {
  if (typeof value !== 'string' || value.length > 500) return '';
  try {
    const url = new URL(value, 'https://jic.invalid');
    if (
      url.origin !== 'https://jic.invalid' ||
      !['/account/certificates', '/account/invoices', '/fundraise/new', '/fajr-club'].includes(
        url.pathname,
      )
    )
      return '';
    const params = new URLSearchParams();
    const kind = url.searchParams.get('request');
    if (
      url.pathname === '/account/certificates' &&
      ['nikah', 'shahadah', 'course', 'ijazah'].includes(kind)
    )
      params.set('request', kind);
    if (url.pathname === '/fajr-club') {
      const session = url.searchParams.get('checkin');
      const code = url.searchParams.get('code');
      if (
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(session || '') &&
        /^[0-9a-f]{32}$/.test(code || '')
      ) {
        params.set('checkin', session);
        params.set('code', code);
      }
      return url.pathname + (params.size ? `?${params}` : '') + '#fajr-attendance';
    }
    return url.pathname + (params.size ? `?${params}` : '');
  } catch {
    return '';
  }
}

export const portalLoginHref = (destination) => {
  const next = portalDestination(destination);
  return next ? `/portal?${new URLSearchParams({ next })}` : '/portal';
};

/** Separate staff return route; being able to name a route never grants access. */
export function adminReturnDestination(value) {
  if (typeof value !== 'string' || value.length > 500 || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '';
  try {
    const url = new URL(value, 'https://jic.invalid');
    if (url.origin !== 'https://jic.invalid' || value.split(/[?#]/)[0] !== url.pathname) return '';
    if (!/^\/admin(?:\/?|\/home-tiles|\/share\/[A-Za-z0-9_-]{1,120})$/.test(url.pathname)) return '';
    const params = new URLSearchParams();
    for (const key of ['section', 'view', 'tab', 'group', 'form', 'page', 'kind', 'attendancePass']) {
      const values = url.searchParams.getAll(key);
      if (values.length === 1 && /^[A-Za-z0-9_.-]{1,120}$/.test(values[0])) params.set(key, values[0]);
    }
    return url.pathname.replace(/\/$/, '') + (params.size ? `?${params}` : '');
  } catch {
    return '';
  }
}
