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
  const staff = accountInGroup(auth.profile, 'staff');
  const volunteer = accountInGroup(auth.profile, 'volunteers');
  const committee = accountInGroup(auth.profile, 'committee');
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
        title: 'Staff Hub',
        description: 'Your assigned work and authorised office or teaching tools.',
        tools: [
          teacher && learningEnabled && learningTool(true),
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
    (learning || accountInGroup(auth.profile, 'madrasah')) &&
      available('madrasah') && {
        id: 'madrasah',
        title: 'Madrasah Hub',
        description: 'Information for families and tools for authorised teachers.',
        tools: [
          learning && learningTool(teacher),
          tool(
            'Madrasah information',
            '/madrassah',
            'Find public admissions and class information.',
          ),
        ].filter(Boolean),
      },
  ].filter(Boolean);
}
