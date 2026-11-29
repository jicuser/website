import { DEFAULT_LAYOUT_OPTIONS } from './layout.js';

const FIELDS = [
  ['w', 'width', 10, 28],
  ['d', 'depth', 8, 24],
  ['h', 'height', 2.4, 4.5],
  ['sw', 'spaceWidth', 0.65, 1],
  ['sd', 'spaceDepth', 1.1, 1.6],
  ['rp', 'rowPitch', 1.1, 1.8],
];

// Read six fixed, bounded numbers only. URL data cannot change clearances,
// structural geometry, funding, image paths, destinations or donor information.
export function readSharedLayoutOptions(params) {
  const options = { ...DEFAULT_LAYOUT_OPTIONS };
  if (!(params instanceof URLSearchParams)) return options;
  for (const [param, key, min, max] of FIELDS) {
    const values = params.getAll(param);
    if (values.length !== 1 || !/^\d{1,2}(?:\.\d{1,4})?$/.test(values[0])) continue;
    const value = Number(values[0]);
    if (Number.isFinite(value) && value >= min && value <= max) options[key] = value;
  }
  options.rowPitch = Math.max(options.rowPitch, options.spaceDepth);
  return options;
}

export function prayerSpaceShareParams(options, spaceId = '') {
  const candidate = new URLSearchParams();
  for (const [param, key] of FIELDS) {
    const value = options?.[key];
    if (typeof value === 'number' && Number.isFinite(value))
      candidate.set(param, String(Math.round(value * 10000) / 10000));
  }
  const clean = readSharedLayoutOptions(candidate);
  const params = new URLSearchParams();
  for (const [param, key] of FIELDS) params.set(param, String(clean[key]));
  if (typeof spaceId === 'string' && /^[A-Z]-\d{3}$/.test(spaceId)) params.set('space', spaceId);
  return params;
}
