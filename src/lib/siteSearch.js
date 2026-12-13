import { PUBLIC_PAGES } from '../content/pageDirectory.js';
import { SERVICE_CATALOG } from '../features/services/catalog.js';
import { READ_LEARN_RESOURCES } from '../content/readLearn.js';
import { SOCIAL_CHANNELS } from '../content/socials.js';
import { CERTIFICATES_ENABLED } from './certificates.js';

const aliases = {
  '/prayer-times':
    'salah namaz salat jamaat jamaah timetable today birmingham west midlands woodlands road masjid jic',
  '/prayer-times/jummah': 'juma jumma friday khutbah sermon',
  '/fajr-club':
    'rijal ul fajir fajr club fajar dawn morning family holiday parents children breakfast congregation',
  '/ramadan': 'ramadhan fasting iftar suhoor sehri prayer timetable quran reading plan taraweeh',
  '/fund-a-prayer-space': 'prayer space sponsor sponsorship appeal hall floor plan glass funding',
  '/madrassah': 'madrasah madrasa school children education admission enrol register apply form',
  '/services/hall-booking':
    'book hall hire booking availability application enquiry inquiry form venue function room',
  '/services/nikah':
    'nikkah nikahs nikaah marriage wedding ceremony book booking application enquiry inquiry form',
  '/funerals': 'janazah janaza janaazah funeral bereavement burial help support',
  '/get-involved/volunteer': 'volunteer volunteering application sign up register form',
  '/worship': 'read learn online reading tools resources quran koran duas adhkar arabic practice',
  '/learning/arabic':
    'learn arabic fusha classical grammar word sentence builder playground vocabulary pronouns ownership vowels endings prefixes roots practice practise العربية تعلم الفصحى',
  '/youth/itikaf': 'itikaf itikaaf itikaph ramadan',
  '/contact':
    'address map directions visit phone email parking contact enquiry inquiry message form',
  '/projects/how-to-support': 'donate donation sadaqah charity building appeal',
  '/radio': 'listen audio live radio stream',
  '/social-media': 'social media facebook instagram youtube tiktok twitter x videos livestream',
};
const pages = new Map(
  PUBLIC_PAGES.map(({ name, path, group }) => [path, { title: name, path, section: group }]),
);
pages.delete('/services/certificates');
pages.set('/portal', {
  title: 'My portal',
  path: '/portal',
  section: 'My account',
  description: 'Sign in for your records, certificates and requests.',
});
if (CERTIFICATES_ENABLED) {
  pages.set('/account/certificates', {
    title: 'My certificates',
    path: '/portal?next=%2Faccount%2Fcertificates',
    section: 'My portal',
    description: 'Certificates issued after your ceremony or completed learning.',
  });
} else {
  pages.set('/services/certificates', {
    title: 'Certificate help',
    path: '/services/certificates',
    section: 'Office help',
    description: 'Ask the office about a Nikah, Shahadah or learning record. No account needed.',
    keywords: 'certificate certificates marriage conversion ijazah record request',
  });
}
pages.set('/radio', { title: 'JIC Radio', path: '/radio', section: 'Listen live' });
pages.set('/privacy', { title: 'Privacy', path: '/privacy', section: 'Website information' });
for (const channel of SOCIAL_CHANNELS)
  pages.set(`/social-media#${channel.id}`, {
    title: channel.name,
    path: `/social-media#${channel.id}`,
    section: 'Social Media',
    description: channel.description,
  });
for (const service of [...SERVICE_CATALOG, ...READ_LEARN_RESOURCES]) {
  const existing = pages.get(service.to);
  pages.set(service.to, {
    ...existing,
    title: existing?.title || service.title,
    path: service.to,
    section: existing?.section || 'Community Hub',
    description:
      service.to === '/portal' && !CERTIFICATES_ENABLED
        ? 'Sign in for your records and requests.'
        : service.description,
    keywords: service.keywords.join(' '),
  });
}
export const SEARCH_PAGES = [...pages.values()];

const normalise = (value) =>
  String(value || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’'‘]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Search only known public destinations. Queries are text, never SQL or regular expressions. */
export function searchPages(query, entries = SEARCH_PAGES) {
  const words = normalise(query).trim().slice(0, 120).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return entries
    .map((entry) => {
      const title = normalise(entry.title);
      const titleWords = title.split(' ');
      const haystack = normalise(
        [entry.title, entry.section, entry.description, entry.keywords, aliases[entry.path]].join(
          ' ',
        ),
      );
      return {
        ...entry,
        score: words.every((word) => haystack.includes(word))
          ? words.reduce(
              (score, word) =>
                score + (titleWords.includes(word) ? 7 : title.includes(word) ? 3 : 1),
              0,
            )
          : 0,
      };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 30);
}
