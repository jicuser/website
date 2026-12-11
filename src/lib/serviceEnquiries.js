import { DONATION_ENQUIRIES, campaignDonationEnquiry } from './donationEnquiries.js';
import { PROGRAMME_ENQUIRIES } from './programmeEnquiries.js';

// One visitor-facing identity for each service, reused by links and the admin catalogue.
export const SERVICE_ENQUIRIES = [
  {
    slug: 'nikah-enquiry',
    title: 'Nikah enquiry',
    page: '/services/nikah',
    pageName: 'Nikah',
    description: 'Ask about a Nikah date, availability or requirements.',
  },
  {
    slug: 'funeral-enquiry',
    title: 'Funeral support',
    page: '/funerals',
    pageName: 'Funeral services',
    description:
      'Send a message to the centre about funeral support. This inbox is not an emergency service.',
  },
  {
    slug: 'hall-booking',
    title: 'Hall booking enquiry',
    page: '/services/hall-booking',
    pageName: 'Hall booking',
    description:
      'Tell us your preferred date, time and event details. Staff will check availability before confirming.',
  },
  {
    slug: 'community-enquiry',
    title: 'Community enquiry',
    page: '/services/community',
    pageName: 'Community services',
    description: 'Ask about community support or activities at JIC.',
  },
  {
    slug: 'volunteer-enquiry',
    title: 'Volunteering enquiry',
    page: '/get-involved/volunteer',
    pageName: 'Volunteering',
    description: 'Tell the team what you can help with and when you are available.',
  },
  {
    slug: 'fajr-club-registration',
    title: 'Rijal ul Fajir family enquiry',
    page: '/fajr-club',
    pageName: 'Rijal ul Fajir',
    group: 'education',
    description:
      'Register your family’s interest. The team will confirm the club mornings and arrangements.',
    receiptNote:
      'The team will confirm dates and availability. Parents and guardians stay with their children.',
  },
  {
    slug: 'fajr-breakfast-support',
    title: 'Children’s breakfast support',
    page: '/fajr-club#fajr-breakfast',
    pageName: 'Children’s breakfast',
    topic: 'fajr',
    group: 'donations',
    description: 'Offer a donation, food or help with the children’s breakfast.',
    receiptNote: 'Your offer has been sent to the team. No payment has been taken.',
  },
  {
    slug: 'youth-enquiry',
    title: 'Youth activities enquiry',
    page: '/youth',
    pageName: 'Youth activities',
    group: 'education',
    description: 'Ask about youth activities, projects, trips or classes.',
    receiptNote:
      'This is an enquiry. A place and any activity consent requirements will be confirmed separately.',
  },
  {
    slug: 'class-interest',
    title: 'Class interest',
    page: '/education/courses',
    pageName: 'Classes & learning',
    group: 'education',
    description: 'Tell us which class interests you and when you could attend.',
    receiptNote:
      'This is an expression of interest. The team will confirm availability before a place is agreed.',
  },
  {
    slug: 'imam-enquiry',
    title: 'Imam & family enquiry',
    page: '/services/marriage-family',
    pageName: 'Marriage & family',
    description: 'Ask the office about speaking to an Imam or getting help with a family question.',
  },
  {
    slug: 'skills-careers-enquiry',
    title: 'Skills & careers enquiry',
    page: '/services/skills-careers',
    pageName: 'Skills & careers',
    group: 'education',
    description: 'Ask about learning, volunteering or careers opportunities available through JIC.',
  },
  {
    slug: 'certificate-request',
    title: 'Certificate help',
    page: '/services/certificates',
    pageName: 'Certificates',
    description: 'Ask about an existing, missing or incorrect certificate record.',
    receiptNote:
      'The office will check the record and any access requirements before issuing or changing a certificate.',
  },
  ...PROGRAMME_ENQUIRIES,
  ...DONATION_ENQUIRIES,
];

export const serviceEnquiry = (slug) =>
  SERVICE_ENQUIRIES.find((item) => item.slug === slug) || campaignDonationEnquiry(slug);
export function serviceEnquiryForPath(path) {
  const pathname = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  const fragment = path.split('#')[1]?.split('?')[0].replace(/\/+$/, '');
  const anchored =
    fragment && SERVICE_ENQUIRIES.find((item) => item.page === `${pathname}#${fragment}`);
  if (anchored) return anchored;
  if (
    [
      '/funerals',
      '/funerals/what-to-do',
      '/funerals/contact-support',
      '/services/funeral-services',
    ].includes(pathname)
  )
    return serviceEnquiry('funeral-enquiry');
  if (pathname === '/services/community-services') return serviceEnquiry('community-enquiry');
  if (pathname === '/projects/main-prayer-hall' || pathname === '/space')
    return serviceEnquiry('prayer-space-support');
  return SERVICE_ENQUIRIES.find((item) => item.page === pathname) || null;
}

const pad = (value) => String(value).padStart(2, '0');
export function hallMonthRange(year, month) {
  return {
    first: `${year}-${pad(month + 1)}-01`,
    last: `${year}-${pad(month + 1)}-${new Date(year, month + 1, 0).getDate()}`,
  };
}

export function hallDateStatus(rows, date) {
  const entries = rows.filter((row) => row.booking_date === date);
  const allDay = entries.filter((row) => !row.start_time && !row.end_time);
  for (const status of ['closed', 'booked', 'pending']) {
    if (allDay.some((row) => row.status === status)) return status;
  }
  if (entries.some((row) => row.start_time || row.end_time)) return 'partial';
  return allDay.some((row) => row.status === 'available') ? 'available' : 'unknown';
}

export function hallFormPrefill(slug, search) {
  if (slug !== 'hall-booking') return {};
  const date = new URLSearchParams(search).get('date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return {};
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
    ? { preferred_date: date }
    : {};
}
