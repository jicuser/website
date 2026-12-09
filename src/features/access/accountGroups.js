/** Directory groups describe existing records; they never grant account permissions. */
export const ACCOUNT_GROUPS = [
  { id: 'all', label: 'All accounts', description: 'Every account you can view.' },
  {
    id: 'staff',
    label: 'Staff',
    description: 'Owners, staff roles and accounts with staff access.',
  },
  { id: 'volunteers', label: 'Volunteers', description: 'Volunteer member types and role labels.' },
  { id: 'madrasah', label: 'Madrasah', description: 'Teachers, students, parents and guardians.' },
  { id: 'committee', label: 'Committee', description: 'Trustees, secretaries and treasurers.' },
  { id: 'members', label: 'Members', description: 'Accounts recorded with the Member type.' },
];

export function accountGroup(value) {
  return ACCOUNT_GROUPS.find(({ id }) => id === value) || ACCOUNT_GROUPS[0];
}

export function accountInGroup(account, group = 'all') {
  if (!account) return false;
  const roles = Array.isArray(account.staff_kinds) ? account.staff_kinds : [];
  switch (group) {
    case 'all':
      return true;
    case 'staff':
      return Boolean(
        account.is_owner ||
        (Array.isArray(account.permissions) && account.permissions.length) ||
        roles.some((role) => role !== 'volunteer'),
      );
    case 'volunteers':
      return account.member_kind === 'volunteer' || roles.includes('volunteer');
    case 'madrasah':
      return (
        roles.includes('teacher') || ['student', 'parent_guardian'].includes(account.member_kind)
      );
    case 'committee':
      return roles.some((role) => ['trustee', 'secretary', 'treasurer'].includes(role));
    case 'members':
      return account.member_kind === 'member';
    default:
      return false;
  }
}

export function accountGroupCounts(accounts = []) {
  return Object.fromEntries(
    ACCOUNT_GROUPS.map(({ id }) => [
      id,
      accounts.filter((account) => accountInGroup(account, id)).length,
    ]),
  );
}

/** Join only role metadata; the private roster remains the source for member details. */
export function withAccountRoles(accounts = [], accessRows = []) {
  const roles = new Map(accessRows.map((account) => [account.id, account]));
  return accounts.map((account) => {
    const access = roles.get(account.id);
    return {
      ...account,
      permissions: Array.isArray(access?.permissions) ? access.permissions : [],
      staff_kinds: Array.isArray(access?.staff_kinds) ? access.staff_kinds : [],
    };
  });
}
