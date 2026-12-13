# JIC code and architecture map

For setup, checks and publishing, start with the [README](README.md). This map shows where each job lives. The repository contains the code; published content, server capabilities, feature activation and the deployed commit are separate checks.

## Architecture in one view

```text
GitHub source and validation
  → Vite production build, preview HTML and sitemap
  → Hostinger serves dist/
  → Browser: React → router → layout → page → feature / hook
       ├─ Bundled content and assets
       └─ Supabase client
            ├─ Auth and active account capabilities
            ├─ Postgres policies and database functions (RPCs)
            ├─ Storage
            └─ Edge Functions for guarded backend actions

Other clients: installed web app and TVs here; native Flutter app separately.
Optional providers: reply email, account email, media relay, push and payments.
```

### Repository tree

```text
website/
├── src/
│   ├── main.jsx / App.jsx   startup, providers and routes
│   ├── layouts/             public-site shell
│   ├── pages/               route screens; admin/ holds staff entry and shell
│   ├── components/          shared controls, shell, sections and editors
│   ├── features/            public, portal, Admin and TV features by subject
│   ├── context/             auth, content, appearance, prayer and save state
│   ├── hooks/ and lib/      reusable data hooks, rules and client adapters
│   ├── content/            fallback text, editorial data and route inputs
│   └── styles/              site tokens, layouts and feature CSS
├── public/                  brand, posters, downloads, themes, PWA and TV assets
├── supabase/                schemas, ordered migrations and server functions
├── services/                optional email, media relay and sermon workers
├── scripts/                 validation, previews, brand and build tooling
├── tests/                   model, SQL and browser tests
├── docs/                    feature contracts, operations and release guides
└── .github/workflows/       CI and release artifact preparation
```

## Find the right place to work

| Area                             | Source of truth                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Router and redirects             | [Router](src/App.jsx), [legacy aliases](src/content/pageAliases.js), [About paths](src/content/aboutSections.js), [reusable public sections](src/content/sectionRoutes.js). Published form and managed-page slugs are data, not a separate hard-coded route each.                                                                                         |
| Menus, visibility and search     | [Public nav](src/content/nav.js), [page directory](src/content/pageDirectory.js), [visibility logic](src/lib/pageVisibility.js), [site search](src/lib/siteSearch.js). Crawler/social metadata is separate; see [page previews](docs/public-page-previews.md).                                                                                            |
| Header, Home and public UI       | [Main layout](src/layouts/MainLayout.jsx), [header](src/components/shell/UnifiedHeader.jsx), [Home](src/pages/HomePage.jsx), [Home features](src/features/home/), [site defaults](src/content/site.js), [style ownership](src/styles/README.md).                                                                                                          |
| Navigation and history           | [Navigation context](src/context/NavigationContext.jsx), [navigation history](src/lib/navigationHistory.js), [scroll reset](src/components/shell/RouteScrollReset.jsx).                                                                                                                                                                                   |
| Prayer times and downloads       | [Prayer context](src/context/PrayerTimesContext.jsx), [prayer page](src/pages/PrayerTimesPage.jsx), [Home timetable](src/components/home/HomePrayerCard.jsx), [prayer display rules](src/lib/prayerDisplayState.js), [printed timetable](docs/timetable-downloads.md), [reminders](docs/salah-reminders.md).                                              |
| Forms and service bookings       | [Public form route](src/pages/PublicFormPage.jsx), [Admin Forms](src/features/forms/), [services](src/features/services/), [hall bookings](src/features/bookings/), [Nikah](src/features/nikah/), [funerals](src/features/funerals/), [form API](docs/forms-api.md). A request is not a confirmed place or booking.                                       |
| Learning and youth               | [Education route](src/pages/EducationPage.jsx), [private learning features](src/features/learning/), [Arabic tools](src/features/arabic/), [youth route](src/pages/YouthPage.jsx), [Fajr Club](src/features/fajr-club/). Public learning pages do not grant access to private student records.                                                            |
| Ramadan, projects and giving     | [Ramadan](src/features/ramadan/), [projects](src/features/projects/), [prayer-space viewer and appeal](src/features/prayer-spaces/), [fundraising/finance](src/features/operations/).                                                                                                                                                                     |
| My JIC and account actions       | [Portal route](src/pages/CommunityPortalPage.jsx), [portal features](src/features/portal/), [auth context](src/context/AuthContext.jsx), [account/access features](src/features/access/), [account request](src/pages/AccountRequestPage.jsx), [password help](src/pages/AccountRecoveryPage.jsx), [account setup](src/pages/admin/AccountSetupPage.jsx). |
| Staff Admin, permissions and CMS | [Admin page](src/pages/admin/AdminPage.jsx), [section names and permissions](src/content/adminNavigation.js), [Admin overview](src/features/admin/), [staff accounts](src/components/admin/StaffAccess.jsx), [CMS context](src/context/ContentContext.jsx), [content editors](src/features/content/).                                                     |
| TV, radio and media              | [TV route](src/pages/TvDisplayPage.jsx), [display features](src/features/displays/), [TV backend endpoint](supabase/functions/tv-control/), [radio](src/pages/RadioPlayerPage.jsx), [optional media relay](services/media-relay/).                                                                                                                        |
| Database and validation          | [Browser configuration](src/config/supabase.js), [migrations](supabase/migrations/), [function entry points](supabase/functions/), [server validation](supabase/functions/_shared/), [build settings](scripts/build-settings.mjs), [tests](tests/), [GitHub checks](.github/workflows/).                                                                  |

