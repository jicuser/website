export function prayerSpaceFundingProgress(funding) {
  if (
    !funding ||
    !Number.isSafeInteger(funding.targetPence) ||
    funding.targetPence <= 0 ||
    !Number.isSafeInteger(funding.raisedPence) ||
    funding.raisedPence < 0
  )
    return null;
  const remainingPence = Math.max(0, funding.targetPence - funding.raisedPence);
  return {
    targetPence: funding.targetPence,
    raisedPence: funding.raisedPence,
    remainingPence,
    percent: Math.min(100, Math.max(0, (funding.raisedPence / funding.targetPence) * 100)),
    status: remainingPence === 0 ? 'funded' : funding.raisedPence > 0 ? 'partial' : 'available',
  };
}

export const PRAYER_FUNDING_LABELS = Object.freeze({
  unallocated: 'Prayer space',
  available: 'Available',
  partial: 'Part funded',
  funded: 'Fully funded',
});

export function prayerSpaceFundingStatuses(slots, byId) {
  return Object.fromEntries(
    slots.map(({ id }) => [id, prayerSpaceFundingProgress(byId?.[id])?.status || 'unallocated']),
  );
}
