# JIC account journey

## Request, approve and sign in

1. Open **My JIC** to sign in or choose **Request an account**. A request does not create a login or grant access. The public form does not check username availability.
2. In **Website Admin → Accounts → Requests**, review the existing request. An authorised admin assigns access and creates the username and password. **Hold** pauses a request; **Resume** continues it when available. **Delete** archives an eligible request, not an account. If a request is already in progress, check its status before doing anything else.
3. Confirm the member's identity before handing over login details privately. The member signs in through **My JIC**. No email or setup link is needed. Existing accounts can continue using their current sign-in on the same form.
4. If the member already has an account, use that record to review access rather than creating a second account or resetting the password just to add a hub. For a lost password, contact the JIC office. Older setup URLs lead to account help.

Hub visibility, class assignments and verified family links still depend on the account's permissions. Never put passwords or setup links into analytics, logs, tickets or public messages.

## Next design slices

- **My JIC:** present purpose-built role views for member, volunteer, Madrasah, staff and committee. Show a role switcher only where multiple views are available. Do not invent volunteer shifts or reports until the underlying records and permissions are available. Keep a guardian's linked children scoped, and keep private Fajr learning separate from verified attendance.
- **Admin:** retain the top priority summary; add clear booking/draft queues only from authorised sources. Plan People, Bookings & Forms, Website & Displays, and Fundraising & Finance; preserve the existing permission checks and editor links when regrouping. In People, show names first and keep Profile, Access, Family and Account help distinct. Dashboard visibility is not a permission grant.
- **Public services:** preserve dedicated forms, distinguish receipt from confirmed booking, verify queue delivery in staging and preview content before publishing. Continue the separately tracked prayer-space, actual Fajr poster, service search, Search Console and consent-aware Analytics work. See [public journeys and measurement](./jic-public-journeys-and-measurement.md). Any phone-only sign-in pilot is separate.


## Release checks

- On staging, use synthetic accounts to test a new request, Hold/Resume, archive without account deletion, admin-created credentials, existing-account approval and username sign-in. Check that unrelated users cannot see private records or manage credentials.
- The website puts credential editing in Admin. This does not establish that the native Auth provider blocks direct self-password changes.
- Check public signup in the hosted Auth settings separately. Keep optional email off until a sender and delivery are configured and tested; the ordinary account workflow does not depend on it.
