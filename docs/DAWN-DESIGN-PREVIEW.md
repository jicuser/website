# JIC dawn design preview

The review gallery is available at `/design-preview/index.html`. It contains **69 proposed screens**: 31 public website screens, 11 member-account screens and 27 staff screens. The outer **Page coverage** panel maps the existing navigation and routes to their design family. These are proposals, not replacements for the live pages.

The palette and illustration treatment extend the existing Rijal ul Fajir page: deep teal, warm cream, muted green and gold, with restrained arch artwork. Public pages use a warm introduction; reading pages prioritise the text; members see personal progress; staff see compact lists, filters and grouped tasks. Similar pages share layouts without duplicating competing navigation.

## Review

Choose **Public website**, **Member accounts** or **Admin**, then a screen. The URL hash preserves the selected screen, for example `#child-home` or `#accounts`. **Desktop** renders an actual 1120px viewport and **Phone** an actual 390px viewport; the outer frame scales to fit the available space. The screen itself receives a real responsive viewport. The overview board is provided separately at `/design-preview/overview.html`.

Key examples:

- Home: a compact prayer strip, four useful destinations and community updates.
- Hall, Nikah and Ramadan: dates → details → review.
- Fund a Prayer Space: the existing hall photograph and clear contribution choices. No new floor geometry is invented.
- Rijal ul Fajir: holiday dates, parents staying, children’s breakfast and optional member progress.
- Child member home: independent member account and progress, without madrasah enrolment.
- Accounts: one names list with type/status filters, then the selected person’s settings.
- Account sections: enable a section, open it and choose the contents; family connections remain distinct from record access.
- Staff home: six clear groups with a small attention area.
- TV: screen selection, content and layout beside the preview.

## Preview behaviour

The gallery is explicitly marked **Design preview · example content** and `noindex,nofollow`. It does not use the application’s authentication, Supabase, payment, message or account APIs. The examples use illustrative names and record statuses. Forms do not submit; optional actions provide preview-only feedback. Input and selections remain local to the current screen and are discarded on navigation.

The interactive examples include page/area navigation, exact phone/desktop viewports, account search and filters, nested section switches, a dates/details/review booking flow, and a reversible daily progress step. Other optional actions deliberately stop at preview-only feedback.

Assets are first-party: two existing JIC logo SVGs are copied into the preview directory, and the real current-hall image is referenced from `/images/prayer-spaces/hall-current.webp`. There are no third-party scripts, fonts or trackers.

The preview assets use stable filenames. The scoped hosting headers require revalidation, and revisioned asset/frame URLs clear previously cached versions. When updating these assets, advance the `v=20261210-3` revision in the gallery, screen and overview entry points together.

## Verification

`tests/browser/dawn-design-preview.spec.mjs` covers all 69 rendered phone screens, no horizontal overflow, explicit example/noindex labels, exact device viewports, shareable selection, preserved keyboard focus, selected-person navigation, nested visibility choices, booking review and local progress. It also asserts no backend requests or writes.

Static verification checks every catalog entry has a renderer, every screen produces its expected identifier, all internal preview targets exist, and local assets are present. Browser verification is run in the project’s CI environment where Chromium is available.
