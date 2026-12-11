import { canonicalPagePath } from '../content/pageAliases.js';

const featurePaths = new Set([
  '/',
  '/about',
  '/services',
  '/education',
  '/madrassah',
  '/youth',
  '/worship',
  '/ramadan',
  '/projects',
  '/get-involved',
  '/fundraise',
  '/donate',
]);

/** Page colour belongs to its subject; the visitor's light/dark preference still applies. */
export function pagePresentation(pathname = '/') {
  const path = canonicalPagePath(pathname.split(/[?#]/)[0].replace(/\/+$/, '') || '/');
  let family = 'community';
  if (/^\/(education|madrassah|learning)(\/|$)/.test(path)) family = 'learning';
  else if (/^\/youth(\/|$)/.test(path)) family = 'youth';
  else if (/^\/(fajr-club|prayer-times|worship)(\/|$)/.test(path)) family = 'worship';
  else if (/^\/ramadan(\/|$)/.test(path)) family = 'ramadan';
  else if (/^\/(donate|fundraise|fund-a-prayer-space|projects)(\/|$)/.test(path)) family = 'giving';
  else if (/^\/services\/(nikah|marriage-family)(\/|$)/.test(path)) family = 'family';
  else if (/^\/(funerals|services\/funeral)(\/|$)/.test(path)) family = 'care';
  return { family, feature: featurePaths.has(path) };
}
