// Browser-only examples. These helpers never read or write the real campaign,
// payments, CMS, storage or network. Keep their figures labelled as a preview.
export const DEMO_TARGET_PENCE = 100000;
const MAX_CONTRIBUTIONS = 100;
const validId = (value) =>
  typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(value);

export function parseDonationPence(input) {
  if (typeof input !== 'string' && typeof input !== 'number') return null;
  const value = String(input).trim();
  if (!/^\d{1,4}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const pence = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(pence) && pence >= 100 && pence <= DEMO_TARGET_PENCE ? pence : null;
}

function seedBalances(slots) {
  const ids = [
    ...new Set((Array.isArray(slots) ? slots : []).map((slot) => slot?.id).filter(validId)),
  ];
  return Object.fromEntries(
    ids.map((id, index) => [id, index < 24 ? DEMO_TARGET_PENCE : index === 24 ? 35000 : 0]),
  );
}

export function sanitizeDemoContributions(raw, slots) {
  let contributions = raw;
  if (typeof contributions === 'string') {
    if (contributions.length > 50000) return [];
    try {
      contributions = JSON.parse(contributions);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(contributions)) return [];
  const balances = seedBalances(slots);
  const seen = new Set();
  const clean = [];
  for (const item of contributions.slice(0, MAX_CONTRIBUTIONS)) {
    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item) ||
      !validId(item.id) ||
      seen.has(item.id) ||
      !validId(item.spaceId) ||
      !Object.hasOwn(balances, item.spaceId) ||
      !Number.isSafeInteger(item.pence) ||
      item.pence < 1 ||
      item.pence > DEMO_TARGET_PENCE
    )
      continue;
    // Reject an overfunding entry; do not silently change its requested amount.
    // Positive pennies remain valid so "complete space" can finish a balance
    // below the £1 minimum used for the custom amount input.
    if (balances[item.spaceId] + item.pence > DEMO_TARGET_PENCE) continue;
    seen.add(item.id);
    balances[item.spaceId] += item.pence;
    clean.push({ id: item.id, spaceId: item.spaceId, pence: item.pence });
  }
  return clean;
}

export function createDemoBalances(slots, contributions = []) {
  const balances = seedBalances(slots);
  for (const item of sanitizeDemoContributions(contributions, slots))
    balances[item.spaceId] += item.pence;
  return balances;
}

export function getDemoStatus(pence) {
  if (!Number.isSafeInteger(pence) || pence <= 0) return 'available';
  return pence >= DEMO_TARGET_PENCE ? 'funded' : 'partial';
}

const wholeMoney = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const decimalMoney = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatPrayerMoney(pence = 0) {
  if (!Number.isSafeInteger(pence) || pence < 0) return '—';
  return (pence % 100 === 0 ? wholeMoney : decimalMoney).format(pence / 100);
}
