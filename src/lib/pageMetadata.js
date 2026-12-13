import { SITE } from '../content/site.js';
import { PUBLIC_PAGES, pageName } from '../content/pageDirectory.js';
import { canonicalPagePath, PAGE_ALIASES } from '../content/pageAliases.js';

export const SITE_ORIGIN = 'https://www.jicmasjid.org';
export const DEFAULT_DESCRIPTION =
  'Jamatia Islamic Centre (JIC), Woodlands Road Masjid in Sparkhill, Birmingham, West Midlands. Prayer and Salah times, Jummah, classes and community services.';
export const PREVIEW_IMAGE = `${SITE_ORIGIN}/jic-aerial-sunset.jpg`;
const PRAYER_SPACE_PREVIEW_IMAGE = `${SITE_ORIGIN}/images/prayer-spaces/hall-proposed.webp`;
export const FAJR_INVITATION_IMAGE = `${SITE_ORIGIN}/social/fajr-club-invite.png`;
export const PRAYER_LOCATION =
  'Salah (Namaz) and Jama’ah times at Jamatia Islamic Centre (JIC), Woodlands Road Masjid, Sparkhill, Birmingham, West Midlands.';

const searchTitles = {
  '/': 'Jamatia Islamic Centre | Woodlands Road Masjid, Birmingham',
  '/services/nikah': 'Nikah Enquiries in Birmingham | Jamatia Islamic Centre',
  '/services/hall-booking': 'Hall Hire & Booking Enquiries in Sparkhill | JIC',
  '/funerals': 'Janazah & Funeral Support in Birmingham | JIC',
  '/madrassah': 'Madrassah in Sparkhill, Birmingham | JIC',
  '/prayer-times': 'Birmingham Prayer Times & Salah | JIC Woodlands Road Masjid',
  '/prayer-times/monthly': 'Birmingham Monthly Prayer Timetable | JIC Woodlands Road',
  '/prayer-times/jummah': 'Jummah Times in Birmingham | JIC Woodlands Road Masjid',
  '/learning/arabic': 'Learn Arabic | Interactive Word & Sentence Builder | JIC',
  '/worship': 'Read & Learn | Qur’an, Du’as & Arabic | JIC',
  '/fund-a-prayer-space': 'Fund a Prayer Space | Jamatia Islamic Centre',
  '/fajr-club': 'Rijāl ul-Fajr · Men of Fajr | Jamatia Islamic Centre',
  '/fajr-club/invite': 'Join Rijāl ul-Fajr | Jamatia Islamic Centre',
};

const descriptions = {
  '/': DEFAULT_DESCRIPTION,
  '/about':
    'Learn about Jamatia Islamic Centre, our history and our work serving the community in Sparkhill, Birmingham.',
  '/team':
    'Meet the team serving Jamatia Islamic Centre and its community in Sparkhill, Birmingham.',
  '/contact':
    'Contact Jamatia Islamic Centre, find our Woodlands Road address and send an enquiry to the centre’s team.',
  '/services':
    'Find prayer times, Nikah and funeral support, hall enquiries, classes and community services at Jamatia Islamic Centre.',
  '/services/support':
    'Find wellbeing, practical assistance and support information through short, optional guided choices at JIC.',
  '/services/skills-careers':
    'Get practical CV, interview, job search and training guidance with official careers resources.',
  '/services/marriage-family':
    'Explore Nikah preparation, marriage and family guidance at Jamatia Islamic Centre.',
  '/events':
    'Browse published events, gatherings, programmes and notices at Jamatia Islamic Centre.',
  '/services/hall-booking':
    'View the JIC hall availability calendar and send your preferred date and event details to the centre’s team.',
  '/services/nikah':
    'Find out about Nikah ceremonies at Jamatia Islamic Centre and send an enquiry about a date or requirements.',
  '/funerals':
    'Find funeral and Janazah guidance, contact details and support from Jamatia Islamic Centre in Birmingham.',
  '/prayer-times':
    'Birmingham prayer times at JIC Woodlands Road Masjid, Sparkhill, West Midlands. Today’s Salah (Namaz), Jama’ah, Jummah and monthly prayer timetable.',
  '/prayer-times/monthly':
    'View and download the monthly Birmingham Salah and Jama’ah timetable for JIC Woodlands Road Masjid, Sparkhill, West Midlands.',
  '/prayer-times/jummah':
    'Check Friday Jummah times at Jamatia Islamic Centre on Woodlands Road, Sparkhill, Birmingham.',
  '/prayer-times/reminders':
    'Set up Salah reminders for Jamatia Islamic Centre’s prayer and Jama’ah times.',
  '/worship':
    'Read Qur’an and daily du‘as, explore prayer guides, and build Arabic words and sentences with JIC’s online tools.',
  '/ramadan':
    'Find Ramadan information, the upcoming timetable, Iftar and Suhoor meal sponsorships and Daily Giving at Jamatia Islamic Centre.',
  '/ramadan/iftar':
    'Choose a Ramadan day to sponsor an Iftar meal for the community at Jamatia Islamic Centre.',
  '/ramadan/suhoor':
    'Choose a Ramadan day to sponsor a Suhoor meal for the community at Jamatia Islamic Centre.',
  '/ramadan/daily-giving':
    'Choose the Ramadan days you would like to support through Daily Giving at Jamatia Islamic Centre.',
  '/education':
    'Find adult classes, Madrassah, course details and enrolment information at Jamatia Islamic Centre in Birmingham.',
  '/learning/arabic':
    'Learn Arabic by building words and sentences. Tap coloured beginnings, vowels and endings, explore their meaning, and practise with simple explanations.',
  '/education/courses':
    'Explore adult classes and courses at Jamatia Islamic Centre and find programme details and registration information.',
  '/madrassah':
    'Find Madrassah classes, enrolment and information for parents at Jamatia Islamic Centre, Birmingham.',
  '/youth':
    'Explore youth activities, Islamic learning and ways to get involved at Jamatia Islamic Centre.',
  '/fajr-club':
    'Join us for Fajr. Collect attendance badges for grand prizes at the end of Ramadan. School-holiday mornings at Jamatia Islamic Centre, Birmingham.',
  '/fajr-club/invite':
    'Join us for Fajr and children’s breakfast at Jamatia Islamic Centre. See the dates, prayer time and what families need to know.',
  '/donate':
    'Find ways to donate and support the worship, learning and community work of Jamatia Islamic Centre.',
  '/get-involved':
    'Volunteer, join community campaigns and find ways to support Jamatia Islamic Centre.',
  '/fundraise': 'Explore community fundraising campaigns supporting Jamatia Islamic Centre.',
  '/projects':
    'Follow the masjid building project and find ways to support the future of Jamatia Islamic Centre.',
  '/fund-a-prayer-space':
    'Explore JIC’s proposed prayer hall, select a prayer space in the interactive design and find ways to support our shared masjid.',
  '/radio':
    'Listen to JIC Radio from Jamatia Islamic Centre. Open the player to check station availability and start listening.',
  '/privacy':
    'Read how Jamatia Islamic Centre handles information submitted through its website and forms.',
  '/social-media': 'Find Jamatia Islamic Centre’s official social channels and community updates.',
};

