import { portalDestination } from './portalDestination.js';

export function accountSetupCodeHref(destination) {
  const params = new URLSearchParams({ mode: 'code' });
  const next = portalDestination(destination);
  if (next) params.set('next', next);
  return `/admin/setup?${params}`;
}

/** Read native invite hashes only from the first-party setup fragment. */
export function readSetupInvitation(hash) {
  const params = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  if (!params.has('invite_token')) return { present: false, token: '' };
  const token = params.get('invite_token') || '';
  const valid = [...params.keys()].length === 1 && /^[A-Za-z0-9_-]{16,2048}$/.test(token);
  return { present: true, token: valid ? token : '' };
}

export function passwordError(password, confirmation) {
  if (typeof password !== 'string' || password.length < 12)
    return 'Use at least 12 characters for your password.';
  if (password !== confirmation) return 'The two passwords do not match.';
  return '';
}
