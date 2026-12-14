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

// Independent associations are review information, not grants or persisted profile claims.
export const REQUEST_ASSOCIATIONS = [
  ['member', 'Member'],
  ['volunteer', 'Volunteer'],
  ['staff', 'Staff'],
  ['committee', 'Committee / trustee'],
  ['teacher', 'Teacher'],
  ['student', 'Student'],
  ['parent', 'Parent / guardian'],
  ['madrasah', 'Madrasah'],
  ['new', 'New to JIC'],
];

export const REQUEST_AGE_GROUPS = [
  ['under18', 'Under 18'],
  ['adult', '18 or over'],
];

export const REQUEST_GENDERS = [
  ['male', 'Male'],
  ['female', 'Female'],
  ['prefer_not_to_say', 'Prefer not to say'],
];

/** Keep structured intake in the existing private request message until a schema migration is approved. */
export function connectedAccountRequestPayload(input) {
  const payload = genericAccountRequestPayload(input);
  const associations = input.associations ?? [];
  if (!Array.isArray(associations) || associations.length > REQUEST_ASSOCIATIONS.length ||
      associations.some((id) => !REQUEST_ASSOCIATIONS.some(([key]) => key === id)))
    throw new Error('Choose valid connections to JIC.');
  const label = (catalogue, value) => catalogue.find(([id]) => id === value)?.[1] || '';
  const phone = input.phone == null ? '' : input.phone;
  if (typeof phone !== 'string' || (phone.trim() && (
      !/^\+?[0-9 ()-]{7,24}$/.test(phone.trim()) ||
      phone.replace(/\D/g, '').length < 7 ||
      phone.replace(/\D/g, '').length > 15
    )))
    throw new Error('Enter a valid contact number or leave it blank.');
  const age = input.age_group || '';
  const gender = input.gender || '';
  if ((age && !label(REQUEST_AGE_GROUPS, age)) || (gender && !label(REQUEST_GENDERS, gender)))
    throw new Error('Choose valid optional personal details.');
  const connections = REQUEST_ASSOCIATIONS.filter(([id]) => associations.includes(id)).map(([, name]) => name);
  const message = [
    connections.length ? 'Connection to JIC: ' + connections.join(', ') : '',
    age ? 'Age group: ' + label(REQUEST_AGE_GROUPS, age) : '',
    gender ? 'Gender: ' + label(REQUEST_GENDERS, gender) : '',
    phone.trim() ? 'Contact number: ' + phone.trim() : '',
    payload.message,
  ].filter(Boolean).join('\n');
  return genericAccountRequestPayload({ ...payload, message });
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
