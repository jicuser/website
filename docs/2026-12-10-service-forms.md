# Service form coverage — 10 December 2026

The public page and live form catalogue audit found eight services using general contact, an optional external link, or guidance without a specific enquiry form.

## New forms

| Form | Address | Main questions |
| --- | --- | --- |
| Volunteering | `/forms/volunteer-enquiry` | Adult/guardian contact, interests, skills and availability |
| Rijal ul Fajir family enquiry | `/forms/fajr-club-registration` | Parent contact, child count and age groups, holiday/dates and adult accompaniment |
| Children’s breakfast support | `/forms/fajr-breakfast-support` | Contact, money/food/practical offer, details and availability |
| Youth activity enquiry | `/forms/youth-enquiry` | Adult/guardian contact, age group when relevant, activity and availability |
| Class or course enquiry | `/forms/class-interest` | Adult/guardian contact, subject, experience and availability |
| Imam and family enquiry | `/forms/imam-enquiry` | Contact, broad topic, safe contact method and suitable time |
| Skills and careers enquiry | `/forms/skills-careers-enquiry` | Contact, topic, question and availability |
| Certificate help | `/forms/certificate-request` | Certificate type, request type, name, reference/date and requested help |

The pages link to these forms through the existing form engine. The existing community enquiry is now visible from Support & Wellbeing and Community services. Existing contact, Madrassah, I’tikaf, Nikah, funeral, hall, account, fundraising and Ramadan workflows remain in use.

## Programme pages

The class enquiry is linked to published course pages that had no form. On this release that covers Fundamentals of Arabic, The Seeker’s Gateway and Youth Islamic Studies. Their existing registration settings remain unchanged. Pages with no registration required can show an optional class enquiry; unrelated hidden registration forms remain hidden.

The form receives its class title only after checking the published programme-to-form relationship. A URL query cannot supply arbitrary programme text. The editor can remove the optional enquiry link; choosing No registration clears the page’s form link without closing the form or deleting replies.

## Responses and safeguards

Forms remain editable in **Admin → Forms**. Each new form has the existing active owner as its initial manager and responsible person. Accepted submissions create a response and an assigned follow-up task in the existing system. Staff can change assignments through the form editor.

The forms use the existing versioned schema, human-check controls, server validation, private response permissions and retry keys. They do not request identity documents or medical histories. Child activity enquiries use adult/guardian contact details. Fajr participation requires confirmation that an adult stays. Breakfast offers do not take payment, and enquiries do not confirm places, appointments or certificates.

The additive migration preserves any existing form with the same slug, including its questions, closure and assignments. It does not change tables, access policies or Edge Functions. The deployed migration version is `20261210223936_missing_service_forms`.

## Verification

- The focused database tests exercise all eight schemas, real submission RPCs, staff tasks, private responses, retry deduplication, conditional fields, parent confirmation and safe repeat application.
- Seventeen new browser checks exercise real page components with external requests intercepted: entry points, form loading, review, retry, failure handling, guardian validation, receipts, unavailable forms and programme context.
- Existing Fajr checks cover phone/desktop layouts, expired dates, configured external links and unsafe-link fallback.
- Anonymous production reads confirmed all eight published form definitions and the three programme links. No test response or outgoing message was created in production.

Prayer times, worship readers, radio, TV, history, privacy and other information-only pages do not need additional forms.
