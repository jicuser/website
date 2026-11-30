export function emailLinkWait(lastRequest, email, now = Date.now()) {
  if (
    !lastRequest ||
    !Number.isFinite(lastRequest.sentAt) ||
    lastRequest.email !==
      String(email || '')
        .trim()
        .toLowerCase()
  )
    return 0;
  return Math.max(0, Math.min(60, Math.ceil((lastRequest.sentAt + 60000 - now) / 1000)));
}

export function isEmailRateLimit(error) {
  return (
    error?.status === 429 ||
    ['over_email_send_rate_limit', 'over_request_rate_limit'].includes(error?.code)
  );
}

export function signInReturnLabel(destination) {
  if (
    typeof destination !== 'string' ||
    !destination.startsWith('/') ||
    destination.startsWith('//')
  )
    return 'your JIC account';
  const path = destination.split('?')[0];
  return (
    {
      '/account/certificates': 'your certificates',
      '/account/invoices': 'your invoices',
      '/fundraise/new': 'your fundraiser',
      '/fajr-club': 'Fajr Club',
      '/portal': 'your JIC account',
    }[path] || 'the page you opened'
  );
}
