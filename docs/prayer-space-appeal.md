# Prayer-space appeal

The public page is `/fund-a-prayer-space`, linked from **Our Masjid Project** and the homepage. It uses the existing JIC header, page visibility, metadata, donation service and fundraising accounts.

## Design and geometry

The proposed interior uses smooth warm-grey stone, restrained smooth timber details, bronze reveals and matching eight-point lighting on the ceiling and pillars. The wudu photograph supplies the material and lighting reference. The hall proposal contains no acoustic slat wall treatment.

`src/features/prayer-spaces/layout.js` is the single geometry source for the rotatable hall, floor plan and individual-space section. Dimensions are in metres. The initial **18 × 12.6 × 2.7 m** room and **0.75 × 1.2 m** modules with **1.35 m** row pitch are explicitly unmeasured study assumptions. They are not a surveyed capacity or an approved circulation plan.

The model has three middle columns and two nearer side columns, approximate left windows and right glazed openings. Selection excludes all rectangles intersecting the modelled columns, their buffers, perimeter/through circulation and door approach reservations. Double door leaves are drawn at half the opening width. The default currently yields **113 example positions**; all displayed counts are calculated, never hard-coded to a fundraising target.

The native page lets the visitor change the study's room width, depth, height, module width/depth and row pitch. Those changes stay local and reset temporary contributions. Structural/opening coordinates still require a survey. Shared links contain only six bounded layout values and a space ID; no donor or payment information is encoded.

Before approving a real layout, replace the assumptions with a measured room outline, column centres and finished sizes, door positions and swings, window locations, finished ceiling levels and the agreed circulation/seating arrangements. Keep these in `layout.js` or a reviewed successor data source so every view remains consistent.

## Images

Assets are local WebP files in `public/images/prayer-spaces`:

- `hall-proposed.webp`: generated architectural proposal based on the supplied hall views and latest material direction.
- `hall-current.webp`: wider reconstruction of the current unfinished hall, labelled as a reconstruction on the page.
- `wudu-reference.webp`: the supplied wudu-area photograph, resized for the website.

The imagery is a design presentation, not a photogrammetric measurement source. The mathematical selector is presented separately from the image rather than suggesting its overlay has been calibrated to surveyed positions.

## Confirmed campaign data

Staff with content permission can use **Admin → Fundraising → Prayer-space appeal settings** to:

- Show or hide the homepage feature.
- Link an existing published fundraising campaign.
- Set an approved sponsorship amount and confirmed campaign space count when available.

Configuration is stored as JSON under the `prayer_space_appeal` page-content key. No donation balance is stored there. The page reads confirmed campaign totals through the existing `public_community_campaigns` RPC. Unavailable, unpublished or invalid campaign data never becomes a fabricated zero balance. Linking a campaign does not allocate its donations to individual spaces.

Real donation and fundraiser actions use the existing `/donate`, `/fundraise/:slug` and `/fundraise/new` routes and respect their visibility settings. General JIC donations retain their existing general charitable purpose. This feature does not add a payment processor, new banking instructions, payment mutations or unreviewed database migrations.

## Sponsorship preview

The selector's colours and amounts are explicitly illustrative. `demo.js` seeds up to 24 fully funded examples and one £350 example against a £1,000 unit target. The example campaign goal follows the number of generated modules. Temporary contributions are held in React memory only and reset on reload. They do not create finance records, reservations or a real fundraiser.

The preview supports partial amounts, completing the remaining balance, a full available space, undo and reset. Integer-pence arithmetic prevents overfunding. Review commits are idempotent within a dialog, and the temporary ledger is bounded to 100 entries. Any future real allocation feature must use a server-owned allocation ledger tied to confirmed payments and reversals; it must not infer space funding from an aggregate campaign total.

## Verification

The new geometry, share-link parsing, exact-pence preview logic, campaign configuration, navigation and metadata have automated tests. `npm run validate` remains the required repository gate. Browser checks cover linked 3D/floor-plan selection, model rotation, full-space example completion and undo, dimensions retained in shared links, and the phone layout with searchable slots, plan zoom/pan and the selected-space shortcut.

The feature is lazy-loaded. Its 3D diagrams use local SVG geometry and need no WebGL, external model service or third-party image CDN. The homepage imports the small configuration and campaign hook without loading the visualiser.

## Publication

A repository update is distinct from a verified Hostinger deployment. Follow `docs/WEBSITE-RELEASE.md` for the hosting setup already assigned to the domain. Test-key validation builds must never be uploaded to the production website. The separate private design preview uses backend-free stubs and is not the production donation system.
