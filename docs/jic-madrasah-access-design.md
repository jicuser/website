# My JIC: Madrasah accounts and access

One My JIC sign-in per person. A hub helps people find tools; it does not grant access. Attach this plan to the [site-wide design map](jic-design-map.md).

| Person                       | What they see and do                                                                                                                                           |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parent or guardian           | View only verified linked pupils. Request a Madrasah or family link from their own account without opening another account.                                    |
| Pupil                        | See their own classes, resources and progress if JIC has enabled a suitable, verified sign-in. Start with the parent-managed path for children.                |
| Teacher                      | Teach and manage assigned classes and pupils only. Teaching does not include access approval.                                                                  |
| Madrasah office              | Review only Madrasah requests, verify the family/class link and apply approved Madrasah access. No general member, committee, finance or website admin grants. |
| Centre account administrator | Manage cross-service requests and exceptions within their existing authority. Delegate programme administration explicitly.                                    |

## Simple review flow

1. A parent requests Madrasah access, or staff start an intake in the Madrasah office. A pupil request can open a review, not assign a role. Collect only information needed for the requested service.
2. The reviewer checks the identity and relationship, then chooses the existing account or prepares one verified account. Never match two people by name alone. A member can add a request from their current sign-in; clear receipts must say what actually reached the queue.
3. Show only the permitted hub and sections; the service can link a teacher to assigned classes or a guardian to verified pupils. A visibility switch must never grant a record, permission or role.
4. Offer private one-time setup after verification. A retry must use the same request and matching account, not create a second one. Never show a password to a reviewer or send a setup link to an unverified destination.

## Build and release order

- Preserve the existing managed sign-in. Keep role permissions and programme scope separate from UI visibility; enforce both on all affected server reads and writes. Do not build bespoke encryption or widen the centre-wide account permission to make a service queue work.
- Test with synthetic accounts across parent, pupil, teacher, Madrasah office and centre administrator. Test multiple roles, unrelated pupils, staff from another service, direct URLs, removal of access and duplicate or resumed requests. Verify role changes and family links are audited without recording setup tokens.
- Add stronger administrator sign-in with available managed authentication controls, short and revocable privileged sessions, rate limits and an auditable recovery route. Review Cloudflare separately later; edge protection cannot replace application permissions. Do not change hosting settings or authentication configuration as part of the initial UI release.

## Extend the same pattern across JIC

Keep My JIC personal tools separate from service work. Show a single hub switcher with only the hubs the current person may open. People with several roles can switch without signing in again; their access does not bleed into another service. If the last-viewed hub is no longer available, return to Member Home.

| Work area             | Scope                                                                                                                                              |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Member Home           | Own plans, replies, bookings and verified family links. Personal settings do not switch off an independently authorised work tool.                 |
| Teacher               | Assigned classes, attendance and progress. No unrelated classes, account queue or family directory.                                                |
| Parent / pupil        | Parents see only verified linked pupils; pupils see their own timetable, work and progress where enabled.                                          |
| Volunteer             | Own shifts, tasks and information for the activity they are assigned. Lead volunteers can coordinate their own team when explicitly delegated.     |
| Hall bookings         | Hall requests, availability and assigned bookings. No unrelated forms, funeral records or finance administration.                                  |
| Funeral service       | Own restricted case queue and only the information the team needs. Do not surface case details in any general bookings dashboard or notifications. |
| Committee / Trustees  | Governance documents and actions appropriate to the role; no automatic access to children's, family or booking records.                            |
| Website team          | Publishing and displays when granted, not account approvals, internal cases or family records.                                                     |
| Account administrator | Assign approved access within their own delegation. Owner preview must use synthetic examples, not another person's live data or sign-in.          |

### Whole-site review

Use the existing [page design map](jic-design-map.md) as the route inventory. For each public, account, admin and display template, check the primary action on a narrow phone, what happens when there is no data, how a visitor goes back, and how permissions are enforced at the destination. Prioritise Friday prayer times, class enrolment, requests and family links, public service bookings, Fajr check-in and prayer-space giving. Verify sharing and guest read access without sending test messages, making live bookings or taking payments. Preserve current access until the replacement flow passes staging checks with synthetic accounts.
