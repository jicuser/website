# Connected JIC workspace — implementation roadmap

This is a staged rollout of the approved JIC design. Phase 1 changes public Fajr actions, donation routing, unified login entry and the admin-to-hub connection. It preserves the current authorization functions, existing RLS, account setup links, attendance ledger and payment accounts. No production data or migrations are changed by this phase.

## Design target
- One My JIC identity with independent memberships, affiliations, assigned roles and server-authorized permissions.
- Hubs: member, learner, teacher, parent, headteacher/Madrasah administrator, staff, volunteer, scanner, trustee, website administration and Super Admin. No Madrasah affiliation requirement for independent courses.
- One people directory; account request, approval, rejection, direct creation, username, temporary password, first-login change, linked families, feature visibility and read-only role previews.
- Role previews must not impersonate users or disclose private records. Hub visibility does not grant underlying data access.
- Shared communications, event/calendar, forms, learning and finance services; a public record can be reused in TV displays without exposing private information.
- Fajr: join to collect verified badges, sign in or request an account, optional voluntary breakfast donations. Retain rotating QR, staff-issued personal passes, linked-child ownership and duplicate protection. Never require a donation to join.
- Attendance extensions: staff and teacher check-in/out, classroom registers, narrowly scoped volunteer scanner. Use server-generated expiring QR/code, one-time optional location check (not sole proof), supervised fallback and audited correction. Separate work attendance from worship and class attendance. No payroll until rules approved.
- Website admin: grouped People & Accounts, Website, Prayer & TV, Learning, Forms & Bookings, Events & Activities, Finance & Projects, System Management; simple list/edit/preview/publish patterns. Existing route permissions remain authoritative.
- Finance: no unverified payments or invented references. Treasurer-approved breakfast reference is optional; when absent, breakfast donations show unavailable rather than misdirecting funds. Bank details remain the existing configured JIC details. Legacy enquiry responses remain retained.
- Prayer spaces: replace guessed rectangle/chamfer with traced architectural polygon, curve and step, measured scale, validated pillar and opening positions; same geometry for 2D, 3D, sponsorship catalogue and TV. Require geometry and capacity review before publishing a real count.

## Release gates
Run npm run validate and npm run test:browser, including narrow viewport, authenticated member and staff, unauthorized routes, Fajr invitation and attendance, donation setup and failed saves. Confirm the approved breakfast reference with the treasurer, and confirm actual Hostinger deployment separately.

## Remaining engineering work
Account request metadata, direct admin-created temporary passwords and forced reset, username authentication, independently assignable learning/headteacher/scanner roles, general messaging, shared calendars and profiles, staff attendance, full role-specific dashboards, payment history connections and measured prayer-space geometry require separate schema/authorization work. They are not supplied by the Phase 1 UI changes. Verify account creation, role overlap, guardian links, cross-account denial, session expiry, duplicate prevention, location fallback, private-data redaction, migration compatibility and rollback using synthetic fixtures before enabling those features. Do not enable workspace-wide feature flags merely to expose incomplete tools.

## Phase 2 — connected intake and navigation
The existing people workspace now accepts staff-assisted intake with the same duplicate-safe request queue and approval/activation boundary. Optional phone, age band, gender and overlapping associations are retained in the private request message for review, not assigned automatically. The separate email identity requirement and private setup link remain until username provisioning and mandatory first-login reset are implemented and tested. This phase requires the updated manage-user Edge Function for staff intake.

Role cards now use verified learning links and existing permissions to distinguish Teacher, Student, Parent, Website and owner-only Learning Management views. The current hub settings gate these views via the existing Staff and Madrasah hub switches; independent per-hub controls will require a migration. The owner preview uses the account settings snapshot and returns navigation labels only, without impersonation. The Website & content area uses grouped editor cards and a published-site preview. No extra learning or staff permissions are granted by these changes.

## Phase 3 — architectural reference and refinement
The same traced outline now renders in the public prayer-space viewer and the admin layout review, with 2D and rotatable wireframe modes. Coordinates are relative drawing units from the colour-marked May 2023 plan (5490-01), not a new survey. This corrects the visual right-side slant, Qibla curve and left step. The existing numbered space catalogue, geometry editor and funding ledger are deliberately untouched; replace their geometry only after measured openings, columns, capacity and sponsorship reconciliation. The legacy Madrasah hub route is labelled Learning Hub because learning links do not establish Madrasah membership.

## Connected services
A shared calendar reads published events, assigned classes, confirmed meetings and personal tasks (when enabled). The staged `supabase/features/connected_services.sql` release adds approved-family messaging, private work check-in/out, rotating QR codes with optional one-time geofence checks and supervised fallback, scoped Fajr scanners, and additional independent hub switches. The portal only shows these services when the server capability RPC confirms availability. A private pass opens the scanner route with a fragment token after the staged service is installed; existing admin-pass URLs continue to work before activation. No coordinate history is stored. Apply the staged SQL only after isolated security tests and browser validation. Username login, admin-generated temporary passwords, class QR and department-specific management remain security-sensitive follow-on tasks.

## Separate timetable and TV management
Prayer times and TV displays have their own top-level admin destinations, icons, permission categories and direct editor entry. The previous combined prayer/display guide is retired from navigation; its bookmarks redirect to an existing permitted editor. Website livestream belongs to Website & content. The TV renderer still consumes the published timetable; no timetable, display or broadcast data is duplicated or changed by this navigation release.
