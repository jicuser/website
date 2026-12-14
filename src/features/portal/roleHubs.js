import { accountInGroup } from '../access/accountGroups.js';
import { canViewAccountFeature, canViewAccountSection } from '../access/accountExperience.js';

const admin = (auth, key) => auth.isAdmin === true && auth.can?.(key) === true;
const tool = (title, href, description) => ({ title, href, description });
const learningTool = (teacher) =>
  tool(
    teacher ? 'My classes & teaching' : 'Classes & family learning',
    '/portal?tab=learning',
    teacher
      ? 'Open assigned classes, attendance and resources.'
      : 'Open your linked learning area.',
  );

/** Hubs arrange existing views. Their labels and switches never grant data access. */
export function roleHubs(auth, { learningEnabled = false, workspaceEnabled = false } = {}) {
  if (!auth?.user?.id || auth.profile?.is_active !== true || auth.accountAccess?.ready !== true)
    return [];
  const access = auth.accountAccess;
  // The owner may preview the navigation of unassigned roles. A preview is not
  // an actual role assignment and must never bypass protected routes or RLS.
  const ownerPreview = auth.isOwner === true && auth.profile?.is_owner === true;
  const staffRole = accountInGroup(auth.profile, 'staff');
  const volunteerRole = accountInGroup(auth.profile, 'volunteers');
  const committeeRole = accountInGroup(auth.profile, 'committee');
  const staff = staffRole || ownerPreview;
  const volunteer = volunteerRole || ownerPreview;
  const committee = committeeRole || ownerPreview;
  const teacher = access.can_teach === true;
  const pupilOrGuardian = access.student_links?.length > 0;
  const learning =
    learningEnabled && (teacher || pupilOrGuardian) && canViewAccountSection(auth, 'learning');
  const available = (id) => canViewAccountFeature(auth, `hubs.${id}`);
  const work = [
    workspaceEnabled &&
      canViewAccountFeature(auth, 'work.tasks') &&
      tool('Assigned actions', '/portal?tab=tasks', 'See the work assigned to you.'),
    workspaceEnabled &&
      canViewAccountFeature(auth, 'work.updates') &&
      tool('Updates', '/portal?tab=notifications', 'Read your account notifications.'),
  ].filter(Boolean);
  const roles = auth.profile.staff_kinds || [];
  const trusteeRole = roles.includes('trustee');
  const madrasahRole = learning || accountInGroup(auth.profile, 'madrasah');
  const labels = [
    ['secretary', 'Secretary'],
    ['treasurer', 'Treasurer'],
    ['trustee', 'Trustee'],
  ]
    .filter(([kind]) => roles.includes(kind))
    .map(([, label]) => label);
  return [
    {
      id: 'member',
      title: 'Member Hub',
      description: 'Personal plans, family and your own records.',
      tools: [],
    },
    (staff || teacher) &&
      available('staff') && {
        id: 'staff',
        preview: ownerPreview && !staffRole && !teacher,
        title: 'Staff Hub',
        description: 'Your assigned work and authorised office or teaching tools.',
        tools: [
          teacher && learning && learningTool(true),
          admin(auth, 'forms') &&
            tool('Forms inbox', '/admin?section=forms', 'Review public enquiries and responses.'),
          admin(auth, 'events') &&
            tool('Events', '/admin?section=events', 'Manage published events.'),
          admin(auth, 'content') &&
            tool('Website pages', '/admin?section=content', 'Edit and publish website pages.'),
          ...work,
        ].filter(Boolean),
      },
    volunteer &&
      available('volunteer') && {
        id: 'volunteer',
        preview: ownerPreview && !volunteerRole,
        title: 'Volunteer Hub',
        description: 'Your volunteer actions and ways to help.',
        tools: [
          ...work,
          tool(
            'Volunteer opportunities',
            '/get-involved/volunteer',
            'See public ways to help at JIC.',
          ),
        ],
      },
    committee &&
      available('committee') && {
        id: 'committee',
        preview: ownerPreview && !committeeRole,
        title: 'Committee Hub',
        description: labels.join(' · '),
        tools: [
          admin(auth, 'finance') &&
            tool('Finance', '/admin?section=finance', 'Open the finance tools you can use.'),
          admin(auth, 'users') &&
            tool(
              'People & accounts',
              '/admin?section=users',
              'Manage accounts within your permissions.',
            ),
          admin(auth, 'audit') &&
            tool(
              'Audit history',
              '/admin?section=audit',
              'Review recorded administrative actions.',
            ),
          ...work,
        ].filter(Boolean),
      },
    (trusteeRole || ownerPreview) &&
      available('trustee') && {
        id: 'trustee',
        title: 'Trustee Hub',
        preview: ownerPreview && !trusteeRole,
        description: 'Trustee oversight and governance tools available to your account.',
        tools: [
          admin(auth, 'finance') &&
            tool('Financial oversight', '/admin?section=finance', 'Open financial reports you are permitted to read.'),
          admin(auth, 'audit') &&
            tool('Audit history', '/admin?section=audit', 'Review authorised changes and decisions.'),
          admin(auth, 'team') &&
            tool('Trustee & team profiles', '/admin?section=team', 'Manage published team information if permitted.'),
          ...work,
        ].filter(Boolean),
      },
    (madrasahRole || ownerPreview) &&
      available('madrasah') && {
        id: 'madrasah',
        preview: ownerPreview && !madrasahRole,
        title: 'Madrasah Hub',
        description: 'Information for families and tools for authorised teachers.',
        tools: [
          learning && learningTool(teacher),
          learning && pupilOrGuardian && tool('Parent & pupil records', '/portal?tab=family',
            'View verified linked pupils, attendance, classes, progress, materials and meeting requests.'),
          tool(
            'Madrasah information',
            '/madrassah',
            'Find public admissions and class information.',
          ),
          tool('Request a family connection', '/account/request?mode=family',
            'Ask the office to verify a family or pupil link. No public people search.'),
          tool('Request additional access', '/account/request?mode=access',
            'Ask the team about teaching or other madrasah access without granting it automatically.'),
        ].filter(Boolean),
      },
    auth.isAdmin === true &&
      available('website_admin') && {
        id: 'website_admin',
        title: 'Website Admin',
        description: 'Only the JIC administration tools your account is authorised to use.',
        tools: [
          tool('Administration overview', '/admin', 'Open your authorised administration dashboard.'),
          admin(auth, 'users') &&
            tool('People & accounts', '/admin?section=users', 'Account requests and permission management.'),
          admin(auth, 'content') &&
            tool('Website & content', '/admin?section=content', 'Edit and publish authorised content.'),
          admin(auth, 'prayer_times') &&
            tool('Prayer times', '/admin?section=prayer', 'Maintain published salah times.'),
          admin(auth, 'finance') &&
            tool('Finance', '/admin?section=finance', 'View authorised finance tools.'),
          admin(auth, 'audit') &&
            tool('Audit', '/admin?section=audit', 'Review administrative change history.'),
        ].filter(Boolean),
      },
  ].filter(Boolean);
}
