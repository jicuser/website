# Prayer-space appeal

The public page is `/fund-a-prayer-space`, with the short link `/space`. It uses the existing JIC header, page visibility, donation service and fundraising accounts. The same hall explorer is embedded under **Main prayer hall → Explore & fund** on `/projects?area=main-prayer-hall` when the appeal is visible. The standalone appeal and optional homepage feature remain available.

## Staff editing and publication

Use **Admin → Projects & fundraising → Prayer-space appeal**, at `/admin?section=prayer_space`. Staff with content permission can edit the page, layout and publication settings. Finance or fundraising staff can open **Spaces & sponsors** without gaining content-editing permission. Each sponsorship action also checks its own server-side permission.

The editor has five tabs:

- **Page & images**: title, introduction, hero image, captions, optional current-hall image, material sections and detail images.
- **Hall layout**: an editable floor plan, 3D preview and exact measurement fields for the room, prayer spaces, pillars, windows, doors and clear routes.
- **Fundraising**: an existing public campaign, an approved full-space sponsorship amount and a confirmed campaign space count when available.
- **Spaces & sponsors**: synchronise the saved space catalogue, assign fundraising organisers, match confirmed payments and manage public-name consent. Finance permission is required to allocate or correct payments; finance or fundraising permission is required to assign organisers.
- **Publish & share**: include the feature on the regular homepage, optionally make the appeal the website landing page and copy `/space`. Page visibility remains at `/admin?section=visibility`.

Page, layout and campaign settings are stored at the `prayer_space_appeal` content key through the existing permission-checked content save. `homeEnabled` controls the regular-home feature. `landingEnabled` defaults to false and takes effect only after staff save it. Page copy is under `page`; shared geometry is under `layout`. Sponsor identities and allocation records use the separate private ledger, never public page content.

When `landingEnabled` is true and the appeal page is visible, ordinary website visits to `/` show the appeal. A **Main website** link opens `/home`, which continues to show the existing homepage, prayer times and community content. `/home` uses the original home content and section records; it is not a second editable homepage. Home editing previews use `/home?preview=1` so the landing switch cannot hide the page being edited. Turning off the appeal page or the landing option restores the regular home at `/`. Installed/bookmarked app display keeps its existing home behavior.

## Short links and metadata

`/space` redirects with history replacement to `/fund-a-prayer-space`. `/space?space=A-001#whole-space` opens the selected-space panel. One syntactically valid space ID is retained and checked against the saved layout. Only `#explore-spaces`, `#whole-space` and `#space-design` anchors are retained; other query parameters, duplicate IDs, dimensions, redirect URLs and navigation state are discarded. Shared links cannot alter approved geometry or carry private donation information.

The alias shares the appeal's visibility, content and canonical metadata. `/home` is a separate render route with the homepage's canonical identity; it deliberately does not redirect to `/`. Build output includes HTML documents for both addresses with canonical links, and neither alias gets a duplicate sitemap entry. Runtime appeal metadata uses the staff-saved title, introduction and hero image, including when the appeal renders at `/`.

## Design and geometry

The proposed interior uses smooth warm-grey stone, restrained timber details, bronze reveals and matching eight-point lighting on the ceiling and pillars. The wudu photograph informs the finish direction. The public page presents the finished hall and selected design details; it does not add reference-photo or editing controls to the donor journey.

`src/features/prayer-spaces/layout.js` is the single geometry source for the rotatable hall, floor plan and individual-space section. Dimensions are in metres. Initial dimensions and structural locations are assumptions inferred from the supplied photographs, not a measured survey. Staff can update them in the editor and identify a measured layout when appropriate. Counts are generated from the saved geometry and remain separate from any staff-confirmed campaign space count.

The selectable rectangles exclude modelled columns and their buffers, enabled circulation reservations and door approaches. Window and door coordinates follow the same model in each view. The default does not invent a central aisle; staff can enable or change circulation as required. Before approving a real capacity, verify the room outline, column centres and finished sizes, door positions and swings, window locations, finished ceiling levels and the agreed circulation/seating arrangements against a measured plan.

The public visitor can select a space, search by ID, switch between 3D/floor-plan/list views, rotate the hall and zoom the plan. The single **Your prayer space** panel at `#whole-space` combines the full-height glass visual, dimensions, confirmed funding, permitted sponsor/organiser names, contribution choices and sharing. Rotation, layer separation and building-service controls remain inside that panel. Selection does not reserve a prayer place.

### Editing the plan

