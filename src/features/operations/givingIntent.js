// This URL intent only pre-fills the existing standing-order planner.
// It cannot create membership, authorise access, or collect a payment.
const MONTHLY_SUPPORT_AMOUNTS = new Set(['5', '10', '20']);
const DEFAULT_INTENT = Object.freeze({ amount: '20', frequency: 'once', supporter: false });

export function givingIntent(search = '') {
  const params = new URLSearchParams(typeof search === 'string' ? search : '');
  const proposed = params.getAll('supporter');
  if (proposed.length !== 1 || !MONTHLY_SUPPORT_AMOUNTS.has(proposed[0]))
    return { ...DEFAULT_INTENT };
  return { amount: proposed[0], frequency: 'monthly', supporter: true };
}
