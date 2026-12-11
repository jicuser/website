import { serviceEnquiry } from './serviceEnquiries.js';

const topics = [
  ['/home', 'worship'],
  ['/radio', 'radio'],
  ['/events', 'events'],
  ['/portal', 'accounts'],
  ['/account', 'accounts'],
  ['/learning', 'education'],
  ['/contact', 'location'],
  ['/team', 'community'],
  ['/financial-history', 'giving'],
  ['/social-media', 'radio'],
  ['/privacy', 'forms'],
  ['/fajr-club', 'fajr'],
  ['/services/nikah', 'nikah'],
  ['/services/marriage-family', 'nikah'],
  ['/services/funeral', 'funeral'],
  ['/funerals', 'funeral'],
  ['/services/hall-booking', 'hall'],
  ['/services/certificates', 'certificates'],
  ['/services/skills-careers', 'careers'],
  ['/services/quran-classes', 'education'],
  ['/services/daily-prayers', 'worship'],
  ['/services/jummah', 'worship'],
  ['/projects/wudu-area', 'wudu'],
  ['/projects/madrassah-floor', 'education'],
  ['/projects/community-hall', 'hall'],
  ['/projects/main-prayer-hall', 'worship'],
  ['/projects', 'project'],
  ['/fund-a-prayer-space', 'worship'],
  ['/space', 'worship'],
  ['/get-involved/volunteer', 'volunteering'],
  ['/get-involved', 'volunteering'],
  ['/fundraise', 'giving'],
  ['/donate', 'giving'],
  ['/ramadan', 'ramadan'],
  ['/education', 'education'],
  ['/madrassah', 'education'],
  ['/youth', 'youth'],
  ['/worship', 'worship'],
  ['/prayer-times', 'worship'],
  ['/services', 'community'],
  ['/about', 'community'],
  ['/contact', 'community'],
];

export function pageTopic(path = '') {
  const pathname = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  if (pathname.startsWith('/forms/')) {
    const form = serviceEnquiry(pathname.slice(7));
    return form?.topic || (form ? pageTopic(form.page) : 'forms');
  }
  if (pathname.startsWith('/pages/')) {
    const form = serviceEnquiry(`${pathname.slice(7)}-enquiry`);
    return form?.topic || null;
  }
  if (pathname === '/') return 'worship';
  return (
    topics.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`))?.[1] || null
  );
}

export const programmeTopic = (page) =>
  pageTopic(`/pages/${page.slug}`) || pageTopic(page.placement) || 'education';
