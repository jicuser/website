# Dedicated JIC forms and page illustrations

## What changed

Each published named programme now has its own form and response list. The shared class-interest form remains available to people who need help finding a class. Donation and project enquiries have a separate **Donations & appeals** filter in Admin → Forms.

### Programme forms

| Programme                              | Form address                            | Initial state                                    |
| -------------------------------------- | --------------------------------------- | ------------------------------------------------ |
| Fundamentals of Arabic — Sarf and Nahw | `/forms/fundamentals-of-arabic-enquiry` | Public enquiry                                   |
| The Seeker’s Gateway                   | `/forms/seekers-gateway-enquiry`        | Public enquiry                                   |
| Youth Islamic Studies                  | `/forms/youth-islamic-studies-enquiry`  | Public interest form                             |
| Open Qur’an Circle                     | `/forms/open-quran-circle-enquiry`      | Public enquiry                                   |
| After Maghrib                          | `/forms/after-maghrib-enquiry`          | Public enquiry, including the relevant gathering |
| Adhan & Iqamah Course                  | `/forms/adhan-iqamah-course-enquiry`    | Draft and disabled; existing page remains hidden |

Programme forms identify their programme themselves. Their questions cover the relevant experience, learning goals, sessions or parent/guardian arrangements. They do not ask visitors to re-enter the course name. Existing shared-form responses remain in the original form.

The page editor now offers **Optional programme enquiry** alongside interest, application and registration. Selecting **No registration** removes the public link on save and keeps past responses. Creating a form from a programme page starts a separately named form with appropriate adult/parent questions. Forms still require a responsible member of staff before publication.

### Donation forms

| Purpose                            | Form address                                              | Where it appears                                                                 |
| ---------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Giving to JIC                      | `/forms/donation-enquiry`                                 | Donate page; carries selected amount and frequency                               |
| Prayer spaces and main prayer hall | `/forms/prayer-space-support`                             | Prayer-space selection and bank-detail dialog; carries selected space and amount |
| Wudu area                          | `/forms/wudu-area-support`                                | Wudu project area                                                                |
| Community hall project             | `/forms/community-hall-support`                           | Community hall project area; distinct from hall hire                             |
| Madrassah floor                    | `/forms/madrassah-floor-support`                          | Madrassah floor project area                                                     |
| Children’s Fajr breakfast          | `/forms/fajr-breakfast-support`                           | Existing separate breakfast offer form, now also linked from Donate              |
| Community fundraising campaign     | `/forms/campaign-<campaign UUID without hyphens>-support` | Created separately when staff first approve each campaign                        |

Visitors can offer support, ask a question or report a bank transfer. Transfer date/reference questions appear only for a reported transfer. Submitted amounts and references remain unverified enquiries until staff check them. Submitting a form never takes money, confirms a donation, reserves a prayer space or makes a Gift Aid declaration.

Ramadan Suhoor, Iftar and daily giving keep their existing dedicated booking workflow, including season, purpose and date references. Existing confirmed payments, campaign totals and prayer-space allocations are unchanged.

Campaign enquiry forms use the existing private form inbox and task assignments. Campaign organisers do not gain access to donor answers. Closing or rejecting a campaign blocks its form through direct public reads and submissions, as well as the website button. A staff-closed form stays closed when its campaign is reopened.

### Other service forms in this release

The earlier service-form work in the same pull request adds or connects volunteering, Fajr family interest, youth activities, class discovery, Imam/family enquiries, skills/careers support and certificate help. Existing Nikah, funeral, hall booking, Madrassah, Itikaf, contact and community forms remain available through their established routes.

## Fajr wording and illustrations

The children’s breakfast description is now:

> After the prayer, children can sit down to breakfast and spend time with their friends at the masjid.

Parent/guardian accompaniment and children-only breakfast remain clear. Saved event dates and staff-entered event details are retained.

The custom SVG family includes mosque/prayer, learning, sunrise and breakfast, giving, youth, community, helping hands, certificates, careers, hall, events, Nikah, funeral support, wudu and building-work motifs. The illustrations use a consistent arch, emerald, cream and gold treatment, with light/dark variants.

Supported page headings have a **Page decoration** setting: none, soft stars, gentle snow or hanging lanterns. Fajr starts with soft stars and the Ramadan hub with lanterns. Visitors can pause or hide decoration; the preference is shared across pages, and reduced-motion settings keep it still. Forms retain a static illustration so questions remain easy to read. The editor only offers controls for page templates that render these decorations.

## Release and verification

The three migrations below were applied and read back on 11 December 2026. The database now has 26 forms: 25 publicly available and the hidden Adhan & Iqamah draft. All five published programme links point to their own forms.

Apply these additive migrations in order, after the earlier `missing_service_forms` migration:

1. `20261211124838_named_programme_forms.sql`
2. `20261211124841_donation_support_forms.sql`
3. `20261211124844_campaign_support_form_lifecycle.sql`

The named-form seeds preserve any existing matching form, edits, recipients and closures. Programme seeds preserve existing dedicated links and hidden pages. The campaign upgrade preserves the existing submission implementation behind a private helper and adds the publication check and campaign lock before calling it.

Keep `VITE_ENABLE_WORKSPACE=false`. No new payment provider or email delivery setup is required. New enquiries use the existing custom-forms Edge Function and private inbox.

Verification includes the full lint/type/Node/build gate, SQL tests for private responses and campaign closure, and browser checks using the actual migration question definitions. Browser submissions use local mocked APIs; no test messages or donations are sent to the live database. Programme and donation tests verify the exact submitted form identity, conditional questions, failed-send recovery, stable retry identifiers and honest receipt wording. Visual checks cover narrow mobile and desktop layouts, reduced motion, saved decoration preferences and failed admin saves.

To withdraw the frontend, redeploy the previous frontend build. Retain the additive forms and existing responses; do not delete records or reverse these migrations as a frontend rollback. Staff can close an individual form through Admin → Forms.
