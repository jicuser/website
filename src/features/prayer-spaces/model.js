export const PRAYER_SPACE_CONFIG_KEY = 'prayer_space_appeal';

export const PRAYER_SPACE_ASSETS = Object.freeze({
  current: '/images/prayer-spaces/hall-current.webp',
  proposed: '/images/prayer-spaces/hall-proposed.webp',
  wudu: '/images/prayer-spaces/wudu-reference.webp',
});

const MAX_UNIT_PENCE = 100000000;
const MAX_SPACE_COUNT = 10000;
const validSlug = (value) =>
  typeof value === 'string' && value.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const optionalInteger = (value, maximum) =>
  Number.isSafeInteger(value) && value > 0 && value <= maximum ? value : null;

// This is presentation configuration only. Donation balances and allocations
// never belong in page_content; confirmed campaign totals come from the RPC.
export function readPrayerSpaceConfig(raw) {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      value = null;
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) value = {};
  return {
    version: 1,
    homeEnabled: value.homeEnabled !== false,
    campaignSlug: validSlug(value.campaignSlug) ? value.campaignSlug : '',
    unitTargetPence: optionalInteger(value.unitTargetPence, MAX_UNIT_PENCE),
    confirmedSpaceCount: optionalInteger(value.confirmedSpaceCount, MAX_SPACE_COUNT),
  };
}

export function prayerSpaceConfigDraft(config) {
  const value = readPrayerSpaceConfig(config);
  return {
    homeEnabled: value.homeEnabled,
    campaignSlug: value.campaignSlug,
    unitAmount: value.unitTargetPence === null ? '' : (value.unitTargetPence / 100).toFixed(2),
    spaceCount: value.confirmedSpaceCount === null ? '' : String(value.confirmedSpaceCount),
  };
}

// Reject invalid editor input rather than silently clearing approved values.
export function validatePrayerSpaceDraft(draft) {
  const slug = typeof draft?.campaignSlug === 'string' ? draft.campaignSlug.trim() : '';
  if (slug && !validSlug(slug)) throw new Error('Choose a valid published campaign.');
  const unit = String(draft?.unitAmount ?? '').trim();
  let unitTargetPence = null;
  if (unit) {
    if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(unit))
      throw new Error('Enter the approved amount in pounds with up to two decimal places.');
    const [whole, fraction = ''] = unit.split('.');
    unitTargetPence = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    if (optionalInteger(unitTargetPence, MAX_UNIT_PENCE) === null)
      throw new Error('Enter an approved amount between £0.01 and £1,000,000, or leave it blank.');
  }
  const count = String(draft?.spaceCount ?? '').trim();
  if (
    count &&
    (!/^\d{1,5}$/.test(count) || optionalInteger(Number(count), MAX_SPACE_COUNT) === null)
  )
    throw new Error(
      'Enter a confirmed whole number of spaces from 1 to 10,000, or leave it blank.',
    );
  return {
    version: 1,
    homeEnabled: draft?.homeEnabled === true,
    campaignSlug: slug,
    unitTargetPence,
    confirmedSpaceCount: count ? Number(count) : null,
  };
}
