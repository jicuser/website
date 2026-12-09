# Member and campaign admin guide

Release guide · 30 November 2026. Sign in at `/admin`; available tools follow your permissions.

## Where to work

**Staff home** groups tools into six areas: **People & accounts**, **Prayer & screens**, **Learning & programmes**, **Services & bookings**, **Projects & fundraising**, and **Website & content**. Open an area to see its permitted tools, or search for the task directly. Related tools remain available inside each editor; navigation still protects unsaved changes.

| Task                       | Admin destination                                                | What it controls                                                                                              |
| -------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Accounts                   | **People & accounts** · `/admin?section=users`                   | **Pending requests**, **Accounts & members**, **Access & permissions**; owners also have **Import & export**. |
| Find prayer/display tasks  | **Prayer & display guide** · `/admin?section=prayer_displays`    | Direct links to existing timetable, downloads, Ramadan, TV and appeal editors.                                |
| Prayer times and downloads | **Prayer times** · `/admin?section=prayer`                       | Daily/monthly times, Jummah, additional times, CSV import and **Design & downloads**.                         |
| TV displays                | **TV screens** · `/admin?section=tv`                             | Each screen’s everyday board, colours, layout and rotation; automatic prayer phases take priority.            |
| Ramadan bookings           | **Services & bookings** · `/admin?section=ramadan&view=bookings` | **Bookings**, **Page & programme**, **Dates & amounts**, **Website & screens**.                               |
| Fajr Club                  | **Fajr Club** · `/admin?section=fajr_club`                       | **Welcome & community**, **Journey & learning**, **Session & registration**.                                  |
| Building floors and areas  | **Project areas** · `/admin?section=projects`                    | Area descriptions, status, dates, photos, order, visibility and separately published Polycam walkthroughs.    |
| Prayer-space appeal        | **Prayer-space appeal** · `/admin?section=prayer_space`          | **Page & images**, **Hall layout**, **Fundraising**, **Spaces & sponsors**, **Publish & share**.              |
| Public biographies         | **Team profiles** · `/admin?section=team`                        | Founder members, management committee, trustees and staff; new profiles start as drafts.                      |

Use the admin task search to jump directly to a task. Preview, save and confirm the success message before leaving an editor. Public pages open separately; an unsaved draft is not the published page.

### Account groups and booking shortcuts

Staff home has direct Accounts and Ramadan bookings shortcuts, visible whenever the account has the existing permission for that area. Inside Accounts, choose **All accounts**, **Staff**, **Volunteers**, **Madrasah**, **Committee** or **Members** to filter the existing directory. Counts come from saved accounts and include enabled and disabled accounts; a person can appear in more than one group.

Staff includes owners, staff role labels and accounts with staff permissions. Volunteers use the volunteer role or member type. Madrasah includes teachers, students, parents and guardians. Committee includes trustees, secretaries and treasurers. Members uses the saved Member type. These groups organise accounts; they do not assign permissions, approve enrolments or expose a person's private learning records.

For example, `/admin?section=users&view=accounts&group=committee` opens Committee accounts, and `/admin?section=users&view=requests` opens pending requests. Search for “committee accounts” or “volunteer accounts” to open the group; “edit committee profile” still opens the public Team profiles editor. Owners retain private account details and CSV tools. Delegated account managers can browse their permitted accounts and open access controls.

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

### Learning portal access

The learning portal at `/portal?tab=learning` uses the server’s `get_learning_access` decision: the learning release must be enabled, the account active, and the person an authorised owner, finance user, assigned teacher/department head, student or linked guardian. A new account or website-content permission does not grant access to learning records. Public course pages remain editable through **Website pages** without exposing private class records.

Authorised users see **My learning** or **Learning & teaching**; linked families also see **My family**. **Fees & receipts** uses its own permissions, while **Manage learning** and **Admissions & places** are owner tools. The account’s private Qur’an/Fajr/qada plans remain separate from class attendance and learning records. Opening a portal URL does not enable the server release or approve family/staff access.

## Ramadan setup

