const QUICK_ACTIONS = [
  {
    id: 'pages',
    permission: 'content',
    title: 'Create a page',
    detail: 'Add text, photos and forms.',
    href: '/admin?section=content&view=add',
  },
  {
    id: 'forms',
    permission: 'forms',
    title: 'Forms & responses',
    detail: 'Edit questions. Review replies.',
    href: '/admin?section=forms',
  },
  {
    id: 'classes',
    permission: 'content',
    title: 'Courses & classes',
    detail: 'Class details and registration.',
    href: '/admin?section=content&view=pages',
  },
  {
    id: 'people',
    permission: 'users',
    title: 'Pending account requests',
    detail: 'Review sign-ups before creating accounts.',
    href: '/admin?section=users&view=requests',
  },
  {
    id: 'ramadan',
    permission: 'ramadan',
    title: 'Ramadan bookings',
    detail: 'Iftar, Suhoor and Daily Giving.',
    href: '/admin?section=ramadan&view=bookings',
  },
  {
    id: 'finance',
    permission: 'finance',
    title: 'Invoices & payments',
    detail: 'Invoices and payment records.',
    href: '/admin?section=finance',
  },
  {
    id: 'prayer',
    permission: 'prayer_times',
    title: 'Salah times',
    detail: 'Timetable, Jummah and downloads.',
    href: '/admin?section=prayer',
  },
];

export function availableQuickActions(can) {
  if (typeof can !== 'function') return [];
  return QUICK_ACTIONS.filter((action) => can(action.permission)).map((action) => ({ ...action }));
}

const MANAGEMENT_SHORTCUTS = [
  {
    section: 'users',
    permission: 'users',
    title: 'Accounts',
    detail: 'People, account requests and access.',
    options: { view: 'accounts', group: 'all' },
    links: [
      { title: 'Pending requests', options: { view: 'requests' } },
      { title: 'Staff', options: { view: 'accounts', group: 'staff' } },
      { title: 'Volunteers', options: { view: 'accounts', group: 'volunteers' } },
      { title: 'Madrasah', options: { view: 'accounts', group: 'madrasah' } },
      { title: 'Committee', options: { view: 'accounts', group: 'committee' } },
      { title: 'Members', options: { view: 'accounts', group: 'members' } },
    ],
  },
  {
    section: 'ramadan',
    permission: 'ramadan',
    title: 'Ramadan bookings',
    detail: 'Iftar and Suhoor sponsorships, with Daily Giving.',
    options: { view: 'bookings' },
    links: [
      { title: 'Meal bookings', options: { view: 'bookings' } },
      { title: 'Programme', options: { view: 'programme' } },
      { title: 'Season setup', options: { view: 'setup' } },
    ],
  },
];

/** Direct links remain useful even when a queue is empty or its count is unavailable. */
export function availableManagementShortcuts(can) {
  if (typeof can !== 'function') return [];
  return MANAGEMENT_SHORTCUTS.filter((item) => can(item.permission)).map((item) => ({
    ...item,
    options: { ...item.options },
    links: item.links.map((link) => ({ ...link, options: { ...link.options } })),
  }));
}
