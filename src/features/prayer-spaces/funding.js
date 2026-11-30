const validPence = (value, zero = false) =>
  Number.isSafeInteger(value) && value >= (zero ? 0 : 1) && value <= 100000000;
export const validPrayerSpaceId = (value) =>
  typeof value === 'string' && /^[A-Z]-\d{3}$/.test(value) && !value.endsWith('-000');
export const validPrayerCampaignSlug = (value) =>
  typeof value === 'string' && value.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

function publicName(value) {
  const approved = value?.anonymous === false;
  const name = typeof value?.display_name === 'string' ? value.display_name.trim() : '';
  return approved && name.length >= 2 && name.length <= 100
    ? { displayName: name, anonymous: false }
    : { displayName: 'Anonymous', anonymous: true };
}

export function normalisePrayerSpaceFunding(raw) {
  if (!raw || typeof raw !== 'object' || !validPrayerSpaceId(raw.space_id)) return null;
  if (!validPence(raw.target_pence) || !validPence(raw.raised_pence, true)) return null;
  if (raw.raised_pence > raw.target_pence) return null;
  const sponsors = Array.isArray(raw.sponsors)
    ? raw.sponsors.flatMap((person) =>
        validPence(person?.amount_pence) && person.amount_pence <= raw.raised_pence
          ? [{ ...publicName(person), amountPence: person.amount_pence }]
          : [],
      )
    : [];
  return {
    spaceId: raw.space_id,
    targetPence: raw.target_pence,
    raisedPence: raw.raised_pence,
    remainingPence: raw.target_pence - raw.raised_pence,
    percent: Math.min(100, (raw.raised_pence / raw.target_pence) * 100),
    status:
      raw.raised_pence >= raw.target_pence
        ? 'funded'
        : raw.raised_pence > 0
          ? 'partial'
          : 'available',
    sponsors,
    assignment: raw.assignment ? publicName(raw.assignment) : null,
    updatedAt: typeof raw.updated_at === 'string' ? raw.updated_at : null,
  };
}

export function readPrayerSpaceFundingResponse(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.spaces))
    throw new Error('Space funding is unavailable.');
  const spaces = raw.spaces.map(normalisePrayerSpaceFunding);
  if (
    spaces.some((space) => !space) ||
    new Set(spaces.map((space) => space.spaceId)).size !== spaces.length
  )
    throw new Error('Space funding is unavailable.');
  return {
    campaignId: typeof raw.campaign_id === 'string' ? raw.campaign_id : null,
    catalogReady: raw.catalog_ready === true,
    spaces,
    byId: Object.fromEntries(spaces.map((space) => [space.spaceId, space])),
  };
}
