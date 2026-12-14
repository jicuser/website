import { FAJR_CLUB_NAME } from '../fajr-club/model.js';

/** Account views narrow existing data access; they never grant staff permissions. */
export const ACCOUNT_SECTIONS = [
  {
    id: 'personal',
    label: 'Personal plans',
    description: 'Private progress saved by this person.',
    features: [
      { key: 'personal.quran', label: 'Qur’an reading' },
      { key: 'personal.fajr', label: `${FAJR_CLUB_NAME} progress` },
      { key: 'personal.qada', label: 'Qada tracker' },
      { key: 'personal.activities', label: 'My activities and fundraisers' },
    ],
  },
  {
    id: 'learning',
    label: 'Madrasah and learning',
    description: 'Only classes and pupils already linked to this account.',
    features: [
      { key: 'learning.classes', label: 'Classes and timetable' },
      { key: 'learning.attendance', label: 'Attendance' },
      { key: 'learning.records', label: 'Progress, plans and assessments' },
      { key: 'learning.meetings', label: 'Teacher meetings' },
      { key: 'learning.resources', label: 'Resources and student work' },
    ],
  },
  {
    id: 'forms',
    label: 'Forms and replies',
    description: 'Requests submitted by this person.',
    features: [{ key: 'forms.submissions', label: 'My requests and replies' }],
  },
  {
    id: 'finance',
    label: 'Invoices and fees',
    description: 'This person’s own invoices, fees and receipts.',
    features: [{ key: 'finance.invoices', label: 'Invoices, fees and receipts' }],
  },
  {
    id: 'certificates',
    label: 'Certificates',
    description: 'Certificates issued to this person.',
    features: [{ key: 'certificates.issued', label: 'My certificates' }],
  },
  {
    id: 'work',
    label: 'Tasks and updates',
    description: 'Assigned work and account notifications.',
    features: [
      { key: 'work.tasks', label: 'Assigned tasks' },
      { key: 'work.updates', label: 'Updates and notifications' },
    ],
  },
  {
    id: 'hubs',
    label: 'Role hubs',
    description:
      'Show an eligible role hub. This does not give the account new tools or permissions.',
    features: [
      { key: 'hubs.staff', label: 'Staff Hub' },
      { key: 'hubs.volunteer', label: 'Volunteer Hub' },
      { key: 'hubs.committee', label: 'Committee Hub' },
      { key: 'hubs.madrasah', label: 'Madrasah Hub' },
      { key: 'hubs.trustee', label: 'Trustee Hub' },
      { key: 'hubs.website_admin', label: 'Website Admin Hub' },
    ],
  },
];

export const ACCOUNT_FEATURE_KEYS = ACCOUNT_SECTIONS.flatMap((section) => [
  section.id,
  ...section.features.map((feature) => feature.key),
]);
const known = new Set(ACCOUNT_FEATURE_KEYS);

/** Missing overrides preserve the existing permission-checked account experience. */
export function accountFeatureEnabled(features, key) {
  if (!known.has(key)) return false;
  const settings =
    features && typeof features === 'object' && !Array.isArray(features) ? features : {};
  const group = key.split('.')[0];
  return settings[group] !== false && settings[key] !== false;
}

export function accountSectionEnabled(features, section) {
  const entry = ACCOUNT_SECTIONS.find((item) => item.id === section);
  return Boolean(
    entry &&
    accountFeatureEnabled(features, section) &&
    entry.features.some(({ key }) => accountFeatureEnabled(features, key)),
  );
}

export function validAccountFeatures(value) {
  return Boolean(
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.entries(value).every(([key, enabled]) => known.has(key) && typeof enabled === 'boolean'),
  );
}
