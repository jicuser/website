import { normalisePrayerLayoutOptions, validatePrayerLayoutOptions } from './layout.js';

export const PRAYER_SPACE_CONFIG_KEY = 'prayer_space_appeal';
export const PRAYER_SPACE_SHORT_PATH = '/space';
export const PRAYER_SPACE_ASSETS = Object.freeze({
  current: '/images/prayer-spaces/hall-current.webp',
  proposed: '/images/prayer-spaces/hall-proposed-v2.webp',
  wudu: '/images/prayer-spaces/wudu-reference.webp',
});
export const PRAYER_SPACE_MATERIAL_KEYS = ['pillars', 'ceiling', 'carpet', 'qibla'];
export const DEFAULT_PRAYER_SPACE_PAGE = Object.freeze({
  title: 'Fund a Prayer Space.',
  intro: 'Not everyone can build a masjid. Together, we can create a place to pray.',
  heroImage: PRAYER_SPACE_ASSETS.proposed,
  heroAlt: 'Proposed prayer hall at Jamatia Islamic Centre',
  heroCaption: 'A welcoming space for prayer, today and for generations to come.',
  currentImage: PRAYER_SPACE_ASSETS.current,
  currentAlt: 'Visual reconstruction of the existing JIC prayer hall',
  showCurrentImage: false,
  materialsTitle: 'A welcoming place to pray.',
  materialsIntro: 'Thoughtful finishes, warm light and a calm prayer hall for our community.',
  details: {
    pillars: {
      title: 'A calm, consistent finish.',
      body: 'Smooth warm-grey stone, fine bronze details and gentle geometric lighting bring the pillars into the design of the hall.',
      image: '',
    },
    ceiling: {
      title: 'Light with an Islamic character.',
      body: 'Contemporary geometric fittings and soft perimeter lighting create a welcoming atmosphere beneath a clean, low ceiling.',
      image: '',
    },
    carpet: {
      title: 'Comfort in every row.',
      body: 'Rich blue carpet with a restrained geometric pattern and clear row markings creates a comfortable setting for prayer.',
      image: '',
    },
    qibla: {
      title: 'A gentle focus for the hall.',
      body: 'A warm illuminated arch, smooth stone and carefully chosen timber details give the qibla wall a quiet sense of purpose.',
      image: '',
    },
  },
});

const MAX_UNIT_PENCE = 100000000;
const MAX_SPACE_COUNT = 10000;
const record = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const validSlug = (value) =>
  typeof value === 'string' && value.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const optionalInteger = (value, maximum) =>
  Number.isSafeInteger(value) && value > 0 && value <= maximum ? value : null;
const textValue = (value, fallback, limit) =>
  typeof value === 'string' ? value.trim().slice(0, limit) : fallback;

// Images are rendered as image sources only. The editor uploads through the
// existing authenticated site-images service; it never accepts executable markup.
export function isPrayerSpaceImageUrl(value) {
  if (typeof value !== 'string' || !value || value.length > 2000 || /[\\\s<>]/.test(value))
    return false;
  if (/^\/(?:images|brand)\/[a-zA-Z0-9_./-]+\.(?:jpe?g|png|webp|avif)$/i.test(value))
    return !value.split('/').some((part) => part === '..' || part === '.');
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.hash &&
      /\.(?:jpe?g|png|webp|avif)$/i.test(url.pathname) &&
      (['www.jicmasjid.org', 'jicmasjid.org'].includes(url.hostname) ||
        (url.hostname.endsWith('.supabase.co') &&
          /^\/storage\/v1\/object\/public\/site-images\/[a-zA-Z0-9_./-]+$/.test(url.pathname)))
    );
  } catch {
    return false;
  }
}

function readPage(raw) {
  const value = record(raw);
  const fallback = DEFAULT_PRAYER_SPACE_PAGE;
  const details = record(value.details);
  return {
    title: textValue(value.title, fallback.title, 100) || fallback.title,
    intro: textValue(value.intro, fallback.intro, 400),
    heroImage: isPrayerSpaceImageUrl(value.heroImage) ? value.heroImage : fallback.heroImage,
    heroAlt: textValue(value.heroAlt, fallback.heroAlt, 240) || fallback.heroAlt,
    heroCaption: textValue(value.heroCaption, fallback.heroCaption, 240),
    currentImage: isPrayerSpaceImageUrl(value.currentImage)
      ? value.currentImage
      : fallback.currentImage,
    currentAlt: textValue(value.currentAlt, fallback.currentAlt, 240) || fallback.currentAlt,
    showCurrentImage: value.showCurrentImage === true,
    materialsTitle:
      textValue(value.materialsTitle, fallback.materialsTitle, 120) || fallback.materialsTitle,
    materialsIntro: textValue(value.materialsIntro, fallback.materialsIntro, 500),
    details: Object.fromEntries(
      PRAYER_SPACE_MATERIAL_KEYS.map((key) => {
        const item = record(details[key]);
        return [
          key,
          {
            title:
              textValue(item.title, fallback.details[key].title, 100) ||
              fallback.details[key].title,
            body: textValue(item.body, fallback.details[key].body, 1000),
            image: isPrayerSpaceImageUrl(item.image) ? item.image : '',
          },
        ];
      }),
    ),
  };
}