export function metadataPath(pathname) {
  const path =
    String(pathname || '/')
      .split(/[?#]/)[0]
      .replace(/\/+$/, '') || '/';
  return canonicalPagePath(path.startsWith('/') && !path.startsWith('//') ? path : '/');
}

export function isPrivatePage(pathname) {
  return (
    /^\/(admin|account|portal|verify|tv179|tv)(\/|$)/.test(pathname) ||
    ['/search', '/ramadan/display', '/fundraise/new'].includes(pathname)
  );
}

export const previewText = (value) =>
  String(value || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 170);

export function pageMetadata(pathname, overrides = {}) {
  const path = metadataPath(pathname);
  const name =
    overrides.title ||
    (path === '/radio' ? 'JIC Radio' : path === '/privacy' ? 'Privacy' : pageName(path));
  const known = path === '/' || path === '/fajr-club/invite' || !!name;
  const defaultImage =
    path === '/fund-a-prayer-space'
      ? PRAYER_SPACE_PREVIEW_IMAGE
      : path === '/fajr-club' || path === '/fajr-club/invite'
        ? FAJR_INVITATION_IMAGE
        : PREVIEW_IMAGE;
  let image = defaultImage;
  try {
    const candidate = new URL(overrides.image || defaultImage, SITE_ORIGIN);
    if (candidate.protocol === 'https:' && !candidate.username && !candidate.password)
      image = candidate.href;
  } catch {
    /* Use the centre photograph when an image address is invalid. */
  }
  return {
    path,
    title:
      !overrides.title && searchTitles[path]
        ? searchTitles[path]
        : name && (path !== '/' || overrides.title)
          ? `${name} | ${SITE.name}`
          : SITE.name,
    description:
      previewText(overrides.description) ||
      descriptions[path] ||
      (name
        ? `${name} at Jamatia Islamic Centre in Sparkhill, Birmingham. Find information and contact the centre’s team.`
        : DEFAULT_DESCRIPTION),
    url: `${SITE_ORIGIN}${path === '/' ? '/' : path}`,
    image,
    ...(image === FAJR_INVITATION_IMAGE
      ? { imageType: 'image/png', imageWidth: 1200, imageHeight: 630 }
      : {}),
    imageAlt:
      image === FAJR_INVITATION_IMAGE
        ? 'Rijāl ul-Fajr invitation: Men of Fajr at Jamatia Islamic Centre'
        : image === PRAYER_SPACE_PREVIEW_IMAGE
          ? 'Proposed JIC prayer hall design with timber, stone and a blue prayer carpet'
          : image !== PREVIEW_IMAGE
            ? name || SITE.name
            : 'Jamatia Islamic Centre, Woodlands Road, Birmingham',
    noindex: isPrivatePage(path) || (overrides.noindex ?? !known),
  };
}

export const publicMetadataPaths = [
  ...new Set([
    ...PUBLIC_PAGES.map(({ path }) => path),
    '/',
    '/radio',
    '/privacy',
    '/fajr-club/invite',
  ]),
].filter((path) => !isPrivatePage(path));

// Alternate addresses need correct direct-load metadata, but only their
// canonical destinations belong in the sitemap and page editor catalogue.
export const aliasMetadataPaths = [...Object.keys(PAGE_ALIASES), '/home'];
