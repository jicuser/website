# Prayer-space appeal

The public page is `/fund-a-prayer-space`. It uses the existing JIC header, page visibility, donation service and fundraising accounts. Its entry appears under **Our Masjid Project**, in the compact website menu and in the optional homepage feature.

## Staff editing and publication

Staff with content permission use **Admin → Website content → Prayer-space appeal**, at `/admin?section=prayer_space`. This is one dedicated editor for the page, hall layout, campaign configuration and publication options. The Website pages catalogue and public staff bar open this editor for the appeal; Fundraising also provides a shortcut for staff who have content permission.

The editor has four tabs:

- **Page**: title, introduction, hero image, image captions, optional current-hall image, material sections and detail images.
- **Hall layout**: room and prayer-space dimensions, columns, windows, doors and circulation, with a linked visual preview. Settings are saved for all visitors rather than being visitor-editable URL overrides.
- **Fundraising**: an existing public campaign, an approved full-space sponsorship amount and a confirmed campaign space count when available.
- **Publish**: include the feature on the regular homepage and optionally make the appeal the website landing page. Existing visibility is managed at `/admin?section=visibility`; no second page-visibility state is introduced.

All settings are stored as versioned JSON at the `prayer_space_appeal` content key through the existing permission-checked content save. `homeEnabled` controls the regular-home feature. `landingEnabled` defaults to false and takes effect only after staff save it. Page copy is under `page`; the shared geometry is under `layout`.

When `landingEnabled` is true and the appeal page is visible, ordinary website visits to `/` show the appeal. A **Main website** link opens `/home`, which continues to show the existing homepage, prayer times and community content. `/home` uses the original home content and section records; it is not a second editable homepage. Home editing previews use `/home?preview=1` so the landing switch cannot hide the page being edited. Turning off the appeal page or the landing option restores the regular home at `/`. Installed/bookmarked app display keeps its existing home behavior.

## Short links and metadata

`/space` redirects with history replacement to `/fund-a-prayer-space`. `/space?space=A-001` retains one syntactically valid selected-space ID. The page validates that ID against its saved layout. Only the known `#explore-spaces` and `#space-design` anchors are retained; other query parameters, duplicate IDs, dimensions, redirect URLs and navigation state are discarded. Shared links therefore cannot alter the approved room geometry or carry private donation information.

The alias shares the appeal's visibility, content and canonical metadata. `/home` is a separate render route with the homepage's canonical identity; it deliberately does not redirect to `/`. Build output includes HTML documents for both addresses with canonical links, and neither alias gets a duplicate sitemap entry. Runtime appeal metadata uses the staff-saved title, introduction and hero image, including when the appeal renders at `/`.

## Design and geometry

The proposed interior uses smooth warm-grey stone, restrained timber details, bronze reveals and matching eight-point lighting on the ceiling and pillars. The wudu photograph informs the finish direction. The public page presents the finished hall and selected design details; it does not add reference-photo or editing controls to the donor journey.

`src/features/prayer-spaces/layout.js` is the single geometry source for the rotatable hall, floor plan and individual-space section. Dimensions are in metres. Initial dimensions and structural locations are assumptions inferred from the supplied photographs, not a measured survey. Staff can update them in the editor and identify a measured layout when appropriate. Counts are generated from the saved geometry and remain separate from any staff-confirmed campaign space count.

The selectable rectangles exclude modelled columns and their buffers, enabled circulation reservations and door approaches. Window and door coordinates follow the same model in each view. The default does not invent a central aisle; staff can enable or change circulation as required. Before approving a real capacity, verify the room outline, column centres and finished sizes, door positions and swings, window locations, finished ceiling levels and the agreed circulation/seating arrangements against a measured plan.

The public visitor can select a space, search by ID, switch between 3D/floor-plan/list views, rotate the hall, zoom the plan and inspect a full-height space section. Selection is an exploration and sponsorship aid; it does not reserve a prayer place.

## Images

Default assets are local WebP files in `public/images/prayer-spaces`:

- `hall-proposed.webp`: generated architectural proposal based on the supplied hall views and material direction.
- `hall-current.webp`: wider reconstruction of the unfinished hall; the public current-image panel is off by default.
- `wudu-reference.webp`: the supplied wudu-area finish reference, retained as an asset rather than displayed in the public appeal.

Staff can replace the public image fields through the editor. Imagery is a design presentation, not a measurement source. The mathematical selector remains separate from the photograph rather than implying a calibrated image overlay.

## Confirmed campaign data and giving

The page reads confirmed campaign totals through the existing `public_community_campaigns` RPC. A linked campaign must match the saved slug, have public `published` or `closed` status, expose valid integer-pence totals and pass the site's fundraising visibility settings. The homepage uses the same checks. Unavailable or invalid data is never converted to a fabricated balance, funded-space count or sponsorship allocation.

Real donation and fundraiser actions use the existing `/donate`, `/fundraise/:slug` and `/fundraise/new` routes. The new-fundraiser action requires both the fundraising section and the creation route to be visible. A published campaign retains its existing bank/payment reference; a closed campaign can show progress but does not offer a new campaign contribution. General JIC donations retain their existing purpose and reference. Selected space IDs never become bank references or evidence that a space is funded.

The public page has no illustrative donation ledger, seeded funded-space colours or pretend payment completion. Linking a campaign does not allocate its aggregate donations to individual spaces. Any future real allocation feature requires a server-owned ledger tied to confirmed payments and reversals. This feature adds no payment processor, banking mutation or database migration.

## Verification

Automated tests cover geometry, space-only sharing, approved campaign handling, content settings, route and visibility policy, admin search, canonical metadata and the regular-home preview boundary. `npm run validate` remains the repository release gate. Browser review should cover linked 3D/floor-plan selection, model rotation, mobile selection, donation instructions, saving the admin tabs and switching the landing option on and off.

The appeal visualiser is lazy-loaded. It uses local SVG geometry and needs no WebGL, external model service or third-party image CDN. The regular homepage imports the feature's configuration and public campaign hook without loading the visualiser.

## Deployment

A repository update is distinct from a verified Hostinger deployment. Follow `docs/WEBSITE-RELEASE.md` for the hosting setup assigned to the domain. Test-key validation builds must never be uploaded to production. The separate private design preview uses backend-free stubs and is not the production donation system.
