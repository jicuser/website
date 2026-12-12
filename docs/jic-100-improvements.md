# 100 improvements for Jamatia Islamic Centre

**Priority:** make the existing journeys work first, make them easy to find second, and only then add features. Each item is a recommendation, not a claim that it is live. **[This patch]** = implemented on the account-email review branch. **[Earlier PR]** = code already merged or under a separate named review; check deployment separately. **[Setup]** = needs the named service, decision or live verification. Unmarked items are queued, not done.

## 1–10 · Accounts that work without outbound email

1. **[This patch]** Hide “Email sign-in link” until JIC verifies account email delivery.
2. **[This patch]** Show password-recovery visitors how to contact JIC instead of offering a reset email that cannot be sent.
3. **[This patch]** Hide new-account email invitations in Admin until delivery is verified.
4. **[This patch]** Keep private one-time setup links as the default for new accounts; existing accounts keep their identity.
5. **[This patch]** Keep email delivery off by default and reject invalid configuration values at build time.
6. **[This patch]** Test both operating modes: email off, and email enabled on a controlled fixture.
7. **[Earlier PR #61]** Keep a clear My JIC sign-in form with Show/Hide and a single Request an account action.
8. Pilot admin-issued, single-use password recovery for existing accounts, with identity checks, recovery audit and session-revocation rules.
9. Write a desk procedure for lost setup links, pending approval, changed contact details and verified recovery.
10. **[Setup]** If JIC decides to add email later, test invitations and reset delivery end to end before enabling the UI.

## 11–20 · Forms and bookings

11. **[Setup]** Test Contact on staging: public form → accepted submission → reference → correct staff inbox.
12. **[Setup]** Repeat the complete journey for Madrassah without using real children’s data.
13. Retain one named form per service or course and avoid sending users to a second general form.
14. Let users see a short form on one screen; reserve staged disclosure for genuinely longer forms.
15. Keep draft answers available after a recoverable failure, but never cache sensitive form details indefinitely.
16. State “Request received”, not “Booking confirmed”, on enquiry receipts.
17. Assign each active form inbox a responsible person and a backup; check holiday coverage.
18. Separate new, waiting for reply, handled offline and completed inbox states.
19. Add concise inline errors and return keyboard focus to the first invalid field.
20. Give staff a clear list of enquiries with no follow-up, without emailing people automatically.

## 21–30 · Google, search and finding services

21. **[Earlier PR #59]** Give Nikah, Hall Hire, Janazah and Madrassah distinct, local page titles.
22. **[Earlier PR #59]** Recognise everyday search terms such as “Nikkah enquiry”, “hall hire form” and “madrasa admission”.
23. **[Earlier PR #60]** Check sitemap, canonical URLs and signed-out form availability without sending a submission.
24. **[Setup]** Verify a Google Search Console domain property with JIC’s DNS owner and submit the canonical sitemap.
25. **[Setup]** Check the country restriction from a UK network and Google’s indexing tools before changing security rules.
26. Add plain-text service descriptions that make sense without promotional graphics or JavaScript.
27. Link to named service pages from relevant pages, instead of making users guess what section contains the form.
28. Distinguish “no matching service” from a broken search and show a few useful destinations.
29. **[Setup]** Add consent-aware analytics for public page views, form starts and server-confirmed submits. Exclude private URLs, raw searches and personal data.
30. Compare search impressions, clicks, starts and successful submits separately; don’t attribute the October decline without evidence.

## 31–40 · Public site and mobile

31. Put today’s next prayer and the best route to the full timetable near the top of Home.
32. Keep public prayer times, events and the fundraiser view accessible without My JIC.
33. Use one clear opening action per page, plus a secondary path only when needed.
34. **[Earlier PR #59]** Use matching controls and consistent Community Hub card colours.
35. **[Earlier PR #59]** Separate “Send an enquiry” from “Show map” and avoid repeating contact details.
36. Use the same button names for the same action on the website, portals and admin.
37. Fix horizontal overflow at 320px and after browser text enlargement.
38. Keep address, telephone and directions usable when Google Maps does not load.
39. Put accessible parking and entrance instructions on Visit once JIC confirms them.
40. Expire old notices automatically at their actual end time and show plain fallback text.

## 41–50 · Prayer, Ramadan and displays

41. Label prayer start and Jama’ah times distinctly everywhere.
42. Put Friday times on a stable, shareable page and show the date they apply to.
43. Use one verified timetable source for Home, Ramadan, download and TV.
44. Show last-published date and a clear stale-data state instead of guessing times.
45. Add Suhoor and Iftar to the familiar layout during Ramadan without changing the menu.
46. Make the printable timetable legible with thick dividers and sufficient white space.
47. Make timetable changes previewable as the public phone view and TV view before publishing.
48. Verify a TV screen is showing the intended revision rather than just accepting a save.
49. Check overnight date and daylight-saving transitions across timetable and display views.
50. Show genuine “Off air” when there is no playable live stream; don’t make a holding track look live.

## 51–60 · Rijāl ul-Fajr and families

51. Use the father-and-son artwork for the seasonal invitation after checking approved artwork, dates and wording.
52. Keep an evergreen invitation fallback so old shares do not advertise expired dates.
53. Put the date, time, parent/guardian rule and breakfast details in webpage text, not only on the poster.
54. Provide a copyable invite link, a downloadable poster and a tested social preview.
55. Separate the public holiday range from individual mornings with a confirmed staffing rota.
56. Keep membership optional for attending, but require the appropriate account for private badge tracking.
57. Keep verified attendance separate from private learning progress.
58. Keep parent/guardian access limited to linked children and show a route back to their own profile.
59. Verify duplicate prevention, QR expiry, device refresh and a manual fallback before use.
60. **[Setup]** Agree what counts toward prizes with JIC staff before promising eligibility.

## 61–70 · Fund a Prayer Space and transparency

61. Put the approved floor-to-ceiling prayer-space icon beside one clear choose-space action.
62. Offer 3D and accessible 2D views with the same numbered spaces.
63. Preserve the selected space and amount while visitors review or go back.
64. Make clear this is sponsorship for ongoing prayer, not ownership or a reservation.
65. Show verified allocated contributions only; label sample or estimated figures explicitly.
66. Keep construction layers and detailed visuals below the main donation journey.
67. Offer a general hall contribution to people who do not want to pick a space.
68. Distinguish payment started, pending and confirmed; never ask someone to pay twice.
69. Provide a receipt that names the appeal and what the amount funds.
70. **[Setup]** Verify hall measurements, Qibla direction and final approved costs before presenting them as exact.

## 71–80 · Admin and My JIC

71. **[Earlier PR #61]** Put Needs attention above the staff tools.
72. Add separate Needs attention links for bookings and drafts only when reliable counts are available.
73. Organise admin into People, Bookings & Forms, Website & Displays and Fundraising & Finance.
74. Keep one names-first People list with overlapping role filters.
75. Separate Profile, Access, Family and Account help on a person’s record.
76. Keep dashboard visibility distinct from server-enforced permissions.
77. Show a role switcher only for people who can access more than one role view.
78. Start purpose-built role views with the records each role actually owns; don’t show empty invented features.
79. Before saving access changes, show what the person will gain or lose.
80. Keep an audit of who approved accounts, changed access and published content.

## 81–90 · Accessibility and visual design

81. Keep the real JIC logo and use deep teal, cream and gold consistently.
82. Use glass mainly for the prayer-hall viewer controls, not forms or tables.
83. Use one icon family styled from JIC’s building and labels that work without icons.
84. Cut text that doesn’t help people decide, act or understand what happens next.
85. Enlarge tap targets and avoid hover-only or swipe-only actions.
86. Keep focus visible, logical and returned to the right place after dialogs close.
87. Ensure dark and light themes preserve text and input contrast.
88. Respect reduced motion and avoid flash effects, looping animation and aggressive auto-scroll.
89. Give images useful alt text; hide purely decorative art from screen readers.
90. Test with older visitors, parents and staff using real tasks rather than asking only whether they like the look.

## 91–100 · Release checks and website operations

91. Review what every public or admin “Send”, “Publish” and “Start” button actually calls at release time.
92. Hide or mark unavailable any action whose provider is not ready; do not silently attempt it.
93. **[Setup]** Align Supabase’s hosted signup setting with admin-only approval, then test new permissions with a member, guardian, staff account and owner using synthetic data.
94. Review unconfigured services and logged error categories before adding a replacement integration.
95. Keep old URLs redirecting safely and verify important forwarded links after publishing.
96. Check Chromium and WebKit phone views as well as signed-out desktop navigation.
97. Record a smoke-test checklist for timetable, forms, accounts, Fajr, giving and TV after deployment.
98. Publish changes in small PRs with a clear review preview and a rollback path.
99. Check that public analytics and logs never receive passwords, setup tokens, family records or form answers.
100. Keep this checklist current: distinguish built, passed on staging, verified live and blocked; close duplicate work instead of counting it twice.