// Presentation settings only: confirmed donations and allocations never belong
// in page_content. Existing campaign records supply the live fundraising total.
export function readPrayerSpaceConfig(raw) {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      value = null;
    }
  }
  value = record(value);
  const layout = normalisePrayerLayoutOptions(value.layout);
  if (layout.measured && !validatePrayerLayoutOptions(value.layout).valid) layout.measured = false;
  return {
    version: 2,
    homeEnabled: value.homeEnabled !== false,
    landingEnabled: value.landingEnabled === true,
    campaignSlug: validSlug(value.campaignSlug) ? value.campaignSlug : '',
    unitTargetPence: optionalInteger(value.unitTargetPence, MAX_UNIT_PENCE),
    confirmedSpaceCount: optionalInteger(value.confirmedSpaceCount, MAX_SPACE_COUNT),
    page: readPage(value.page),
    layout,
  };
}

export function prayerSpaceConfigDraft(config) {
  const value = readPrayerSpaceConfig(config);
  return {
    homeEnabled: value.homeEnabled,
    landingEnabled: value.landingEnabled,
    campaignSlug: value.campaignSlug,
    unitAmount: value.unitTargetPence === null ? '' : (value.unitTargetPence / 100).toFixed(2),
    spaceCount: value.confirmedSpaceCount === null ? '' : String(value.confirmedSpaceCount),
    page: value.page,
    layout: value.layout,
  };
}

function validatePage(raw) {
  const page = record(raw);
  const limits = {
    title: 100,
    intro: 400,
    heroAlt: 240,
    heroCaption: 240,
    currentAlt: 240,
    materialsTitle: 120,
    materialsIntro: 500,
  };
  for (const [key, limit] of Object.entries(limits)) {
    if (page[key] === undefined) continue;
    if (typeof page[key] !== 'string' || page[key].trim().length > limit)
      throw new Error(
        `Keep ${key.replace(/([A-Z])/g, ' $1').toLowerCase()} within ${limit} characters.`,
      );
  }
  if (page.title !== undefined && !page.title.trim()) throw new Error('Enter a page title.');
  for (const key of ['heroImage', 'currentImage']) {
    if (page[key] !== undefined && !isPrayerSpaceImageUrl(page[key]))
      throw new Error('Choose an uploaded website image or restore the original image.');
  }
  for (const key of PRAYER_SPACE_MATERIAL_KEYS) {
    const detail = record(record(page.details)[key]);
    for (const [field, limit] of [
      ['title', 100],
      ['body', 1000],
    ]) {
      if (detail[field] === undefined) continue;
      if (typeof detail[field] !== 'string' || detail[field].trim().length > limit)
        throw new Error(`Keep the ${key} ${field} within ${limit} characters.`);
    }
    if (detail.image && !isPrayerSpaceImageUrl(detail.image))
      throw new Error(`Choose an uploaded image for ${key}.`);
  }
  return readPage(page);
}

// Invalid input is rejected on save rather than silently replacing a measured
// position, approved amount or existing photo with a default.
export function validatePrayerSpaceDraft(draft) {
  const slug = typeof draft?.campaignSlug === 'string' ? draft.campaignSlug.trim() : '';
  if (slug && !validSlug(slug)) throw new Error('Choose a valid published campaign.');
  const unit = String(draft?.unitAmount ?? '').trim();
  let unitTargetPence = null;
  if (unit) {
    if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(unit))
      throw new Error('Enter the approved amount in pounds with up to two decimal places.');
    const [whole, fraction = ''] = unit.split('.');
    unitTargetPence = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    if (optionalInteger(unitTargetPence, MAX_UNIT_PENCE) === null)
      throw new Error('Enter an approved amount between £0.01 and £1,000,000, or leave it blank.');
  }
  const count = String(draft?.spaceCount ?? '').trim();
  if (
    count &&
    (!/^\d{1,5}$/.test(count) || optionalInteger(Number(count), MAX_SPACE_COUNT) === null)
  )
    throw new Error(
      'Enter a confirmed whole number of spaces from 1 to 10,000, or leave it blank.',
    );
  const layoutResult = validatePrayerLayoutOptions(draft?.layout ?? normalisePrayerLayoutOptions());
  if (!layoutResult.valid) {
    const first = Object.values(layoutResult.errors)[0];
    throw new Error(first || 'Check the hall layout measurements.');
  }
  return {
    version: 2,
    homeEnabled: draft?.homeEnabled === true,
    landingEnabled: draft?.landingEnabled === true,
    campaignSlug: slug,
    unitTargetPence,
    confirmedSpaceCount: count ? Number(count) : null,
    page: validatePage(draft?.page),
    layout: layoutResult.value,
  };
}
