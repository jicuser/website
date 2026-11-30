import { PRAYER_SPACE_CONFIG_KEY, readPrayerSpaceConfig } from '../features/prayer-spaces/model.js';
import { isPageVisible } from './pageVisibility.js';

export const PRAYER_SPACE_PATH = '/fund-a-prayer-space';
export const PRAYER_SPACE_ADMIN_PATH = '/admin?section=prayer_space';
export const MAIN_WEBSITE_PATH = '/home';

export function shouldShowPrayerSpaceLanding({
  pathname,
  landingEnabled,
  appealVisible,
  installed,
}) {
  return (
    (String(pathname || '/').replace(/\/+$/, '') || '/') === '/' &&
    landingEnabled === true &&
    appealVisible === true &&
    installed !== true
  );
}

export function isPrayerSpaceLanding(pathname, getContent, installed) {
  const config = readPrayerSpaceConfig(getContent(PRAYER_SPACE_CONFIG_KEY, '{}'));
  return shouldShowPrayerSpaceLanding({
    pathname,
    landingEnabled: config.landingEnabled,
    appealVisible: isPageVisible(getContent, PRAYER_SPACE_PATH),
    installed,
  });
}

// Public short links carry a space selection only. Saved hall geometry and
// campaign settings cannot be overridden through a visitor's URL.
export function prayerSpaceShortLinkTarget(search = '', hash = '') {
  const incoming = new URLSearchParams(
    typeof search === 'string' && search.length <= 2000 ? search : '',
  );
  const values = incoming.getAll('space');
  const params = new URLSearchParams();
  if (values.length === 1 && /^[A-Z]-\d{3}$/.test(values[0])) params.set('space', values[0]);
  return {
    pathname: PRAYER_SPACE_PATH,
    search: params.size ? `?${params}` : '',
    hash: ['#explore-spaces', '#space-design', '#whole-space'].includes(hash) ? hash : '',
  };
}
