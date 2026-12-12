/** Supabase email delivery must be tested before advertising email actions. */
export function accountEmailEnabled(settings = import.meta.env ?? {}) {
  return settings.VITE_ENABLE_ACCOUNT_EMAIL === 'true';
}

export const ACCOUNT_EMAIL_ENABLED = accountEmailEnabled();
