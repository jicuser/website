// A request describes what somebody needs. It never grants roles or permissions.
export const ACCOUNT_REQUEST_ROLES = [
  ['member', 'Community member'],
  ['parent_guardian', 'Parent or guardian'],
  ['student', 'Student'],
  ['teacher', 'Teacher'],
  ['volunteer', 'Volunteer'],
  ['imam', 'Imam or religious lead'],
  ['office', 'Office or centre team'],
  ['treasurer', 'Treasurer'],
  ['secretary', 'Secretary'],
  ['trustee', 'Trustee'],
  ['safeguarding_lead', 'Safeguarding lead'],
];

export const ACCOUNT_REQUEST_FEATURES = [
  ['family_updates', 'Family updates'],
  ['learning', 'Learning and personal plans'],
  ['teacher_tools', 'Teacher tools'],
  ['forms', 'Forms and registrations'],
  ['community', 'Community activities'],
  ['finance', 'Finance tools'],
  ['fundraising', 'Fundraising tools'],
  ['staff', 'Staff or volunteer tools'],
];

/** @param {Record<string, unknown>} input */
export function accountRequestPayload(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('Please complete the form.');
  const display_name = typeof input.display_name === 'string' ? input.display_name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const requested_role = input.requested_role;
  const requested_features = input.requested_features ?? [];
  const message = typeof input.message === 'string' ? input.message.trim() : '';
  if (
    display_name.length < 2 ||
    display_name.length > 120 ||
    /[\u0000-\u001f\u007f]/.test(display_name)
  )
    throw new Error('Enter your name using 2–120 characters.');
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new Error('Enter a valid email address.');
  if (!ACCOUNT_REQUEST_ROLES.some(([id]) => id === requested_role))
    throw new Error('Choose how you are connected to JIC.');
  if (
    !Array.isArray(requested_features) ||
    requested_features.length > 8 ||
    requested_features.some((value) => !ACCOUNT_REQUEST_FEATURES.some(([id]) => id === value))
  )
    throw new Error('Choose the access you need from the available options.');
  if (input.message != null && typeof input.message !== 'string')
    throw new Error('Enter a short message.');
  if (message.length > 2000) throw new Error('Please keep the message under 2,000 characters.');
  if (input.consent !== true)
    throw new Error('Please confirm that JIC can contact you about this request.');
  return {
    display_name,
    email,
    requested_role,
    requested_features: [...new Set(requested_features)],
    message,
    consent: true,
    website: typeof input.website === 'string' ? input.website.slice(0, 200) : '',
  };
}

/**
 * The existing intake contract requires a neutral role value. It never classifies the person.
 * @param {Record<string, unknown>} input
 */
export function genericAccountRequestPayload(input) {
  return accountRequestPayload({ ...input, requested_role: 'member', requested_features: [] });
}

/** @param {{offset?: number, limit?: number}} [input] */
export function accountRequestPage(input = {}) {
  const offset = input.offset ?? 0;
  const limit = input.limit ?? 50;
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset > 100000 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    throw new Error('Choose a valid request page.');
  return { offset, limit };
}

export const ACCOUNT_ASSOCIATIONS = [
  ['member', 'Member'],
  ['parent_guardian', 'Parent or guardian'],
  ['student', 'Student'],
  ['teacher', 'Teacher'],
  ['staff', 'Staff'],
  ['volunteer', 'Volunteer'],
  ['committee', 'Committee member'],
  ['trustee', 'Trustee'],
];
export const ACCOUNT_AGE_BANDS = [
  ['child', 'Under 13'],
  ['teen', '13–17'],
  ['adult', '18 or older'],
];
export const ACCOUNT_GENDERS = [
  ['male', 'Male'],
  ['female', 'Female'],
  ['prefer_not', 'Prefer not to say'],
];

/** Advisory information for staff review only. No profile, role or permission is granted.
 * @param {Record<string, unknown>} input
 */
export function accountIntakePayload(input) {
  const body = accountRequestPayload({
    ...input, requested_role: 'member', requested_features: input.requested_features ?? [],
  });
  const purpose = input.purpose ?? 'new';
  if (!['new', 'access', 'family'].includes(String(purpose)))
    throw new Error('Choose a request type.');
  const label = (value, options) => {
    if (value == null || value === '') return '';
    const match = options.find(([id]) => id === value);
    if (!match) throw new Error('Choose an available profile option.');
    return match[1];
  };
  const associations = input.associations ?? [];
  if (!Array.isArray(associations) || associations.length > ACCOUNT_ASSOCIATIONS.length)
    throw new Error('Choose your connections to JIC.');
  const labels = [...new Set(associations)].map((id) => label(id, ACCOUNT_ASSOCIATIONS)).filter(Boolean);
  const age = label(input.age_band, ACCOUNT_AGE_BANDS);
  const gender = label(input.gender, ACCOUNT_GENDERS);
  const message = [
    purpose === 'access' ? 'Request: additional account access' : '',
    purpose === 'family' ? 'Request: family connection (requires verification)' : '',
    age ? 'Age group: ' + age : '',
    gender ? 'Gender: ' + gender : '',
    labels.length ? 'Connections to JIC (self-reported): ' + labels.join(', ') : '',
    body.message,
  ].filter(Boolean).join('\n');
  if (message.length > 2000) throw new Error('Please shorten your note to fit within 2,000 characters.');
  return { ...body, message };
}
