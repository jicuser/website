export function formatPrayerMoney(pence) {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: pence % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(pence / 100);
}

export function parsePrayerContributionPence(input) {
  const value = typeof input === 'string' ? input.trim() : '';
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const pence = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(pence) && pence >= 1 && pence <= 100000000 ? pence : null;
}

// A selection is a way to explore the hall, never evidence of a payment or
// an allocation. Only a public, open campaign supplies a campaign reference.
export function prayerGivingDestination(config, campaign, visibility) {
  const linked = Boolean(
    config.campaignSlug &&
    campaign?.slug === config.campaignSlug &&
    visibility.fundraise &&
    visibility.campaign &&
    ['published', 'closed'].includes(campaign.status),
  );
  if (linked) {
    const reference = typeof campaign.reference === 'string' ? campaign.reference.trim() : '';
    const canGive =
      campaign.status === 'published' && reference.length > 0 && reference.length <= 80;
    return {
      campaign,
      canGive,
      reference: canGive ? reference : '',
      href: `/fundraise/${campaign.slug}`,
      label: canGive ? 'Support this appeal' : 'View campaign',
      unitTargetPence: canGive ? config.unitTargetPence : null,
    };
  }
  return {
    campaign: null,
    canGive: Boolean(visibility.donate),
    reference: visibility.donate ? 'JIC-DONATION' : '',
    href: '/donate',
    label: 'Donate to JIC',
    unitTargetPence: null,
  };
}
