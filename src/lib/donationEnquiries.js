export const DONATION_ENQUIRIES = [
  {
    slug: 'donation-enquiry',
    title: 'JIC donation enquiry',
    page: '/donate',
    pageName: 'Donations to JIC',
    topic: 'giving',
    description: 'Ask about giving to JIC or tell the team about a bank transfer you have made.',
  },
  {
    slug: 'prayer-space-support',
    title: 'Prayer-space support',
    page: '/fund-a-prayer-space',
    pageName: 'Fund a prayer space',
    topic: 'worship',
    description: 'Ask about supporting the prayer hall or a particular prayer space.',
  },
  {
    slug: 'wudu-area-support',
    title: 'Wudu area support',
    page: '/projects/wudu-area',
    pageName: 'Wudu area',
    topic: 'wudu',
    description: 'Ask about the wudu area or offer funds, materials or practical help.',
  },
  {
    slug: 'community-hall-support',
    title: 'Community hall support',
    page: '/projects/community-hall',
    pageName: 'Community hall project',
    topic: 'hall',
    description: 'Ask about the community hall project or offer support for the work.',
  },
  {
    slug: 'madrassah-floor-support',
    title: 'Madrassah floor support',
    page: '/projects/madrassah-floor',
    pageName: 'Madrassah floor',
    topic: 'education',
    description: 'Ask about the Madrassah floor or offer support for its learning spaces.',
  },
].map((entry) => ({
  ...entry,
  group: 'donations',
  receiptNote:
    'Your message has been sent to the team. No payment has been taken. The treasurer will check any reported transfer before recording it as received.',
}));

const PROJECT_FORMS = {
  'main-prayer-hall': 'prayer-space-support',
  'wudu-area': 'wudu-area-support',
  'community-hall': 'community-hall-support',
  'madrassah-floor': 'madrassah-floor-support',
};

export const projectSupportForm = (area) => PROJECT_FORMS[area] || 'donation-enquiry';

export function campaignDonationEnquiry(slug) {
  if (!/^campaign-[a-f0-9]{32}-support$/.test(slug || '')) return null;
  return {
    slug,
    title: 'Campaign donation enquiry',
    page: '/fundraise',
    pageName: 'Community fundraising',
    group: 'donations',
    topic: 'giving',
    receiptNote: DONATION_ENQUIRIES[0].receiptNote,
  };
}

const positiveAmount = (value) => {
  const text = String(value || '').trim();
  return /^\d{1,7}(?:\.\d{1,2})?$/.test(text) && Number(text) > 0 && Number(text) <= 1000000
    ? text
    : '';
};
const single = (params, name) => (params.getAll(name).length === 1 ? params.get(name) : '');

/** Editable details only. Query strings never verify a transfer or allocate a space. */
export function donationFormPrefill(slug, search) {
  if (!DONATION_ENQUIRIES.some((form) => form.slug === slug) && !campaignDonationEnquiry(slug))
    return {};
  const params = new URLSearchParams(search);
  const amount = positiveAmount(single(params, 'amount'));
  const frequency = { once: 'One off', monthly: 'Monthly' }[single(params, 'frequency')];
  const space = single(params, 'space');
  return {
    ...(amount ? { amount } : {}),
    ...(frequency && slug === 'donation-enquiry' ? { frequency } : {}),
    ...(slug === 'prayer-space-support' && /^[A-Z0-9][A-Z0-9-]{0,29}$/i.test(space)
      ? { space_id: space }
      : {}),
  };
}

export function donationEnquiryPath(slug, { amount, frequency, space } = {}) {
  if (!DONATION_ENQUIRIES.some((form) => form.slug === slug)) return '/forms/donation-enquiry';
  const params = new URLSearchParams();
  if (positiveAmount(amount)) params.set('amount', positiveAmount(amount));
  if (['once', 'monthly'].includes(frequency) && slug === 'donation-enquiry')
    params.set('frequency', frequency);
  if (slug === 'prayer-space-support' && /^[A-Z0-9][A-Z0-9-]{0,29}$/i.test(space || ''))
    params.set('space', space);
  return `/forms/${slug}${params.size ? `?${params}` : ''}`;
}
