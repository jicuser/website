const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN = /^[0-9a-f]{32}$/;

export function classCheckinHref(session, token) {
  return UUID.test(session || '') && TOKEN.test(token || '')
    ? '/portal?tab=class-checkin#' + new URLSearchParams({ session, code: token })
    : '';
}

export function readClassCheckin(value, origin = 'https://jicmasjid.org') {
  try {
    const url = new URL(value, origin);
    const fragment = new URLSearchParams(url.hash.slice(1));
    if (url.origin !== new URL(origin).origin || url.pathname !== '/portal' ||
        url.searchParams.get('tab') !== 'class-checkin' || url.searchParams.getAll('tab').length !== 1 ||
        fragment.getAll('session').length !== 1 || fragment.getAll('code').length !== 1) return null;
    const session = fragment.get('session'), token = fragment.get('code');
    return UUID.test(session || '') && TOKEN.test(token || '') ? { session, token } : null;
  } catch { return null; }
}
