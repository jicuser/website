import {
  accountFeatureEnabled,
  accountSectionEnabled,
  validAccountFeatures,
} from './accountSections.js';

/** Keep existing accounts usable while this additive backend release is pending.
 * Only an explicitly missing RPC qualifies; network/auth/data errors stay closed.
 */
export function accountUpdatePending(error, rpcName) {
  return (
    error?.code === 'PGRST202' &&
    `${error.message || ''} ${error.details || ''}`.includes(`public.${rpcName}`)
  );
}

export function readAccountExperience(value) {
  if (
    !value ||
    Array.isArray(value) ||
    !Number.isInteger(value.version) ||
    value.version < 0 ||
    !validAccountFeatures(value.features)
  )
    throw new Error('Account sections could not be loaded. Please try again.');
  return {
    ...value,
    links: Array.isArray(value.links) ? value.links : [],
    student_links: Array.isArray(value.student_links) ? value.student_links : [],
  };
}

/** Visibility only narrows the person's existing, server-authorised records. */
export function canViewAccountFeature(auth, key) {
  if (!auth?.user?.id || !auth.profile?.is_active) return false;
  const access = auth.accountAccess;
  if (access && (!access.ready || access.loading || access.error)) return false;
  return accountFeatureEnabled(access?.features, key);
}

export function canViewAccountSection(auth, section) {
  if (!auth?.user?.id || !auth.profile?.is_active) return false;
  const access = auth.accountAccess;
  if (access && (!access.ready || access.loading || access.error)) return false;
  return accountSectionEnabled(access?.features, section);
}
