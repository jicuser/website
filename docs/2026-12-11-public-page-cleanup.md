# Public page cleanup

Implemented against the approved `JIC-design-v2-clean.html` design, on top of the named programme and donation form release.

## Page and section changes

| Area                | Change                                                                                                                                                                                                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home                | Six primary destinations: Live radio, Donate, Learning, Community Hub, Rijāl ul-Fajr and My JIC. Topic illustrations replace generic shortcut icons. Prayer data, date controls, downloads, notices and published programmes remain connected.                        |
| About JIC           | Concise photographic introduction; illustrated section links; direct headings for people, history, finances, social media and contact. Existing shared routes, anchors, source links, financial data and lazy-loaded records remain intact.                           |
| Education           | Adult classes, Madrassah, programmes, enrolment and Arabic playground use short destination cards. Help choosing a class stays in an expandable section.                                                                                                              |
| Adult classes       | The page renders its named public course catalogue first. Each course opens its own programme and registration/enquiry flow. A general interest enquiry remains below, collapsed by default. MainLayout omits the duplicate injected programme listing on this route. |
| Madrassah           | Enrolment, classes, student information, contact and policies are immediate. Repeated introductions and decorative slogans removed.                                                                                                                                   |
| Youth               | Fajr club, activities, projects, trips, classes, volunteering and I’tikaf have separate destinations. Parent/guardian enquiry and activity guidance stay available.                                                                                                   |
| Religious services  | Compact illustrated destinations replace large descriptive cards and the duplicated services section. Links go to the working prayer, Jummah, class, Nikah, funeral, Ramadan, Imam and certificate pages.                                                             |
| Read & learn        | Removes repeated reader instructions while retaining Qur’an, adhkar, Arabic, prayer guides and class links. Religious instructional text is unchanged.                                                                                                                |
| Programme details   | Keeps the named form action and programme context; removes repeated optional-enquiry paragraphs. Closed form states remain explicit.                                                                                                                                  |
| Public forms        | Shortens receipt and surrounding copy. Existing validation, uploads, review, idempotency, programme identity and anti-abuse checks are unchanged.                                                                                                                     |
| Hall booking        | Concise date/enquiry steps. Actual calendar availability, loading/error handling, selected-date prefill and booking confirmation distinction remain intact.                                                                                                           |
| Certificates        | Concise certificate process and illustration. When online certificate workspaces are disabled, the primary action goes to the existing request form.                                                                                                                  |
| Other public routes | Simplified account-request, Salah-alert, search, youth/Madrassah subpage and not-found copy. Important privacy, consent, availability and error information remains.                                                                                                  |

## Content ownership

The cleanup changes built-in copy and default labels. Staff-authored CMS text, programme descriptions, form definitions, schedules and uploaded content remain the source of truth. The change does not overwrite staff edits or invent class dates, places, prices or eligibility.

## Verification

- ESLint passed for public pages, About components and public section components.
- Existing sitewide component tests passed, including destination visibility and a single heading.
- Existing browser tests were updated only where the approved label/destination changed: `Our history`, the Youth enquiry action and the Home radio tile.
- Local browser tests could not execute because the available Chromium wrapper has no usable browser binary. This is an environment limitation, not a visual verification pass. Run the existing browser suites in CI before treating the visual/mobile checks as verified.
