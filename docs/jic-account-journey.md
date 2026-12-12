# JIC account journey

Use the existing JIC account and permission system. This work does not add an identity provider, enable public registration, grant roles or change the database.

1. From the public navigation, open **My JIC**. Sign in with an existing account or choose **Request an account**. Password visibility is off by default. Password sign-in does not require email delivery. Account email options are off by default while JIC has no configured and verified delivery. Conditional Google sign-in remains separate and does not grant access.
2. The request receipt says an admin must approve it and asks the member not to submit it again. **Staff home → Needs attention → Account requests** opens the existing filtered queue. Review the request, then use the private **One-time setup link**. Share it only with the verified recipient.
3. The recipient accepts their invitation, sets their own password and opens their existing My JIC or staff workspace. Expired invitations and forgotten passwords direct people to the office instead of opening another account. Manual reset for an existing account is not supplied by the one-time new-account setup link. Public prayer times, events and the prayer-space viewer remain public.
4. Existing family and account-section permission checks still apply. Verify recovery with synthetic accounts before using it as a service workflow. Never place password or setup links in an analytics event, public chat or issue.

## Next design slices

- **My JIC:** present purpose-built role views for member, volunteer, Madrasah, staff and committee. Show a role switcher only where multiple views are available. Do not invent volunteer shifts or reports until the underlying records and permissions are available. Keep a guardian's linked children scoped, and keep private Fajr learning separate from verified attendance.
- **Admin:** retain the top priority summary; add clear booking/draft queues only from authorised sources. Plan People, Bookings & Forms, Website & Displays, and Fundraising & Finance; preserve the existing permission checks and editor links when regrouping. In People, show names first and keep Profile, Access, Family and Account help distinct. Dashboard visibility is not a permission grant.
- **Public services:** preserve dedicated forms, distinguish receipt from confirmed booking, verify queue delivery in staging and preview content before publishing. Continue the separately tracked prayer-space, actual Fajr poster, service search, Search Console and consent-aware Analytics work. See [public journeys and measurement](./jic-public-journeys-and-measurement.md). Any phone-only sign-in pilot is separate.


## Release checks for email and signup

- Leave `VITE_ENABLE_ACCOUNT_EMAIL=false` until JIC proves invitation, sign-in and reset emails arrive. A Supabase email/password provider being enabled is not evidence of working email delivery.
- Run the approval, setup and recovery fixtures once in manual mode and once with `VITE_ENABLE_ACCOUNT_EMAIL=true`. Verify Admin never shows an account password.
- Check the hosted signup switch separately from the website UI. The website approval screen by itself does not change that switch. Verify the intended account and approved signup behaviour before changing live Auth settings.
