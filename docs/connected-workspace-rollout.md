# Connected JIC workspace — implementation roadmap

This is the combined rollout of the approved JIC design, connected services and administrator-managed accounts. The latest account direction is one My JIC login and administrator-managed usernames/passwords. Existing attendance and payment ledgers remain authoritative. Deploy staged SQL and Edge Functions before exposing their server-gated controls; verify the frontend served by the public domain separately.

## Design target

- One My JIC identity with independent memberships, affiliations, assigned roles and server-authorized permissions.
- Hubs: member, learner, teacher, parent, headteacher/Madrasah administrator, staff, volunteer, scanner, trustee, website administration and Super Admin. No Madrasah affiliation requirement for independent courses.
- One people directory; account request, approval, rejection, direct creation, username/password credentials managed by the JIC team, linked families, feature visibility and read-only role previews.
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

Connected services, learning operations and account identity have separate schema and authorization releases. The latest administrator credential workflow supersedes the earlier temporary-code/first-login-reset proposal. Full role-specific dashboards, payment-history connections and measured prayer-space geometry remain follow-on work. Verify account creation, role overlap, guardian links, cross-account denial, session expiry, duplicate prevention, location fallback, private-data redaction, migration compatibility and rollback using synthetic fixtures before enabling those features. Do not enable workspace-wide feature flags merely to expose incomplete tools.

## Phase 2 — connected intake and navigation

The existing people workspace now accepts staff-assisted intake with the same duplicate-safe request queue and approval/activation boundary. Optional phone, age band, gender and overlapping associations are retained in the private request message for review, not assigned automatically. The earlier staff-assisted intake remains available as a fallback; the administrator credential release adds direct username/password creation without outgoing email. This phase requires the updated manage-user Edge Function for staff intake.

Role cards now use verified learning links and existing permissions to distinguish Teacher, Student, Parent, Website and owner-only Learning Management views. The current hub settings gate these views via the existing Staff and Madrasah hub switches; independent per-hub controls will require a migration. The owner preview uses the account settings snapshot and returns navigation labels only, without impersonation. The Website & content area uses grouped editor cards and a published-site preview. No extra learning or staff permissions are granted by these changes.

## Phase 3 — architectural reference and refinement

The same traced outline now renders in the public prayer-space viewer and the admin layout review, with 2D and rotatable wireframe modes. Coordinates are relative drawing units from the colour-marked May 2023 plan (5490-01), not a new survey. This corrects the visual right-side slant, Qibla curve and left step. The existing numbered space catalogue, geometry editor and funding ledger are deliberately untouched; replace their geometry only after measured openings, columns, capacity and sponsorship reconciliation. The legacy Madrasah hub route is labelled Learning Hub because learning links do not establish Madrasah membership.

## Connected services

A shared calendar reads published events, assigned classes, confirmed meetings and personal tasks (when enabled). The staged `supabase/features/connected_services.sql` release adds approved-family messaging, private work check-in/out, rotating QR codes with optional one-time geofence checks and supervised fallback, scoped Fajr scanners, and additional independent hub switches. The portal only shows these services when the server capability RPC confirms availability. A private pass opens the scanner route with a fragment token after the staged service is installed; existing admin-pass URLs continue to work before activation. No coordinate history is stored. Apply the staged SQL only after isolated security tests and browser validation. Account credentials and learning operations are separately reviewed services; enabling connected services does not grant either administration capability.

## Separate timetable and TV management

Prayer times and TV displays have their own top-level admin destinations, icons, permission categories and direct editor entry. The previous combined prayer/display guide is retired from navigation; its bookmarks redirect to an existing permitted editor. Website livestream belongs to Website & content. The TV renderer still consumes the published timetable; no timetable, display or broadcast data is duplicated or changed by this navigation release.

## Learning operations follow-on

The department head assignment remains the source of authority. A verified head can open a scoped department dashboard, create unpublished classes, edit basic class details and reuse existing active teaching accounts within that department. Admissions, fees, publication and new account grants remain separately controlled. Classroom QR tokens are short-lived and stored only as digests; students must use their own active enrolled account. QR marks update the existing learning register without overwriting a teacher's mark. Guardian links alone cannot check in a child. The learning-operations SQL is deployed, and its UI is included in this combined release after isolated permission and browser validation.

## Identity and administrator-managed accounts

One account may have a private username and bio, with independently assigned affiliations for directory filtering (including independent students, teachers, parents and VIP membership). Affiliations never grant permissions or learning records. Username authentication uses a rate-limited service-only lookup and native Supabase password verification; the client receives session tokens rather than an email-lookup endpoint. Existing email/password sign-in uses the same My JIC form.

The identity and username-sign-in backend is deployed. The administrator credential release adds direct creation using Username and Password, optional personal/contact details, credential editing within the existing permission hierarchy, and Hold / Resume / Delete request actions. Delete removes an eligible request from the active queue and retains its private administrative record; it never deletes an Auth user or an approved account. The archived request remains rejected, and a fresh request may use the same email. Native provider writes have private operation bindings so retries cannot adopt an unrelated account after an email collision. No plaintext password is persisted in the operation ledger, audit, browser storage or response.

Members can edit their private biography. Their username is read-only in the UI and member RPC; admin account tools manage login details. The public UI has no self-service password change, reset-email or setup-code route. Legacy staff-login URLs redirect to My JIC; legacy setup URLs lead to account help without consuming an invitation.

Credential UI controls are distinct from the native Auth provider policy. Any claim that direct native self-password updates are disabled requires a separately verified provider control; hiding a form alone is not that guarantee.

## Deployment sequence for this release

1. Retain the deployed connected-services, learning-operations and account-identity migrations.
2. Apply the reviewed `supabase/features/admin_account_credentials.sql` and deploy `admin-account-credentials` with its relative handler/shared dependencies. Preserve native Auth and existing service authorization. The request update is additive: `on_hold` and `uses_admin_credentials` retain the original status/delivery constraints and pending-email index; review responses project the displayed state. The legacy approval path rejects held requests and native credential operations.

   On the existing production database, the private ledger, identity guards, request flags and credential operations were applied in separate transactions (`admin_credentials_ledger`, `admin_credentials_identity_guards`, `admin_credentials_request_flags`, `admin_credentials_prepare`, `admin_credentials_complete` and `admin_credentials_claim`) while the migration connector was unable to complete the original constraint replacement and hard-delete definition. Queue deletion uses archival metadata, a rejected-state constraint and an audit event. Check migration history and deployed definitions before resuming; apply only the remaining reviewed statements. Do not rerun the complete fresh-install file over these staged objects.
3. Run lint, type checks, Node/SQL tests and the full browser checks on the combined commit, including the new identity and administrator credential journeys.
4. Merge the combined release after verification. Compare the public JavaScript/CSS assets and changed screens with the built release; a green GitHub job alone is not deployment evidence.
5. Keep the prayer-space catalogue unchanged until the glazed-strip boundary, scale, columns and openings are confirmed from measured evidence. The May 2023 plan trace remains a reference, not a measured capacity claim.