The public route hub is `/` or `/home`; the main route families are `/prayer-times`, `/worship`, `/services`, `/funerals`, `/education`, `/madrassah`, `/learning/arabic`, `/youth`, `/fajr-club`, `/ramadan`, `/donate`, `/fundraise`, `/fund-a-prayer-space`, `/projects` and `/about`. The [router](src/App.jsx) and its inputs define all routes and aliases, including `/forms/:slug`, `/pages/:slug`, `/portal`, `/account/…`, `/admin`, `/radio`, `/tv179/:screenId` and `/ramadan/display`.

## Trace the main workflows

- **Account access:** Supabase session → active profile and explicit capabilities → My JIC/Admin → server rechecks on protected reads and writes. Account-directory groups can overlap. They are labels, not grants. Account sections can narrow an existing account experience; they cannot grant access to another family or to staff work. Outgoing account mail is a separate feature, off by default. See the [account journey](docs/jic-account-journey.md).
- **Forms:** published questions → public validation/submission → private response record → authorised staff view. The unified builder uses [`custom-forms`](supabase/functions/custom-forms/); [`submit-form`](supabase/functions/submit-form/) is the existing compatibility path. Use **Admin → Forms → Live → Open form → Responses** to review submissions. A form that opens does not prove it saves, and a response does not imply an email was sent.
- **Content and times:** Admin drafts → explicit Save or Publish → stored values → public content/prayer providers → visible pages or displays. Some staff actions have their own explicitly labelled controls; normal form edits do not create writes until saved. Check the approved timetable/publication rather than inventing missing times.
- **Prayers and displays:** the same published times support the public timetable, Ramadan, downloads and TV views. [Scene editor](src/features/displays/SceneEditor.jsx) and [canvas](src/features/displays/SceneCanvas.jsx) share layout geometry; [device inputs](src/features/displays/DeviceInputs.jsx) and [operator output](src/features/displays/SessionOutput.jsx) handle different jobs. Public screen settings, paired-display and staff privileges are distinct.
- **Giving and attendance:** pledge/enquiry, confirmed payment and ledger allocation are different states. The Fajr invitation, verified check-in and a child’s private progress are also different features. Check the [prayer-space guide](docs/prayer-space-appeal.md) and [Fajr attendance notes](docs/2026-12-11-fajr-attendance.md) before changing these journeys.

### Backend function directory

| Function                                                                                                    | Job                                                                            |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [`custom-forms`](supabase/functions/custom-forms/)                                                          | Versioned public form reads and controlled submissions/actions                 |
| [`submit-form`](supabase/functions/submit-form/)                                                            | Built-in form compatibility                                                    |
| [`request-access`](supabase/functions/request-access/) / [`manage-user`](supabase/functions/manage-user/)   | Account request intake / authorised account, setup and staff access operations |
| [`ramadan-request`](supabase/functions/ramadan-request/)                                                    | Ramadan sponsorship request intake                                             |
| [`salah-reminders`](supabase/functions/salah-reminders/) / [`push-worker`](supabase/functions/push-worker/) | Web reminder delivery / optional workspace push                                |
| [`tv-control`](supabase/functions/tv-control/)                                                              | Displays, scenes, pairing, settings and presentations                          |
| [`payment-webhook`](supabase/functions/payment-webhook/)                                                    | Optional payment-provider callback/reconciliation                              |

For mobile sharing see [Flutter backend contracts](docs/flutter-shared-backend.md). For staged functionality and migration ordering consult the [integration notes](docs/MERGE-STATUS.md), not the existence of a folder or an old release log.
