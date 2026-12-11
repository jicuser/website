# JIC sitewide design and Fajr attendance

## Purpose

Apply the approved clean Fajr design across the public website and portals. Make destinations easier to recognise, remove decorative filler and repeated content, and connect the Fajr club to real attendance records.

## Public experience

- Shared ivory/green and dark teal/gold palette, subject-specific illustrations, compact navigation cards and readable serif headings. Light/dark/transparency preferences and reduced motion remain respected.
- Six home destinations; named adult courses appear before the optional general class enquiry. Existing published programme forms and purpose-specific donation forms remain attached to their own subjects.
- Shorter About, learning, youth, worship, Nikah, funeral, Ramadan, giving, booking, form and account copy. Real consent, payment, service availability and error information remains.
- My JIC and staff pages use the same design language. Admin home groups its destinations, and Accounts keeps one searchable list with overlapping role counts.
- `/fajr-club/invite` opens the invitation poster. The build emits a real HTML document with the poster in its Open Graph/Twitter metadata, so a link preview does not require JavaScript. Sharing the invitation never includes an attendance token.

## Attendance behaviour

- Club attendance and private learning progress are separate records. A child can use a member account without being enrolled in Madrassah.
- A short-lived masjid QR verifies a signed-in account or linked child. The validated QR destination survives sign-in.
- A member can show a short-lived personal pass for an authorised staff member to scan.
- Self-recorded attendance remains pending until staff review. Repeated submissions must not produce extra badges; staff rejection is retained until explicitly reviewed again.
- Staff with the existing Madrassah forms permission can manage attendance. Editing public Fajr content alone does not grant access to registers.
- The club team sets attendance seasons, morning dates and any prize information. The release does not invent prize thresholds, competition dates or award winners.

## Deployment

Deploy the additive `fajr_verified_attendance` migration before releasing the new UI. It stores attendance in the private schema and exposes only guarded RPCs. It supports the currently deployed active-account contract and honours the optional account-section restrictions when that separate release is present; a partially installed restriction system must fail closed.

The published holiday window is maintained by the existing Fajr content editor. Attendance mornings are scheduled separately by the club team so an advertised holiday window does not accidentally create unconfirmed sessions.

## Validation

The implementation is checked with ESLint, TypeScript, the existing Node suite, focused SQL ownership/duplicate/expiry tests, and the repository browser suites. Local browser execution is unavailable in this environment; browser results must come from CI before release. The final PR records the actual completed results.
