import { normalisePrayerLayoutOptions } from './layout.js';

// Structural geometry comes from the site's saved layout. A shared link cannot
// replace measured positions, revive an old aisle, or carry financial state.
export function readSharedLayoutOptions(_params, baseOptions = {}) {
  return normalisePrayerLayoutOptions(baseOptions);
}

export function prayerSpaceShareParams(_options, spaceId = '') {
  const params = new URLSearchParams();
  if (typeof spaceId === 'string' && /^[A-Z]-\d{3}$/.test(spaceId)) params.set('space', spaceId);
  return params;
}
