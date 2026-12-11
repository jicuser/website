import { canonicalPagePath } from '../content/pageAliases.js';
import { standaloneSections } from '../content/sectionRoutes.js';

export const PAGE_EFFECTS = Object.freeze([
  ['none', 'No decoration'],
  ['stars', 'Soft stars'],
  ['snow', 'Gentle snow'],
  ['lanterns', 'Hanging lanterns'],
]);

export const ATMOSPHERE_PREFERENCE_KEY = 'jic-background-effects';
export const ATMOSPHERE_PREFERENCE_EVENT = 'jic-background-effects-changed';

// These routes render PageHeading or another explicit decorated header. Keep
// custom readers, booking tools and other undecorated pages out of the editor.
const atmospherePaths = new Set([
  '/prayer-times/reminders',
  '/worship',
  '/services',
  '/services/religious',
  '/services/education',
  '/services/community',
  '/services/support',
  '/services/marriage-family',
  '/services/skills-careers',
  '/events',
  '/education',
  '/education/programmes',
  '/education/courses',
  '/education/enrolment',
  '/madrassah',
  '/madrassah/classes-courses',
  '/youth',
  '/get-involved',
  '/get-involved/volunteer',
  '/fajr-club',
  '/projects',
  '/donate',
  '/fund-a-prayer-space',
  '/ramadan',
  ...standaloneSections
    .filter(
      ([path]) =>
        !path.startsWith('projects/') &&
        !path.startsWith('funerals') &&
        !['about/history', 'services/nikah'].includes(path),
    )
    .map(([path]) => `/${path}`),
]);

export function normalisePageEffect(value, fallback = 'none') {
  const allowed = (candidate) => PAGE_EFFECTS.some(([effect]) => effect === candidate);
  return allowed(value) ? value : allowed(fallback) ? fallback : 'none';
}

/** A route key only: query strings and fragments cannot create a second setting. */
export function pageEffectKey(path) {
  if (typeof path !== 'string') return null;
  const route = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  if (!/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/i.test(route)) return null;
  return `page-effect:${canonicalPagePath(route)}`;
}

export function defaultPageEffect(path) {
  const key = pageEffectKey(path);
  if (key === 'page-effect:/fajr-club') return 'stars';
  if (key === 'page-effect:/ramadan') return 'lanterns';
  return 'none';
}

export function supportsPageAtmosphere(path) {
  const route = pageEffectKey(path)?.slice('page-effect:'.length);
  return Boolean(
    route &&
    (atmospherePaths.has(route) ||
      /^\/pages\/[a-z0-9-]+$/i.test(route) ||
      (route !== '/fundraise/new' && /^\/fundraise\/[a-z0-9-]+$/i.test(route))),
  );
}

export function normaliseMotionPreference(value) {
  return ['motion', 'still', 'off'].includes(value) ? value : 'motion';
}

export function atmosphereState(effect, preference, reducedMotion = false, hidden = false) {
  const selected = normalisePageEffect(effect);
  const mode = normaliseMotionPreference(preference);
  return {
    effect: selected,
    visible: selected !== 'none' && mode !== 'off',
    animated: selected !== 'none' && mode === 'motion' && !reducedMotion && !hidden,
  };
}
