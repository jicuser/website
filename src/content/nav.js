import { FAJR_CLUB_NAME } from '../features/fajr-club/model.js';

/** Legacy extension address retained for existing CMS content and shared links. */
export const MASJID_EXTENSION_TABS = [
  { name: 'Masjid Extension', path: '/projects/masjid-extension' },
];
export const GIVING_NAVIGATION = {
  name: 'Giving',
  path: '/donate',
  children: [],
  editable: false,
};
export const GET_INVOLVED_NAVIGATION = {
  name: 'Get involved',
  path: '/get-involved',
  children: [
    { name: 'Ways to help', path: '/get-involved' },
    { name: 'Volunteer', path: '/get-involved/volunteer' },
    { name: 'Campaigns', path: '/fundraise' },
    { name: 'Start a fundraiser', path: '/fundraise/new' },
  ],
  editable: false,
};
export const MADRASSAH_TABS = [
  { name: 'Madrassah at JIC', path: '/madrassah' },
  { name: 'Pupil Enrolment', path: '/madrassah/enrolment' },
  { name: 'Classes', path: '/madrassah/classes-courses' },
  { name: 'Student Information', path: '/madrassah/student-portal' },
  { name: 'Contact Madrassah', path: '/madrassah/contact' },
  { name: 'Policies', path: '/madrassah/policies' },
];
export const EDUCATION_TABS = [
  { name: 'Learning at JIC', path: '/education' },
  { name: 'All programmes', path: '/education/programmes' },
  { name: 'Adult Classes', path: '/education/courses' },
  { name: 'Enrolment', path: '/education/enrolment' },
  { name: 'Madrassah', path: '/madrassah' },
];
export const WORSHIP_TABS = [
  { name: 'Read & Learn', path: '/worship' },
  { name: 'Read Qur’an', path: '/worship/quran' },
  { name: 'Adhkar & Du‘as', path: '/worship/daily-duas' },
  { name: 'Learn Arabic', path: '/learning/arabic' },
  { name: 'Prayer Guide', path: '/worship/prayer-guide' },
  { name: 'Janazah Guide', path: '/worship/janazah-guide' },
  { name: 'Dala’il programme information', path: '/worship/dalail-al-khayrat' },
];
const SECTION_GROUPS = [
  { name: 'Home', path: '/', children: [] },
  {
    name: 'About JIC',
    path: '/about',
    children: [
      { name: 'About JIC', path: '/about' },
      { name: 'Meet the Team', path: '/team' },
      { name: 'Our History', path: '/about/history' },
      { name: 'Financial History', path: '/financial-history' },
      { name: 'Contact Us', path: '/contact' },
      { name: 'Social Media', path: '/social-media' },
    ],
  },
  {
    name: 'Salah Times',
    path: '/prayer-times',
    children: [
      { name: 'Today', path: '/prayer-times' },
      { name: 'Monthly Timetable', path: '/prayer-times/monthly' },
      { name: 'Jummah', path: '/prayer-times/jummah' },
      { name: 'Salah Alerts', path: '/prayer-times/reminders' },
    ],
  },
  { name: 'Read & Learn', path: '/worship', children: WORSHIP_TABS },
  {
    name: 'Ramadan',
    path: '/ramadan',
    children: [
      { name: 'Ramadan at JIC', path: '/ramadan' },
      { name: 'Sponsor an Iftar', path: '/ramadan/iftar' },
      { name: 'Sponsor a Suhoor', path: '/ramadan/suhoor' },
      { name: 'Daily Giving', path: '/ramadan/daily-giving' },
    ],
  },
  {
    name: 'Community Hub',
    path: '/services',
    children: [
      { name: 'Browse the Hub', path: '/services' },
      { name: 'Events & programmes', path: '/events' },
      { name: FAJR_CLUB_NAME, path: '/fajr-club' },
      { name: 'Support & Wellbeing', path: '/services/support' },
      { name: 'Marriage & Family', path: '/services/marriage-family' },
      { name: 'Skills & Careers', path: '/services/skills-careers' },
      { name: 'Religious Services', path: '/services/religious' },
      { name: 'Educational Programmes', path: '/services/education' },
      { name: 'Community Services', path: '/services/community' },
      { name: 'Funeral Services', path: '/funerals' },
      { name: 'Nikah', path: '/services/nikah' },
      { name: 'Hall Booking', path: '/services/hall-booking' },
    ],
  },
  {
    name: 'Our Masjid Project',
    path: '/projects',
    children: [
      { name: 'The masjid project', path: '/projects' },
      { name: 'Fund a Prayer Space', path: '/fund-a-prayer-space' },
      { name: 'Support JIC', path: '/donate' },
    ],
  },
  { name: 'Education', path: '/education', children: EDUCATION_TABS },
  {
    name: 'Youth',
    path: '/youth',
    children: [
      { name: 'Youth at JIC', path: '/youth' },
      { name: 'Activities', path: '/youth/activities' },
      { name: "I'tikaf Registration", path: '/youth/itikaf' },
      { name: 'Trips & Events', path: '/youth/trips-events' },
      { name: 'Volunteering', path: '/youth/volunteering' },
      { name: 'Classes & Skills', path: '/youth/classes-skills' },
    ],
  },
];
// Preserve section definitions for existing tabs and editors; order the public roots first.
const primaryOrder = ['/', '/prayer-times', '/worship', '/services', '/about'];
export const NAV_GROUPS = [...SECTION_GROUPS].sort(
  (a, b) =>
    (primaryOrder.includes(a.path) ? primaryOrder.indexOf(a.path) : 99) -
    (primaryOrder.includes(b.path) ? primaryOrder.indexOf(b.path) : 99),
);
export const NAV_ITEMS = [
  ...NAV_GROUPS.map(({ name, path }) => ({ name, path })),
  { name: 'Financial History', path: '/financial-history' },
  { name: 'Meet the Team', path: '/team' },
  { name: 'Contact Us', path: '/contact' },
];
// A menu destination is not necessarily a public CMS page.
export const PUBLIC_MENU_GROUPS = [
  ...NAV_GROUPS,
  { name: 'Madrassah', path: '/madrassah', children: MADRASSAH_TABS },
  GIVING_NAVIGATION,
  GET_INVOLVED_NAVIGATION,
  { name: 'Social Media', path: '/social-media', children: [] },
  { name: 'Portal login', path: '/portal', children: [], editable: false },
];
export const FOOTER_LINKS = [
  { name: 'Community Hub', path: '/services' },
  { name: 'Timetable', path: '/prayer-times/monthly' },
  { name: 'Get involved', path: '/get-involved' },
  { name: 'Contact Us', path: '/contact' },
];
