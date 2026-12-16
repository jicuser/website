# Jamatia Islamic Centre website

One React/Vite project for the **public website**, **My JIC**, **staff Admin** and **masjid displays**. GitHub holds the source, Hostinger serves the built website, and Supabase provides accounts, data, storage and server functions. The native Flutter app has its own codebase and shares selected [backend contracts](docs/flutter-shared-backend.md).

For the visual system, every page family and who should see each hub, use the [website design map](docs/jic-design-map.md).

## Start here

| I want to…                                                     | Go to                                                                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Edit prayer times, posters, events, notices or published pages | Use the website’s `/admin` area with the relevant permission. See the [editing guide](docs/editing.md). |
| Check enquiries, forms or account setup                        | [Forms and staff access](docs/forms-and-staff.md) · [account journey](docs/jic-account-journey.md)      |
| Find a page, feature, function or folder in the repo           | [Code and architecture map](CODEBASE_MAP.md)                                                            |
| Set up a TV, screen or presentation                            | [TV display guide](docs/tv-display.md)                                                                  |
| Build, release or roll back the website                        | [Website release guide](docs/WEBSITE-RELEASE.md) · [backend compatibility notes](docs/MERGE-STATUS.md)  |

## What’s in the website

- **Public:** prayer times, Jummah, radio, events, worship, bookings and enquiries, classes and Madrassah, the Arabic playground, Fajr Club, Ramadan, giving and Fund a Prayer Space. `/home` always opens the regular homepage; the root `/` can show the appeal if it is configured as the landing page.
- **My JIC** (`/portal`): password sign-in, account requests, personal plans and eligible family, learning, forms and finance features. An active account and the right permissions still matter.
- **Staff Admin** (`/admin`): accounts and access, content and posters, forms and bookings, prayer times and displays, events, fundraising and finance. Directory labels and dashboard visibility do not grant permissions.
- **Screens and mobile:** `/tv179` and screen-specific displays, the Ramadan board, the installed browser app and optional reminders. A feature in source does not prove its production setup or availability.

Use Admin for day-to-day content. Use a GitHub branch for layout and behaviour changes. Published CMS content can override code defaults; editing a default does not necessarily change a published page.

## Accounts and hubs

Everyone uses the same My JIC sign-in. A person can have more than one hub, but a visible hub or a directory label does not give them access to records. The server still checks permissions, class assignments and verified family links.

- **Account requests:** the applicant requests an account; an authorised reviewer decides access. If approval pauses, check the existing request rather than opening another account. In **Website Admin → Accounts**, an authorised admin creates the username and password. Normal setup does not use email or a private link. See the [account journey](docs/jic-account-journey.md) for the request queue and existing accounts.
- **Madrasah and service teams:** see the [access design](docs/jic-madrasah-access-design.md) for the proposed split between teaching, family access, service enquiries and centre-wide administration. The proposed service queues and grants are not available just because they are documented here.
- **Prayer-space giving:** the hall illustration and numbered giving map have different jobs. Keep existing numbered references tied to their approved places when changing geometry; do not silently renumber an active campaign.

## Run locally

Use the Node version in [`.nvmrc`](.nvmrc) (Node 24). Copy the example once, then set the **development or staging** Supabase URL and public browser key in `.env.local`.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open **http://localhost:3000**. In GitHub Codespaces, run the same dev command and open forwarded port **3000**; the development container already runs `npm ci`. Missing Supabase URL/key prevents normal startup. The public fallback content is for unavailable or unpublished records when the client is configured, not a substitute for configuration.

Never commit `.env.local` or put service credentials in a `VITE_*` variable. Frontend settings are public and baked into the build. Keep account email, broad workspace and other staged flags off unless that specific service has been reviewed and enabled. JIC’s current account workflow does not rely on outgoing email.

## Check changes before release

For a configured development project, run `npm run validate`. It runs ESLint, TypeScript, the Node test suite and the production build. For a local, **non-deployable** validation build without a backend connection, use the same placeholders as CI:

```sh
VITE_SUPABASE_URL=https://ci-validation.supabase.co \
VITE_SUPABASE_ANON_KEY=sb_publishable_ci_validation_only \
JIC_PUBLIC_PREVIEWS=off npm run validate
```

Browser tests use local fixtures rather than live member records. Install browsers once, then choose the suite relevant to your change:

```sh
npx playwright install chromium webkit
npm run test:browser
npx playwright test --config playwright.mobile.config.mjs
npx playwright test --config playwright.forms.config.mjs
```

The main suite checks Chromium, the mobile configuration checks selected pages in WebKit, and the forms configuration uses test-only workspace/certificate flags. To check formatting, use `npm run format:check`; `npm run format` rewrites files.

## Publish to Hostinger

Build and publish the contents of `dist/`, including the supplied `.htaccess` for route refreshes. GitHub’s [Prepare website release workflow](.github/workflows/website-release.yml) builds an artifact; it does **not** deploy it. Confirm the existing Hostinger setup and record the commit actually served. Do not take a merge, a green build or a static Git copy as proof of a live release. Check the commit Hostinger actually deployed and test the changed page on the public domain. An account repair can also require a separate Supabase function release; publishing the website does not update it.

Follow the [release and rollback guide](docs/WEBSITE-RELEASE.md). Check [backend compatibility](docs/MERGE-STATUS.md) before applying migrations or enabling flags; older workspace instructions are not a rollout plan for the current database.
