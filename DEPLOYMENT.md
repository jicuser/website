# JIC production deployment

For the current app/workspace rollout, use [the website release steps](docs/WEBSITE-RELEASE.md). They cover the build flags, Hostinger artifact, manual account setup and rollback. This repository is not proof of what Hostinger currently serves. The later sections are historical component references, not a checklist to replay.

## 1. Supabase database/security

1. Back up the existing Supabase database.
2. For an existing installation, reconcile the hosted ledger with the exact, reviewed migrations for this release. Never run `supabase/production_schema.sql` or replay historical workspace migrations against production. For a fresh environment, rehearse the intended baseline in a separate test project before adopting it. Read [integration status](docs/MERGE-STATUS.md) before choosing a backend rollout.
3. Create or identify the trusted owner in Supabase Authentication.
4. Promote that account once:
   ```sql
   update public.profiles
   set is_owner=true
   where id=(select id from auth.users where email='YOUR_ADMIN_EMAIL');
   ```
5. The intended policy is admin-approved creation. Check the hosted public signup setting separately. A web deploy does not change it.
6. Deploy the secure user-management function:
   `supabase functions deploy manage-user`

Do not put `SUPABASE_SERVICE_ROLE_KEY` in Hostinger or any `VITE_*` browser variable. It belongs only in Supabase server-side functions.

## 2. Hostinger environment variables

Configure the build environment with:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_ENABLE_WORKSPACE=false` until the shared workspace backend is activated and verified, then `true` for a fresh build.

The anon key is designed for browser use; Row Level Security is what protects data.

## 3. GitHub -> Hostinger

A GitHub merge alone does not prove a production deploy. Check the currently served commit and the existing deployment route in hPanel. Hostinger's static Advanced → Git integration copies files; it does not by itself establish a Vite build pipeline. This source repository ignores `dist`. Use the existing Node/Vite deployment configuration or upload the prepared static artifact as described in the current release guide.

Recommended production branch: `main`.

Build:
`npm ci` (or `npm install` if no lockfile exists)
`npm run build`

Publish/output directory:
`dist`

The included `public/.htaccess` is copied into `dist` and provides SPA route fallback on Apache-compatible Hostinger hosting, so `/about`, `/admin`, etc. can be refreshed directly.

## 4. Smoke test after deploy

Team categories require `supabase/migrations/20260913114724_team_member_groups.sql` before this frontend. It adds the optional `member_group` field using the existing team permissions. In Admin → Team, assign each profile to Founder members, Management committee, Trustees or Staff. Existing unassigned profiles remain visible under Our team until assigned.

- `/` loads normally.
- `/prayer-times` loads and shows database rows for today/month.
- `/admin` redirects public users away.
- Admin login works only for an active profile with explicitly granted permissions or owner status.
- Only owners and staff with the users permission can open Staff & access.
- In a separate staging project, check draft/publish, prayer edits, streams, uploads and their audit entries using only test data.
- On the live site, verify the actual published timetable, a direct route refresh, and that the served build matches the approved release. Do not create production test submissions or publish sample content.

## 5. Daily operation

Normal event/prayer/announcement/team/livestream changes happen in `/admin`. GitHub deployment is only needed when changing layout, components, or application code.

## TV screens and sharing

Apply `supabase/migrations/20260911222221_tv_screens_and_sharing.sql` once to an existing installation, then deploy `supabase functions deploy tv-control`. The function-specific configuration in `supabase/config.toml` is required: the handler authenticates staff JWTs and paired-TV credentials itself, while allowing public poster settings. Deploy the migration and function before publishing the matching frontend.

The function uses Supabase's built-in server environment variables; no new browser secrets are needed. Optional TURN servers can be supplied as the `TV_ICE_SERVERS` Edge secret. See [TV setup](docs/tv-display.md) for pairing, camera relays and device checks.

## Website forms and staff access

The current first-party forms use the unified builder and the `custom-forms` Edge handler, with `submit-form` retained for compatibility. Verify the applicable migrations and handlers using [the forms API notes](docs/forms-api.md#unified-built-in-form-release). Staff use **Admin → Forms → Live → Open form → Responses**. A submission does not automatically email the staff team.

## Account setup without outgoing email

Verify the production Site URL and exact `/admin/setup` redirect against [account setup](docs/auth-email-configuration.md). Authorised staff approve new accounts and privately share an approved one-time setup link with the verified person. Forgotten-password help directs existing users to the office for now. Do not ask staff to use an email feature that JIC has not configured.

## Scene editor and explicit permissions

The migrations `20260912021743_explicit_staff_permissions.sql` and `20260912021802_tv_scenes_and_independent_inputs.sql` are applied to the connected project. Deploy matching `manage-user` (including `_shared/access.js`) and `tv-control` (including `_shared/access.js`, `_shared/tv.js`, `_shared/tv-scenes.js`) before the frontend. Do not deploy an older role-based frontend against this schema. Follow the separately reviewed baseline for any new database.

Keep Node 24 for installs/builds. The router and Vite versions are pinned with the lockfile. Optional `VITE_MEDIA_RELAY_URL` enables the external broadcasting controls only after a separate HTTPS media relay is deployed. See [relay deployment](services/media-relay/README.md) and [Flutter contracts](docs/flutter-shared-backend.md).

The connected Supabase project's security advisor still reports leaked-password protection disabled. Enable it in Supabase Auth settings where supported. The six TV tables intentionally have RLS and no browser grants/policies: only the authenticated Edge service can read them. See [Supabase explanation](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).

## Permanent TV address and setup code

Apply `supabase/migrations/20260912083609_tv_browser_setup.sql` before the matching `tv-control` function and frontend. It adds private browser setup and saved-layout acknowledgements. Existing approved TVs keep working; new TVs enter their six-digit code in Admin. See [TV operation](docs/tv-display.md). Normal and Class / Teach are the only modes; an empty or expired class resolves to Normal.

The team-group migration is already present in the connected JIC database under version `20260913114724`. Its repository filename was aligned after comparing the stored SQL byte-for-byte (apart from the trailing newline); do not run the same ALTER again. The six community workspace migrations are separate and remain pending.
