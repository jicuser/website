const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN = /^[0-9a-f]{32}$/;

export function readFajrCheckin(value, origin = 'https://jicmasjid.org') {
  try {
    const url = new URL(value, origin);
    if (url.origin !== new URL(origin).origin || url.pathname !== '/fajr-club') return null;
    const session = url.searchParams.get('checkin');
    const token = url.searchParams.get('code');
    return UUID.test(session || '') && TOKEN.test(token || '') ? { session, token } : null;
  } catch {
    return null;
  }
}

// Manual codes use the same opaque rotating token as the QR flow.
// Resolve a session only when exactly one eligible current morning is open.
export function readFajrManualCode(value, sessions, today, seasonId) {
  const token = typeof value === 'string' ? value.trim().toLowerCase().replace(/[\s-]/g, '') : '';
  if (!TOKEN.test(token) || !seasonId || !Array.isArray(sessions)) return null;
  const current = sessions.filter((item) => item.season_id === seasonId &&
    item.date === today && item.open === true && UUID.test(item.id || ''));
  return current.length === 1 ? { session: current[0].id, token } : null;
}

export function readFajrPass(value) {
  value = typeof value === 'string' ? value.trim() : '';
  const manual = value.toLowerCase().replace(/[\s-]/g, '');
  if (TOKEN.test(manual)) return manual;
  if (TOKEN.test(value || '')) return value;
  try {
    const url = new URL(value, 'https://jicmasjid.org');
    const token = url.searchParams.get('attendancePass');
    return TOKEN.test(token || '') ? token : '';
  } catch {
    return '';
  }
}

export function verifiedMornings(data, seasonId) {
  const sessions = new Map(
    (data?.sessions || [])
      .filter((session) => !seasonId || session.season_id === seasonId)
      .map((session) => [session.id, session]),
  );
  return [
    ...new Map(
      (data?.attendance || [])
        .filter((row) => row.status === 'verified' && sessions.has(row.session_id))
        .map((row) => [row.session_id, { ...row, ...sessions.get(row.session_id) }]),
    ).values(),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

export function attendanceError(
  error,
  fallback = 'Attendance could not be saved. Please try again.',
) {
  const message = error?.message || '';
  if (/expired|current code|current member pass/i.test(message)) return message;
  if (
    /changed|overlap|within the attendance season|within the last 31 days|day of the club morning|Open today|session is closed/i.test(
      message,
    )
  )
    return message;
  if (
    /access required|access is unavailable|connection for this pass|no longer available/i.test(
      message,
    )
  )
    return 'Your access to this attendance record changed. Please refresh.';
  return fallback;
}

export function attendanceCsv(rows) {
  const cell = (value) =>
    `"${String(value ?? '')
      .replace(/^[=+@\-\t\r]/, "'$&")
      .replaceAll('"', '""')}"`;
  return [
    ['Name', 'Date', 'Status', 'Method'],
    ...rows.map((row) => [row.display_name, row.date, row.status, row.source]),
  ]
    .map((row) => row.map(cell).join(','))
    .join('\r\n');
}