At review there is one saved season and **no published Ramadan season**. The public hub therefore shows preparation messages, dash times and no dated countdown. Publishing `/ramadan` alone does not publish a season or open hidden sponsorship children.

1. In **Dates & amounts**, review the actual season dates and amounts, then explicitly publish the agreed season.
2. In **Prayer times**, save the centre’s approved daily timetable for those dates.
3. In **Page & programme**, enter confirmed Iftar location/arrival, Taraweeh details and notices, then confirm dates. Changing season dates clears that confirmation.
4. In **Website & screens**, independently choose page, Iftar, Suhoor, Daily Giving and TV visibility.

Countdowns require confirmed dates and saved Fajr/Maghrib times. Iftar uses Maghrib begins; Suhoor ends uses Fajr begins. No expected astronomical date or invented meal location is substituted. The reading plan remains usable without a published season.

## Fajr Club setup

Use **Welcome & community** for page copy, **Journey & learning** for the journey/learning/badge sections, and **Session & registration** only for an actual confirmed event and approved registration destination. Fajr begins and jamaah come from the existing prayer timetable. Public address: `/fajr-club`.

## Project areas, prayer-space appeal and TV

Use **Projects & fundraising → Project areas** to choose a floor or area and edit its published information. On `/projects`, **Main prayer hall → Explore & fund** contains the same hall explorer as `/space`; it shares the appeal’s visibility, saved layout and funding. Each area can also show **Updates & photos** or **About this area**, plus its own **3D walkthrough** when published.

For a scan, add the area’s **Polycam public capture link or embed code**, tick **Publish this area’s 3D walkthrough**, then **Save project areas**. Publication is independent of construction status. Visitors choose **Load 3D walkthrough** before Polycam loads. The scan does not automatically change the prayer-space plan.

At review, no published appeal campaign/space catalogue is configured for live space funding. The public page must continue to show unavailable/neutral funding until real setup is saved.

1. Review the published campaign and agreed contribution target in **Fundraising**, then connect it in the appeal’s **Fundraising** tab.
2. In **Hall layout → Edit floor plan**, select or drag pillars, windows and doors, or use the exact metre fields. Drags and arrow keys move in 5 cm increments; **Shift + arrow** moves 25 cm. The optional **Start a ten-pillar proposal** is a reviewed draft starting point, with **Undo proposed pillars**; it is not a measured plan and is not applied automatically. Check the room, front-right corner, conservatory, clear routes and **3D hall** preview. Save the page when ready. Only mark **Layout checked against a measured plan** after verification; later geometry edits clear that confirmation.
3. In **Spaces & sponsors**, synchronise the catalogue with the agreed saved hall and targets. Finance staff match confirmed payments to spaces; assignments alone do not increase money raised.
4. Choose consented public sponsor/organiser names or **Anonymous**. The public page and TV use the same confirmed allocation totals; private contact details and finance notes are not shown.
5. In **Publish & share**, choose page/landing behavior and share `/space`. In **TV screens**, select **Prayer-space appeal** as everyday/scheduled content when ready. Existing screens are not switched automatically.

Page/layout configuration is stored under `prayer_space_appeal`; Fajr Club uses `fajr_club_page`. Keep real measurements, targets and campaign selection current through their editors.

The public selected-space panel at `#whole-space` now combines the glass visual, funding, permitted names, contribution controls and sharing. The glass uses allocations of confirmed payments, not an organiser’s assignment or an estimated share of campaign totals. Changing a layout draft does not move donations; after saving, review the separate catalogue synchronisation and retained archived-space history.

## Remaining content and operational checks

Founder/committee names and biographies still require JIC’s verified records and approved public text/portraits. No names were invented or inferred from historical trustee lists. See [About-research.md](About-research.md) for the verified history and research limits.

Before announcing a confirmed programme, check its public page, saved timetable and relevant TV preview. Configure actual dates, campaign/catalogue and measured layout through the tools above. Email delivery has not been live-tested by this release guide; verify the intended email flow separately before relying on it.
