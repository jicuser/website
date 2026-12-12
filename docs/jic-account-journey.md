# JIC account journey

Use the existing JIC account and permission system. This work does not add an identity provider, enable public registration, grant roles or change the database.

1. From the public navigation, open **My JIC**. Sign in with an existing account or choose **Request an account**. Password visibility is off by default. Keep the existing email-link and conditional Google options; neither replaces approval.
2. The request receipt says an admin must approve it and asks the member not to submit it again. **Staff home → Needs attention → Account requests** opens the existing filtered queue. Review the request, then choose the private **One-time setup link** or the existing email option.
3. The recipient accepts their invitation, sets their own password and opens their existing My JIC or staff workspace. Expired invitations and missing resets direct people to the office instead of opening another account. Public prayer times, events and the prayer-space viewer remain public.
4. Existing family and account-section permission checks still apply. Verify recovery with synthetic accounts before using it as a service workflow. Never place password or setup links in an analytics event, public chat or issue.

## Next design slices

- **My JIC:** present purpose-built role views for member, volunteer, Madrasah, staff and committee. Show a role switcher only where multiple views are available. Do not invent volunteer shifts or reports until the underlying records and permissions are available. Keep a guardian's linked children scoped, and keep private Fajr learning separate from verified attendance.
- **Admin:** retain the top priority summary; add clear booking/draft queues only from authorised sources. Plan People, Bookings & Forms, Website & Displays, and Fundraising & Finance; preserve the existing permission checks and editor links when regrouping. In People, show names first and keep Profile, Access, Family and Account help distinct. Dashboard visibility is not a permission grant.
- **Public services:** preserve dedicated forms, distinguish receipt from confirmed booking, verify queue delivery in staging and preview content before publishing. Continue the separately tracked prayer-space, actual Fajr poster, service search, Search Console and consent-aware Analytics work. See [public journeys and measurement](./jic-public-journeys-and-measurement.md). Any phone-only sign-in pilot is separate.
