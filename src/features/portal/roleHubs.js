import { accountInGroup } from '../access/accountGroups.js';
import { canManageAccount, hasAdminAccess, hasPermission } from '../../../supabase/functions/_shared/access.js';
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
export function roleHubs(auth, { learningEnabled = false, workspaceEnabled = false, connected = {}, learningOperations = {} } = {}) {
  if (!auth?.user?.id || auth.profile?.is_active !== true || auth.accountAccess?.ready !== true ||
      auth.accountAccess.loading || auth.accountAccess.error)
    return [];
  const access = auth.accountAccess;
  const staff = accountInGroup(auth.profile, 'staff');
  const volunteer = accountInGroup(auth.profile, 'volunteers');
  const committee = accountInGroup(auth.profile, 'committee');
  const teacher = access.can_teach === true;
  const links = Array.isArray(access.student_links) ? access.student_links : [];
  const student = links.some(({ kind }) => kind === 'student');
  const guardian = links.some(({ kind }) => kind === 'guardian' || kind === 'primary_guardian');
  const pupilOrGuardian = links.length > 0;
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
          admin(auth, 'prayer_times') && tool('Prayer times', '/admin?section=prayer', 'Manage published timetables.'),
          admin(auth, 'tv') && tool('TV displays', '/admin?section=tv', 'Manage connected screens and layouts.'),
          connected.attendance && tool('My attendance','/portal?tab=attendance','Check in for assigned shifts.'),
          connected.attendance_admin && auth.isOwner && tool('Manage attendance','/portal?tab=attendance-admin','Manage shifts and Fajr scanners.'),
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
          connected.attendance && tool('My attendance','/portal?tab=attendance','Check in for assigned shifts.'),
          connected.fajr_scanner && tool('Fajr scanner','/portal?tab=fajr-scanner','Check in only for your assigned club morning.'),
          tool(
            'Volunteer opportunities',
            '/get-involved/volunteer',
            'See public ways to help at JIC.',
          ),
        ].filter(Boolean),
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
        title: 'Learning Hub',
        description: 'Courses, classes and family learning, including Madrasah where applicable.',
        tools: [
          learning && learningTool(teacher),
          tool(
            'Madrasah information',
            '/madrassah',
            'Find public admissions and class information.',
          ),
        ].filter(Boolean),
      },
    teacher && learningEnabled && available('staff') && available('teacher') && {
      id: 'teacher',
      title: 'Teacher Hub',
      description: 'Your assigned classes, registers and teaching resources.',
      tools: [learningTool(true), learningOperations.teacher_qr && tool('Class QR', '/portal?tab=class-checkin', 'Open attendance for your assigned classes.'), connected.attendance && tool('My attendance','/portal?tab=attendance','Check in for teaching shifts.')].filter(Boolean),
    },
    student && learning && available('madrasah') && available('student') && {
      id: 'student',
      title: 'Student Hub',
      description: 'Your own courses and learning records.',
      tools: [tool('My learning', '/portal?tab=learning', 'Classes, lessons, attendance and resources.'),
        learningOperations.student_qr && tool('Class check-in', '/portal?tab=class-checkin', 'Confirm your own lesson attendance.'),
        canViewAccountFeature(auth, 'finance.invoices') && tool('Fees & receipts', '/account/invoices', 'Your own payment records.')].filter(Boolean),
    },
    guardian && learning && available('madrasah') && available('parent') && {
      id: 'parent',
      title: 'Parent Hub',
      description: 'Learning records for your linked children.',
      tools: [tool('My family', '/portal?tab=family', 'Linked learners and their permitted records.'),
        canViewAccountFeature(auth, 'finance.invoices') && tool('Fees & receipts', '/portal?tab=fees', 'Authorised learning fees.')].filter(Boolean),
    },
    available('staff') && available('website') && ['content', 'announcements', 'livestream'].some((key) => admin(auth, key)) && {
      id: 'website',
      title: 'Website Hub',
      description: 'Your authorised public website and publishing tools.',
      tools: [
        admin(auth, 'content') && tool('Website pages', '/admin?section=content', 'Edit permitted website pages.'),
        admin(auth, 'content') && tool('Website menus', '/admin?section=menus', 'Manage navigation.'),
        admin(auth, 'announcements') && tool('Notices', '/admin?section=announcements', 'Publish notices.'),
        admin(auth, 'livestream') && tool('Live broadcasts', '/admin?section=livestream', 'Manage the website stream.'),
      ].filter(Boolean),
    },
    learningEnabled && auth.isOwner !== true && available('staff') && available('learning_management') && Array.isArray(learningOperations.departments) && learningOperations.departments.length > 0 && {
      id: 'department-management',
      title: learningOperations.departments.length === 1 && learningOperations.departments[0] === 'madrassah' ? 'Madrasah Management' : 'Department Management',
      description: 'Your authorised departments, classes and teachers.',
      tools: [tool('Manage classes & teachers', '/portal?tab=department-management', 'Edit courses and existing teacher assignments.'), learningTool(true), learningOperations.teacher_qr && tool('Class QR', '/portal?tab=class-checkin', 'Open classroom attendance.')].filter(Boolean),
    },
    auth.isOwner === true && learningEnabled && available('staff') && available('learning_management') && {
      id: 'learning-management',
      title: 'Learning Management',
      description: 'Centre-wide classes and admissions.',
      tools: [
        tool('Manage courses and classes', '/portal?tab=manage', 'Manage existing learning records.'),
        tool('Admissions', '/portal?tab=admissions', 'Review applications and enrolments.'),
        learningOperations.departments?.length > 0 && tool('Department overview', '/portal?tab=department-management', 'Review and manage departmental classes.'),
      ].filter(Boolean),
    },
  ].filter(Boolean);
}

/** Read-only navigation preview from an authorised account-settings snapshot.
 * No credentials, target session, private records or destination links are returned. */
export function previewAccountHubs(actor, account, snapshot, { workspaceEnabled = false } = {}) {
  if (actor?.is_owner !== true || !account?.id || !canManageAccount(actor, account) || !snapshot)
    return [];
  const access = { ...snapshot, ready: true };
  const auth = {
    user: { id: account.id }, profile: account, accountAccess: access,
    isAdmin: hasAdminAccess(account), isOwner: account.is_owner === true,
    can: (key) => hasPermission(account, key),
  };
  return roleHubs(auth, {
    learningEnabled: access.can_teach === true || (Array.isArray(access.student_links) && access.student_links.length > 0),
    workspaceEnabled,
  }).map(({ id, title, description, tools }) => ({
    id, title, description, tools: tools.map(({ title }) => title),
  }));
}
