// Older links still open the same page; they must not create a second editor or
// content record for that destination.
export const PAGE_ALIASES = Object.freeze({
  '/space': '/fund-a-prayer-space',
  '/education/arabic': '/learning/arabic',
  '/projects/timeline': '/projects/masjid-extension/timeline',
  '/projects/madrassah-building': '/projects/madrassah-floor',
});

export function canonicalPagePath(pathname) {
  // /home renders the regular website home even when the appeal is the landing
  // page. Share its content/metadata identity without creating a redirect loop.
  if (pathname.replace(/\/+$/, '') === '/home') return '/';
  return PAGE_ALIASES[pathname.replace(/\/+$/, '')] || pathname;
}
