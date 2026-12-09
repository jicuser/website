export const MEMBER_KINDS = [
  ['member', 'Member'],
  ['parent_guardian', 'Parent or guardian'],
  ['student', 'Student'],
  ['volunteer', 'Volunteer'],
];
export const ACCOUNT_CSV_COLUMNS = [
  'account_id',
  'version',
  'display_name',
  'member_kind',
  'email_read_only',
  'status_read_only',
];
const uuid = (value) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const unsafeExcel = (value) => /^[\s]*[=+@-]/.test(value) || /^[\t\r\n]/.test(value);
const encodeCell = (value) => {
  const text = String(value ?? '');
  const escaped = unsafeExcel(text) || text.startsWith("'") ? `'${text}` : text;
  return `"${escaped.replaceAll('"', '""')}"`;
};
const decodeCell = (value) =>
  value.startsWith("'") && (value[1] === "'" || unsafeExcel(value.slice(1)))
    ? value.slice(1)
    : value;

export function accountRosterCsv(rows) {
  return (
    '\ufeff' +
    [
      ACCOUNT_CSV_COLUMNS,
      ...rows.map((row) => [
        row.id,
        row.roster_version,
        row.display_name || '',
        row.member_kind || 'member',
        row.email || '',
        row.is_active ? 'enabled' : 'disabled',
      ]),
    ]
      .map((row) => row.map(encodeCell).join(','))
      .join('\r\n')
  );
}

function csvRows(source) {
  const text = source.replace(/^\ufeff/, '');
  const rows = [];
  let row = [],
    value = '',
    quoted = false,
    afterQuote = false;
  const finish = () => {
    row.push(value);
    value = '';
    afterQuote = false;
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        value += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
        afterQuote = true;
      } else value += char;
    } else if (char === ',' || char === '\r' || char === '\n') {
      finish();
      if (char !== ',') {
        if (row.some((cell) => cell.trim())) rows.push(row);
        row = [];
        if (char === '\r' && text[i + 1] === '\n') i++;
      }
    } else if (char === '"') {
      if (value || afterQuote)
        throw new Error('A CSV quote is misplaced. Save a fresh CSV UTF-8 file.');
      quoted = true;
    } else if (afterQuote) {
      if (char !== ' ' && char !== '\t')
        throw new Error('Unexpected text after a quoted CSV cell.');
    } else value += char;
  }
  if (quoted) throw new Error('A quoted CSV cell is not closed.');
  finish();
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}

export function parseAccountRosterCsv(source) {
  if (typeof source !== 'string' || source.length > 2097152)
    throw new Error('Choose a CSV file no larger than 2 MB.');
  const parsed = csvRows(source);
  if (parsed.length < 2) throw new Error('The CSV needs its header and at least one account.');
  const headers = parsed.shift().map((cell) => cell.trim().toLowerCase());
  if (
    headers.length !== ACCOUNT_CSV_COLUMNS.length ||
    new Set(headers).size !== headers.length ||
    ACCOUNT_CSV_COLUMNS.some((column) => !headers.includes(column))
  )
    throw new Error(`Keep exactly these columns: ${ACCOUNT_CSV_COLUMNS.join(', ')}.`);
  if (parsed.length > 1000)
    throw new Error(
      'Preview up to 1000 accounts at a time. Remove other rows from the file; their accounts will stay unchanged.',
    );
  const seen = new Set();
  return parsed.map((cells, index) => {
    const line = index + 2;
    if (cells.length !== headers.length)
      throw new Error(`Row ${line}: the number of cells does not match the header.`);
    const row = Object.fromEntries(headers.map((key, cell) => [key, decodeCell(cells[cell])]));
    row.account_id = row.account_id.trim().toLowerCase();
    if (!uuid(row.account_id) || seen.has(row.account_id))
      throw new Error(`Row ${line}: keep one existing account ID per row.`);
    seen.add(row.account_id);
    if (!/^[1-9]\d{0,8}$/.test(row.version.trim()))
      throw new Error(`Row ${line}: keep the exported version number.`);
    row.version = Number(row.version);
    row.display_name = row.display_name.trim();
    row.member_kind = row.member_kind.trim();
    if (
      row.display_name.length > 120 ||
      [...row.display_name].some(
        (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
      )
    )
      throw new Error(`Row ${line}: use a name of up to 120 characters on one line.`);
    if (!MEMBER_KINDS.some(([kind]) => kind === row.member_kind))
      throw new Error(
        `Row ${line}: member_kind must be member, parent_guardian, student or volunteer.`,
      );
    if (!['enabled', 'disabled'].includes(row.status_read_only))
      throw new Error(`Row ${line}: keep the exported read-only account status.`);
    return row;
  });
}

export function previewAccountRosterChanges(imported, current) {
  const accounts = new Map(current.map((row) => [row.id, row]));
  const updates = [],
    unchanged = [];
  for (const row of imported) {
    const existing = accounts.get(row.account_id);
    if (!existing)
      throw new Error(
        `Account ${row.account_id} is not in the current roster. Import only existing accounts.`,
      );
    if (row.version !== existing.roster_version)
      throw new Error(
        `${existing.display_name || row.account_id} changed since export. Download the current accounts again.`,
      );
    if (
      row.email_read_only !== (existing.email || '') ||
      row.status_read_only !== (existing.is_active ? 'enabled' : 'disabled')
    )
      throw new Error(
        `${existing.display_name || row.account_id}: email and account status are read-only. Keep their exported values.`,
      );
    if (
      row.display_name === (existing.display_name || '') &&
      row.member_kind === existing.member_kind
    ) {
      unchanged.push(row.account_id);
      continue;
    }
    if (!row.display_name)
      throw new Error(`${row.account_id}: enter a name before updating this account.`);
    updates.push({
      id: existing.id,
      version: existing.roster_version,
      display_name: row.display_name,
      member_kind: row.member_kind,
      before: { display_name: existing.display_name || '', member_kind: existing.member_kind },
      email: existing.email || '',
    });
  }
  return {
    updates,
    unchangedCount: unchanged.length,
    untouchedCount: current.length - imported.length,
  };
}

export const rosterUpdatePayload = (updates) =>
  updates.map(({ id, version, display_name, member_kind }) => ({
    id,
    version,
    display_name,
    member_kind,
  }));

/** A person edit can follow an access save, but must not replace newer member details. */
export function prepareAccountDetailUpdate(draft, baseline, current) {
  if (!draft?.id || baseline?.id !== draft.id || current?.id !== draft.id)
    throw new Error('This account could not be checked. Reopen it before saving.');
  if (
    (current.display_name || '') !== (baseline.display_name || '') ||
    current.member_kind !== baseline.member_kind
  )
    throw new Error(
      'These member details changed while you were editing. Cancel your changes and reopen the account to review the latest details.',
    );
  if (!Number.isSafeInteger(current.roster_version) || current.roster_version < 1)
    throw new Error('This account version could not be checked. Reopen it before saving.');
  return rosterUpdatePayload([{ ...draft, version: current.roster_version }])[0];
}
