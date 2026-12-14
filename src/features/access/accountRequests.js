import { readSetupInvitation } from '../../lib/accountSetup.js';

const roles = {
  member: 'Member',
  parent_guardian: 'Parent or guardian',
  student: 'Student',
  teacher: 'Teacher',
  volunteer: 'Volunteer',
  imam: 'Imam or religious lead',
  office: 'Office or centre team',
  treasurer: 'Treasurer',
  secretary: 'Secretary',
  trustee: 'Trustee',
  safeguarding_lead: 'Safeguarding lead',
};

const features = {
  family_updates: 'Family updates',
  learning: 'Courses and learning',
  teacher_tools: 'Teacher tools',
  forms: 'Forms and registrations',
  community: 'Community events',
  finance: 'Invoices and finance',
  fundraising: 'Fundraising',
  staff: 'Staff or volunteer tools',
};

const normalise = (value) =>
  String(value || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();

export function accountRequestRole(value) {
  return Object.hasOwn(roles, value) ? roles[value] : 'Account access';
}

export function accountRequestFeatures(values) {
  return Array.isArray(values)
    ? [...new Set(values)]
        .filter((value) => Object.hasOwn(features, value))
        .map((value) => features[value])
    : [];
}

/** Search administrative request details only; never inferred permissions. */
export function matchesAccountRequest(request, search) {
  const words = normalise(search).split(/\s+/).filter(Boolean);
  const text = normalise(
    [
      request?.display_name,
      request?.email,
      accountRequestRole(request?.requested_role),
      ...accountRequestFeatures(request?.requested_features),
    ].join(' '),
  );
  return words.every((word) => text.includes(word));
}

export function accountRequestDate(value) {
  if (typeof value !== 'string' || !value.trim()) return 'Date unavailable';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/London',
  }).format(date);
}

/** Processing is already approved; a retry must reuse the server's recorded grants. */
export function accountRequestSetup(request, now = Date.now()) {
  if (request?.status !== 'approving') return null;
  const until =
    typeof request.processing_until === 'string' && request.processing_until.trim()
      ? Date.parse(request.processing_until)
      : Number.NaN;
  const validLease = Number.isFinite(until);
  return {
    canResume: request.processing_until === null || (validLease && until <= now),
    processingUntil: validLease ? until : null,
    access: {
      permissions: Array.isArray(request.requested_permissions)
        ? request.requested_permissions
        : [],
      staff_kinds: Array.isArray(request.approved_staff_kinds) ? request.approved_staff_kinds : [],
    },
  };
}

export function accountRequestLinkState(request, now = Date.now()) {
  if (request?.can_issue_setup_link !== true) return null;
  const until =
    typeof request.processing_until === 'string' && request.processing_until.trim()
      ? Date.parse(request.processing_until)
      : Number.NaN;
  const validLease = Number.isFinite(until);
  return {
    canGenerate: request.processing_until === null || (validLease && until <= now),
    processingUntil: validLease ? until : null,
  };
}

/** Reject credential responses for pre-existing accounts or a different recipient. */
export function privateAccountSetupResult(result, request) {
  if (result?.already_activated === true) return null;
  if (result?.created !== true || result?.delivery !== 'manual_link') return null;
  if (result.needs_setup === true && result.setup_link == null) return null;
  if (typeof result.setup_link !== 'string' || !result.setup_link)
    throw new Error('The setup link could not be displayed. Open Needs setup to try again.');
  const recipientEmail = String(result.recipient?.email || '')
    .trim()
    .toLowerCase();
  const expectedEmail = String(request?.email || '')
    .trim()
    .toLowerCase();
  let url;
  try {
    url = new URL(result.setup_link);
  } catch {
    throw new Error('The setup link could not be displayed. Open Needs setup to try again.');
  }
  const firstParty =
    url.origin === globalThis.location?.origin ||
    ['https://jicmasjid.org', 'https://www.jicmasjid.org'].includes(url.origin);
  if (
    !firstParty ||
    !recipientEmail ||
    recipientEmail !== expectedEmail ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.pathname !== '/admin/setup' ||
    url.search ||
    !readSetupInvitation(url.hash).token
  ) {
    throw new Error('The setup link could not be displayed. Open Needs setup to try again.');
  }
  return {
    url: url.href,
    recipient: {
      name: String(result.recipient?.name || request?.display_name || recipientEmail),
      email: recipientEmail,
    },
  };
}
