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

export const ACCOUNT_AFFILIATIONS = [['member','Member'],['staff','Staff'],['volunteer','Volunteer'],['committee','Committee / trustee'],['madrasah','Madrasah'],['teacher','Teacher'],['student','Student'],['parent','Parent / guardian'],['vip','VIP member'],['other','Other']];
export const IDENTITY_DIRECTORY_GROUPS = [
  {id:'teachers',label:'Teachers'}, {id:'students',label:'Students'}, {id:'parents',label:'Parents'}, {id:'vip',label:'VIP members'},
];
/** Directory annotations never flow into roleHubs or staff authorization. */
export function directoryAccountInGroup(account,group){
  if(!account)return false;
  const affiliations=Array.isArray(account.affiliations)?account.affiliations:null;
  const mapped={staff:'staff',volunteers:'volunteer',madrasah:'madrasah',committee:'committee',members:'member',teachers:'teacher',students:'student',parents:'parent',vip:'vip'};
  const roles=account.staff_kinds||[];
  if(group==='teachers')return roles.includes('teacher')||Boolean(affiliations?.includes('teacher'));
  if(group==='students')return account.member_kind==='student'||Boolean(affiliations?.includes('student'));
  if(group==='parents')return account.member_kind==='parent_guardian'||Boolean(affiliations?.includes('parent'));
  if(group==='vip')return Boolean(affiliations?.includes('vip'));
  if(group==='madrasah'&&affiliations!==null)return affiliations.includes('madrasah');
  return accountInGroup(account,group)||Boolean(affiliations?.includes(mapped[group]));
}
