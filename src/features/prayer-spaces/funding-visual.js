const validPence = (value, positive = false) =>
  Number.isSafeInteger(value) && value >= (positive ? 1 : 0);

const publicName = (person) => {
  if (!person || person.anonymous !== false) return 'Anonymous';
  return typeof person.displayName === 'string' && person.displayName.trim()
    ? person.displayName.trim().slice(0, 120)
    : 'Anonymous';
};

// Only the public sponsorship record supplies amounts. A missing record is
// different from a real record with no contributions yet.
export function fundingVisualState(funding) {
  const known = validPence(funding?.targetPence, true) && validPence(funding?.raisedPence);
  if (!known) {
    return {
      known: false,
      status: 'unconfigured',
      label: funding?.loading
        ? 'Checking funding…'
        : funding?.error
          ? 'Funding temporarily unavailable'
          : 'Progress not yet available',
      progress: null,
      percent: null,
      targetPence: null,
      raisedPence: null,
      remainingPence: null,
      sponsors: [],
      assignment: null,
    };
  }
  const progress = Math.min(1, funding.raisedPence / funding.targetPence);
  const status = progress >= 1 ? 'funded' : progress > 0 ? 'partial' : 'available';
  const percent =
    progress === 1
      ? '100'
      : progress > 0 && progress < 0.01
        ? '<1'
        : String(Math.floor(progress * 100));
  return {
    known: true,
    status,
    label:
      status === 'funded' ? 'Fully funded' : status === 'partial' ? 'Part funded' : 'Ready to fund',
    progress,
    percent,
    targetPence: funding.targetPence,
    raisedPence: funding.raisedPence,
    remainingPence: Math.max(0, funding.targetPence - funding.raisedPence),
    sponsors: [
      ...new Set((Array.isArray(funding.sponsors) ? funding.sponsors : []).map(publicName)),
    ],
    assignment: funding.assignment ? publicName(funding.assignment) : null,
  };
}

// A typed amount is a local preview, never a payment or a sponsorship record.
// Both the published target and confirmed balance are needed to project a fill.
export function fundingContributionPreview(funding, amountPence) {
  const state = fundingVisualState(funding);
  const amount = validPence(amountPence, true) && amountPence <= 100000000 ? amountPence : null;
  const canProject = Boolean(
    amount !== null && state.known && !funding?.loading && !funding?.error,
  );
  if (!canProject)
    return {
      amountPence: amount,
      canProject: false,
      appliedPence: null,
      excessPence: null,
      projectedPence: null,
      remainingPence: null,
      progress: null,
      percent: null,
    };
  const appliedPence = Math.min(amount, state.remainingPence);
  const remainingPence = state.remainingPence - appliedPence;
  const projectedPence = state.targetPence - remainingPence;
  const progress = projectedPence / state.targetPence;
  return {
    amountPence: amount,
    canProject: true,
    appliedPence,
    excessPence: amount - appliedPence,
    projectedPence,
    remainingPence,
    progress,
    percent:
      progress === 1
        ? '100'
        : progress < 0.01
          ? '<1'
          : String(Math.floor((projectedPence * 100) / state.targetPence)),
  };
}

export function glassFillLevels({ height, progress, base = 0.045, headroom = 0.06 }) {
  const ceiling = Number.isFinite(height) && height > base + headroom ? height - headroom : 2.64;
  const known = typeof progress === 'number' && Number.isFinite(progress);
  const fraction = known ? Math.max(0, Math.min(1, progress)) : null;
  return {
    base,
    ceiling,
    fraction,
    surface: fraction === null ? base : base + (ceiling - base) * fraction,
  };
}
