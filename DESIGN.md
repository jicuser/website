# JIC website design

## Direction

A welcoming public website for a real community centre: worship, learning, practical support and personal account access. Calm reading surfaces, clear headings and focused service sections make those journeys easy to understand on a phone. Navy, pearl surfaces and restrained gold accents form one visual language across navigation, page actions, service cards and the member portal.

Reference: https://uselabbaik.com, inspected on 18 October 2026 alongside the supplied mobile captures. The reference informs spacing, hierarchy and graphics. JIC is a public masjid website: its homepage prioritises prayer, current activities and practical support rather than a software sales story. JIC retains its navy-and-gold identity, with glass on the photographic homepage and transient overlays. Its software pricing, product illustrations, logos and automation claims are not part of JIC's design.

## Inner-page tokens

| Role           | Light theme | Dark theme |
| -------------- | ----------- | ---------- |
| Page           | `#f4f5f7`   | `#0d1724`  |
| Surface        | `#fffefa`   | `#152335`  |
| Primary text   | `#182d43`   | `#eff3f8`  |
| Secondary text | `#536174`   | `#bac6d5`  |
| Brand gold     | `#805b21`   | `#e3bb70`  |

These are JIC implementation choices. The reference branding extraction reported `#FAF8F3`, `#00A892`, DM Sans and Amiri; Inner pages use the native system sans-serif stack with a shared type scale. The approved script wordmark and homepage display title keep their existing fonts.

## Components and ownership

- `HomePage` retains published prayer, event, poster and livestream behaviour.
- `features/services` owns the CMS-aware searchable service catalogue and reusable directory.
- The homepage uses four compact help/reading shortcuts and a three-row events/programmes feed. The Community Hub shows major services directly, followed by worship and account resources; it owns full service search. Shared poster identities merge event/poster entries without dropping recurring event dates.
- `portal.css` owns member sign-in/workspace geometry.
- `features/admin` owns permission-aware task discovery and staff overview states.
- `theme.css` owns semantic colours; individual component styles own geometry.
- `liquid-glass.css` owns shared controls and surfaces. Gold borders and a subtle tint identify selected choices; filled primary actions are reserved for the next step. Solid mode and reduced transparency remain supported.

Staff navigation groups tasks behind disclosures and search, with one account menu. Section IDs, permissions and unsaved-change checks remain stable.

The TV workflow is screen → display section → design and colours → individual items → review → save. Layout proposals compare the current draft with a proposed design; the final review compares a saved snapshot with the actual draft. Midnight, Pearl and Forest are validated TV-only palettes. Colour choices do not alter poster artwork or the staff interface theme.

Use real destination links and content. Empty records remain empty; an enquiry is not a booking confirmation. Public guidance stays available before account creation where the existing service supports it.

## Responsive and interaction rules

Public sections align to a shared 1120px content width with fluid 16–32px gutters. A single homepage flow owns compact 32px section gaps; other page sections use 24–40px gaps; cards use shared padding and keep actions aligned without forcing fixed heights on phones. Related fields stay close together, while separate tasks have larger group gaps. Homepage programme cards show the poster, schedule and a direct details link; extended descriptions remain on the programme page.

Sections use centred reading widths; short destination choices use two columns on phones, while detailed records use full-width rows. Essential Janazah/Nikah links remain above prayer details on mobile. Controls have at least 44px targets; mobile text inputs use 16px to avoid browser focus zoom. Directory filters remain keyboard accessible. Optional staff guidance uses native details controls. Daily reminders appear on the homepage, timetable views and Worship landing page; readers remain distraction-free. Mobile search and appearance controls live in the menu; the expanded prayer panel shows a single timetable with a close control. Respect reduced motion and preserve saved appearance choices; new visitors start in the light theme.

## Assets

The mosque photograph is JIC's existing `/optimized/jic-aerial-sunset.webp`. Existing programme posters retain their original files for viewing/download.

## Compact navigation and guided help

The public menu has five roots: Home, Salah Times, Worship, Community Hub and About JIC. Education, Madrassah, Youth, Ramadan and Get involved remain independent working routes under the Hub. Existing section definitions remain available to editors and page tabs; menu labels/order and page visibility still use existing CMS settings.

`features/guidance` owns static, branch-validated public guidance and its renderer. Each route leads to a checklist or an existing destination before any optional submission. Choices stay in component memory, reset on route departure/pagehide and never enter storage, analytics, query parameters or a staff inbox. The urgent/specialist links are always visible on support and family pages. This is signposting, not diagnosis or an automated eligibility decision. The release does not add confidential case handling, CV-review appointments or live vacancies.

