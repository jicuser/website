# JIC website: public journeys, forms and account access

## Visual direction

Keep the JIC logo, a consistent deep teal/ink surface, warm cream text and restrained gold for accents and focus. Use the same shape and finish for peer controls and cards. Put glass on the interactive prayer hall controls, not behind form text. Reserve decoration for a useful moment: a selected space can illuminate briefly without flashes, also work in reduced motion, and have a text label. Use the supplied father-and-son composition as the direction for the Fajr share image. The currently shipped poster is an illustration without the family; retain it as the evergreen fallback. Confirm the supplied poster’s dated launch and Jama’ah time before replacing it. Render confirmed details and adult accompaniment as page text too.

- Home: next prayer and short links for prayer times, services, classes and giving. Ramadan adds Suhoor/Iftar and a printable timetable without moving the navigation.
- Fund a Prayer Space: use the approved floor-to-ceiling icon; choose one numbered spot in the 3D hall or accessible 2D view, review the amount, then contribute. Make clear it is a sponsorship, not a reserved seat. Move construction details below; don't show sample amounts or dimensions as confirmed figures.
- Community Hub: straightforward search and named service pages. Give each service one clear action; don't require an account for public enquiries or events that don't need one.
- My JIC/Admin: one account journey, dashboards based on assigned roles, one searchable people list, and a queue showing new items, owner, last action and next step. Keep family records private; permissions are enforced server-side and separate from which tiles are shown.

## Investigate October before assuming what changed

The November 3 release notes record 14 total existing responses, not 14 October submissions; they do not identify the sources. Use 1–31 October 2026 (Europe/London), then the last comparable period. Count submissions by form and day, not message contents; compare new, assigned and replied states and note any archived or replaced forms. Verify that the new public links land on the intended forms, the submit confirmation is only shown after the server accepts the submission, and the right staff queue sees it. Use synthetic submissions on a test environment, not the production inbox. Confirm whether an owner actually covered each queue before promising response times.

Use Search Console to compare Google queries and landing pages; use GA4 Traffic Acquisition and Landing Page reports to compare channels if collection was already active. Twelve responses alone do not identify their sources; do not infer a channel or individual submission from coincident traffic. If useful, tag future QR, poster and WhatsApp links with fixed campaign labels, not identifiers.

Once the correct Google properties, access and privacy/consent approach are verified, stage a small aggregate funnel: public service page opened, form started, and server-confirmed submit. Check debug events and verify declining measurement follows the agreed settings. No form contents, names, emails, phone numbers, raw search queries or private-page paths in GA4. Keep analytics off in admin, portal, recovery and confirmation/token URLs. Don't use analytics to determine who needs a reply; that is the staff queue's job.

Official guidance: https://developers.google.com/search/docs/monitor-debug/google-analytics-search-console and https://support.google.com/analytics/answer/12923437.

### Read-only release check

Run `npm run check:public` with the production **public** project URL and publishable key (the existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`). Run it from the intended UK audience network and a release environment. It checks the sitemap, canonical URLs and index settings for four landing pages and reads the published public form definitions. It never sends an enquiry. A 403 is an access problem to investigate on the relevant network, not proof of lost Google traffic.

A pass does not prove that a completed form reaches staff, or that Google indexed the page. Verify the end-to-end submit and queue separately with an approved test on staging, and use Search Console to inspect Google coverage.

## Pilot no-email member accounts without removing existing access

Keep admin approval. Let a member request access with a mobile number; staff approve, then the member verifies the number via SMS or completes an approved in-person fallback. For existing accounts, link the verified phone to the same user ID while signed in; preserve roles, records, family links and the existing login until the pilot is accepted. Children can remain linked profiles; do not require a mobile number for every child. In staging, configure the phone provider and test approved/unapproved login, expired/replayed codes, rate limiting, lost or shared phones, linked accounts, and recovery. Never let OTP create unapproved accounts. Keep stronger MFA and an independently verified recovery flow for staff; do not use SMS alone for privileged admin access. No live provider or permission changes in this patch.

Official guidance: https://supabase.com/docs/guides/auth/phone-login and https://supabase.com/docs/guides/auth/auth-mfa.
