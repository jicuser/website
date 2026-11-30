# Member and campaign admin guide

Release guide · 30 November 2026. Sign in at `/admin`; available tools follow your permissions.

## Where to work

| Task                       | Admin destination                                             | What it controls                                                                                      |
| -------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Accounts                   | **People & access** · `/admin?section=users`                  | **Accounts & members**, **Access & permissions**, **Requests**; owners also have **Import & export**. |
| Find prayer/display tasks  | **Prayer & display guide** · `/admin?section=prayer_displays` | Direct links to existing timetable, downloads, Ramadan, TV and appeal editors.                        |
| Prayer times and downloads | **Prayer times** · `/admin?section=prayer`                    | Daily/monthly times, Jummah, additional times, CSV import and **Design & downloads**.                 |
| TV displays                | **TV screens** · `/admin?section=tv`                          | Each screen’s everyday board, colours, layout and rotation; automatic prayer phases take priority.    |
| Ramadan                    | **Ramadan** · `/admin?section=ramadan`                        | **Bookings**, **Page & programme**, **Dates & amounts**, **Website & screens**.                       |
| Fajr Club                  | **Fajr Club** · `/admin?section=fajr_club`                    | **Welcome & community**, **Journey & learning**, **Session & registration**.                          |
| Prayer-space appeal        | **Prayer-space appeal** · `/admin?section=prayer_space`       | **Page & images**, **Hall layout**, **Fundraising**, **Spaces & sponsors**, **Publish & share**.      |
| Public biographies         | **Team profiles** · `/admin?section=team`                     | Founder members, management committee, trustees and staff; new profiles start as drafts.              |

Use the admin task search to jump directly to a task. Preview, save and confirm the success message before leaving an editor. Public pages open separately; an unsaved draft is not the published page.

## Saved data and website releases

The Supabase database remains the source of truth for saved accounts, prayer times, campaigns, sponsorships, page settings and signed-in personal plans. Publishing frontend code to the same configured project does not itself replace or erase those records. Uploaded images remain in their existing storage location.

An unsaved editor draft is not durable. Wait for a confirmed save; if an error or concurrent-edit message appears, refresh and review before retrying. Database migrations and deliberate record deletion are separate operations from a frontend release.

Guest Fajr and Qur’an progress is stored on that browser/device and can be lost when browser data is cleared. Signed-in plans are saved to the JIC account. Signing in keeps a separate account plan; guest history is not silently imported.

This guide does not establish a database-backup or disaster-recovery service. The account CSV below is a limited roster export, not a full website/database backup.

## Owner account CSV workflow

1. Open **People & access → Import & export** and export the latest account list.
2. Edit only `display_name` and `member_kind`; preserve IDs, versions, email and account status.
3. Save as CSV UTF-8, up to 1,000 rows per import and 2 MB.
4. Upload the file and review the exact before/after values before applying changes.
5. Confirm the result. If an account changed since export, download a fresh list and review again.

Imports update existing approved rows only. They do not create/delete accounts or change passwords, permissions, email addresses, website pages or linked records. Omitted accounts remain in place. Names and email addresses in the export should stay with authorised staff; private learning/prayer plans are excluded.

## Personal plans and family access

Members use `/portal` for their Qur’an, Fajr and qada plans, account records and linked family profiles. Personal plans are private to the account; staff permissions and the owner roster do not grant access to someone else’s prayer or reading journal. Linked-child plans are separate records belonging to the signed-in guardian account, subject to the centre’s current family links. Another guardian’s private journal is not shared automatically.

The private journal is stored in `private.member_journeys` and accessed through the member RPCs. Refresh after a conflict so a stale window cannot overwrite newer progress. Age-group preferences change presentation, not account access or approved membership.

## Ramadan setup

At review there is one saved season and **no published Ramadan season**. The public hub therefore shows preparation messages, dash times and no dated countdown. Publishing `/ramadan` alone does not publish a season or open hidden sponsorship children.

1. In **Dates & amounts**, review the actual season dates and amounts, then explicitly publish the agreed season.
2. In **Prayer times**, save the centre’s approved daily timetable for those dates.
3. In **Page & programme**, enter confirmed Iftar location/arrival, Taraweeh details and notices, then confirm dates. Changing season dates clears that confirmation.
4. In **Website & screens**, independently choose page, Iftar, Suhoor, Daily Giving and TV visibility.

Countdowns require confirmed dates and saved Fajr/Maghrib times. Iftar uses Maghrib begins; Suhoor ends uses Fajr begins. No expected astronomical date or invented meal location is substituted. The reading plan remains usable without a published season.

## Fajr Club setup

Use **Welcome & community** for page copy, **Journey & learning** for the journey/learning/badge sections, and **Session & registration** only for an actual confirmed event and approved registration destination. Fajr begins and jamaah come from the existing prayer timetable. Public address: `/fajr-club`.

## Prayer-space appeal and TV

At review, no published appeal campaign/space catalogue is configured for live space funding. The public page must continue to show unavailable/neutral funding until real setup is saved.

1. Review the published campaign and agreed contribution target in **Fundraising**, then connect it in the appeal’s **Fundraising** tab.
2. In **Hall layout**, enter measured hall dimensions, prayer-space width/depth, pillars, openings, windows and clear routes. Only mark **Layout checked against a measured plan** after verification; photographs alone do not establish accurate dimensions or capacity.
3. In **Spaces & sponsors**, synchronise the catalogue with the agreed saved hall and targets. Finance staff match confirmed payments to spaces; assignments alone do not increase money raised.
4. Choose consented public sponsor/organiser names or **Anonymous**. The public page and TV use the same confirmed allocation totals; private contact details and finance notes are not shown.
5. In **Publish & share**, choose page/landing behavior and share `/space`. In **TV screens**, select **Prayer-space appeal** as everyday/scheduled content when ready. Existing screens are not switched automatically.

Page/layout configuration is stored under `prayer_space_appeal`; Fajr Club uses `fajr_club_page`. Keep real measurements, targets and campaign selection current through their editors.

## Remaining content and operational checks

Founder/committee names and biographies still require JIC’s verified records and approved public text/portraits. No names were invented or inferred from historical trustee lists. See [About-research.md](About-research.md) for the verified history and research limits.

Before announcing a confirmed programme, check its public page, saved timetable and relevant TV preview. Configure actual dates, campaign/catalogue and measured layout through the tools above. Email delivery has not been live-tested by this release guide; verify the intended email flow separately before relying on it.
