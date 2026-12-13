/** Return the first notice that is active at the actual instant, including ISO offsets. */
export function currentPublicNotice(notices, now = Date.now()) {
  if (!Array.isArray(notices)) return null;
  return (
    notices.find(
      (notice) =>
        notice &&
        (!notice.starts_at || Date.parse(notice.starts_at) <= now) &&
        (!notice.expires_at || Date.parse(notice.expires_at) > now),
    ) || null
  );
}
