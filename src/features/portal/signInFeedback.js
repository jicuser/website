import { magicLinkOptions } from './model.js';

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

/** Keep account creation explicit and send only the member's chosen display name. */
export function portalEmailOptions(mode, email, name, origin, destination = '') {
  if (!['email', 'create'].includes(mode)) throw new Error('Choose an email sign-in method.');
  const options = magicLinkOptions(email, origin, destination);
  if (mode === 'create') {
    const displayName = String(name || '').trim();
    if (displayName.length < 2 || displayName.length > 120)
      throw new Error('Enter your name using 2–120 characters.');
    options.options.shouldCreateUser = true;
    options.options.data = { display_name: displayName };
  }
  return options;
}

/** Never repeat provider messages that could disclose whether an account exists. */
export function emailLinkErrorMessage(error, mode = 'email') {
  if (isEmailRateLimit(error))
    return 'Email requests are limited right now. Wait before trying again, or use your existing password.';
  if (error?.code === 'signup_disabled' && mode === 'create')
    return 'New account registration is temporarily unavailable. Please contact the office for help.';
  if (['email_provider_disabled', 'otp_disabled'].includes(error?.code))
    return 'Email links are temporarily unavailable. Please contact the office for help.';
  if (error?.code === 'email_address_not_authorized')
    return 'The email service could not send this link. Please contact the office for help.';
  if (error?.code === 'email_address_invalid')
    return 'Enter a valid email address that you can receive mail at.';
  if (error?.code === 'captcha_failed')
    return 'This request could not be verified. Refresh the page and try again, or contact the office.';
  // The currently installed Auth SDK does not preserve API error codes. Its
  // status/name still allow a useful fallback without guessing from raw text.
  if (error?.name === 'AuthRetryableFetchError' && !error?.status)
    return 'We could not reach the account service. Check your connection and try again.';
  if (Number(error?.status) >= 500)
    return 'The account service is temporarily unavailable. Please try again later or contact the office.';
  return 'The email link request could not be completed. Check your address and try again, or contact the office.';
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