In **Hall layout → Edit floor plan**, select or drag a pillar, window or door. Drag movements and arrow keys use 5 cm increments; **Shift + arrow** moves 25 cm. Use the adjacent fields for exact coordinates and dimensions in metres. Open the room-size, front-wall/conservatory and clearance sections for the surrounding geometry; **3D hall** previews the same draft.

**Start a ten-pillar proposal** offers an explicit review before replacing the draft pillars with two rows of five. **Undo proposed pillars** restores the previous pillars in the current editor. This is an unmeasured starting arrangement, not a survey or an automatic change to an existing hall. All edits remain local until the page is saved. Geometry changes clear **Layout checked against a measured plan**; re-confirm only after checking the real plan. After saving geometry, review **Spaces & sponsors → Use saved hall spaces** separately so retired space records keep their history.

## Project areas and scans

**Admin → Projects & fundraising → Project areas**, at `/admin?section=projects`, controls the area titles, descriptions, order, status, dates, photos and visibility stored under `masjid_project_stages`. Public visitors choose a **Floor or area** in one workspace. Main prayer hall includes the appeal; its plan and funding are edited through the linked prayer-space editor rather than a second project model.

Each area can have its own valid public Polycam capture link or embed code. Select **Publish this area’s 3D walkthrough** and save to expose it, independently of whether the building work is completed. The public **3D walkthrough → Load 3D walkthrough** action explicitly loads Polycam. A scan does not automatically calibrate or replace the editable hall geometry. Existing legacy captures without a publication flag keep their previous completed-area behavior until edited and saved.

## Images

Default assets are local WebP files in `public/images/prayer-spaces`:

- `hall-proposed.webp`: generated architectural proposal based on the supplied hall views and material direction.
- `hall-current.webp`: wider reconstruction of the unfinished hall; the public current-image panel is off by default.
- `wudu-reference.webp`: the supplied wudu-area finish reference, retained as an asset rather than displayed in the public appeal.

Staff can replace the public image fields through the editor. Imagery is a design presentation, not a measurement source. The mathematical selector remains separate from the photograph rather than implying a calibrated image overlay.

## Confirmed campaign data and giving

The page reads campaign totals through `public_community_campaigns` and per-space funding through `public_prayer_space_funding`. The linked campaign must match the saved slug, have public `published` or `closed` status, expose valid integer-pence totals and pass the site's visibility settings. Unavailable or invalid data is never converted to a fabricated balance, funded-space count or allocation.

Real donation and fundraiser actions use the existing `/donate`, `/fundraise/:slug` and `/fundraise/new` routes. The new-fundraiser action requires both the fundraising section and the creation route to be visible. A published campaign retains its existing bank/payment reference; a closed campaign can show progress but does not offer a new campaign contribution. General JIC donations retain their existing purpose and reference. Selected space IDs never become bank references or evidence that a space is funded.

The allocation ledger already exists in `private.prayer_space_catalog` and `private.prayer_space_allocations`, backed by migration `20261130035524_prayer_space_sponsorship_ledger.sql`. **Use saved hall spaces** synchronises the saved IDs and target while retaining archived records. Finance staff match received campaign payments from the existing `community_payments` ledger to spaces; assignments alone do not increase funding. Payments may be split without counting the same amount twice. Voided allocations and reversed payments are excluded from public totals.

The public glass fills from the carpet towards the ceiling according to that space’s confirmed allocation total. Names appear only with recorded publication consent; otherwise visitors and TV screens see **Anonymous**. Private contact details, payment references and finance notes are not exposed. Missing funding configuration remains neutral, rather than claiming a real zero balance. Linking a campaign or making a contribution does not automatically allocate the gift to the selected space. This release reorganises the existing experience; it adds no payment processor or new ledger migration.

## Verification

Automated tests cover geometry, draft feature movement, the explicit pillar proposal, space-only sharing, funding/privacy rules, content settings, project selection/walkthroughs, visibility and the regular-home preview boundary. `npm run validate` remains the repository release gate. Browser review should cover linked hall/space selection, the combined mobile panel, project switching, admin draft edits and saving, and landing-page behavior.

The appeal visualiser is lazy-loaded and uses local SVG geometry without WebGL or an external model service. Optional project walkthroughs connect to Polycam only after a visitor loads them. The regular homepage imports the feature's configuration and public campaign hook without loading the visualiser.

## Deployment

A repository update is distinct from a verified Hostinger deployment. Follow `docs/WEBSITE-RELEASE.md` for the hosting setup assigned to the domain. Test-key validation builds must never be uploaded to production. The separate private design preview uses backend-free stubs and is not the production donation system.
