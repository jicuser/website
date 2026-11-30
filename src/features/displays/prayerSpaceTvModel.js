import { prayerSpaceFundingProgress } from '../prayer-spaces/fundingPresentation.js';

/** Display only published funding records that still belong to the current hall. */
export function prayerSpaceTvSelection(slots, byId, ready, now) {
  const known = ready ? slots.filter((slot) => prayerSpaceFundingProgress(byId?.[slot.id])) : [];
  const candidates = known.length ? known : slots;
  const stamp = now instanceof Date ? now.getTime() : Number(now);
  const tick = Number.isFinite(stamp) ? Math.max(0, Math.floor(stamp / 12000)) : 0;
  const slot = candidates.length ? candidates[tick % candidates.length] : null;
  const funding = ready && slot ? byId?.[slot.id] || null : null;
  const progress = prayerSpaceFundingProgress(funding);
  const publicName = (person) =>
    person?.anonymous === false &&
    typeof person.displayName === 'string' &&
    person.displayName.trim()
      ? person.displayName.trim()
      : 'Anonymous';
  return {
    slot,
    progress,
    assignment: funding?.assignment ? publicName(funding.assignment) : '',
    sponsors: [...new Set((funding?.sponsors || []).map(publicName))],
    fundedCount: known.filter(
      (space) => prayerSpaceFundingProgress(byId[space.id]).status === 'funded',
    ).length,
    configuredCount: known.length,
  };
}