Nikah, funeral and volunteer pages show one selected content section at a time. Stable anchors select preparation, questions and enquiry views. The original managed form schema and submission flow load only when the enquiry is selected; legacy community enquiries remain at `/services/community#enquire` and `/forms/community-enquiry`.

Support, family and careers headings use the existing page editor, once per page. Journey branches live in reviewed source data; they are not executable CMS content. New pages can be hidden with the existing visibility controls, and hidden destinations are filtered from the Hub, search and guide result links.

External resources use clearly labelled NHS, GOV.UK and National Careers Service destinations. Core source pages were checked on 24 October 2026. They are external resources, not services promised by JIC. No database migration is needed for this public navigation and guidance release.

## Page consistency review

Inner pages use a pearl or navy canvas, with one heading scale, restrained gold selection states and consistent borders. The photographic background remains on Home. Main content follows a short introduction, direct choices, selected details and optional related content. Text and controls sit on high-opacity surfaces; the glass preference adds a small amount of transparency without placing reading text over a full-page photograph.

### Fajr-inspired page family

`styles/journey-design.css` carries the Fajr page's deep teal, warm gold and serif heading style into public service and learning pages. Use `jic-journey` on the page root, `jic-journey-hero` on the existing introduction, `jic-journey-panel` on a bounded tool or selected content section, and `jic-journey-switch` on a compact choice row. Introductions remain short, with practical actions above secondary information. These classes do not change account permissions, published content, enquiry forms or payment behaviour.

Community Hub keeps search and urgent service links before its filtered directory. Nikah puts booking choices together and keeps venue groups inside one panel. Funeral support keeps calling and arrangements first; a facility without a published photograph uses its compact icon and description instead of an empty image area. Ramadan keeps its live countdown, prayer timetable, meal information and reading tools, with closer spacing and shared surfaces.

Glass panels use at least 91% of the semantic surface colour. The solid appearance preference, reduced transparency and increased contrast restore opaque surfaces and remove blur. Decorative hero lines are non-interactive. Narrow layouts preserve 44px controls and readable type; the content, filters and existing deep links keep their original meaning.

Support, family and careers pages use compact topic buttons followed by one selected description and a Guide me action. Temporary choices and answers remain in component memory and reset on departure. Youth and Madrassah destinations use short cards; extra Madrassah background is expandable. Programme notices are compact rows with the original full poster viewer. Giving groups the amount selection and bank information without a duplicate hero action; single-option Ramadan pages avoid linking to themselves. Reading controls are expandable, and prayer overlays start hidden on inner pages outside the main timetable views.

The public page-family review covers narrow phones, standard phones and desktop layouts in both themes, plus guidance, form, menu, reading-preference and poster-publishing behaviour. This is presentation and navigation work; there is no database migration or change to payment collection.

## Guided forms

The Janazah page uses a short introduction, direct call/arrange actions and three small shortcuts for facilities, daily prayer times and the existing Janazah prayer guide. Five larger facility cards use editable photos with icon fallbacks. The funeral page editor selects one facility at a time, with photo, caption and visibility controls reflected in its preview. No stock photographs stand in for JIC facilities.

Funeral requests use the published, versioned `funeral-enquiry` form in one journey. The questions cover the requested service, when the person passed away, their location and collection needs, with specific transport/facility follow-ups and contact details last. Planning-ahead requests skip the deceased/collection questions. Existing form closure, staff routing, server validation and historical responses remain authoritative; the receipt does not confirm arrangements. Migration `funeral_booking_questions` upgrades an unchanged existing funeral form and stops if there are custom questions or unpublished changes.

Public built-in and custom forms use `SmartForm`: short steps, the existing published conditional rules, relevant follow-ups and a review before explicit submission. Small option sets use labelled choice cards; related details are grouped into at most three fields. Contact details follow the request unless they control a branch. Visitors can switch to all relevant questions, go back, or edit a reviewed answer. Changed branches discard hidden answers and invalidate pending attachments. No answers are placed in browser storage or URLs; attachments upload on selection, as the interface explains.

The form editor previews this same journey and offers a guided enquiry starter. Publishing, schema versions, responsible staff, inbox routing, receipts and idempotency remain unchanged. No schema migration is needed. Ramadan requests reuse the step and review controls after calendar selection, retaining the existing reservation and payment-confirmation rules. Short sign-in and settings controls remain direct.
