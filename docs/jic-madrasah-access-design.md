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
