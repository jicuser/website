# PR #57: historical failures and latest CI evidence

Reviewed 12 December 2026. Times are UTC (also UK local time on these dates).
This records retrieved GitHub Actions logs and source comparisons. The historical
CI results below are not local reruns of the follow-up changes.
See [the follow-up review](review-pr57-followup-2026-12-12.md) for the new local
fixes, their final supported validation and the remaining browser gate.

## Versions and sources

- [PR #57](https://github.com/jicuser/website/pull/57) was already merged on
  11 December at 23:59:34. Its final head was
  `0d35c7f29892f6fe2d4154da9e2ae80f68abb21d`; the main merge commit is
  `5a0625efea10cf7d3cec7903e5898083ba3008f5`.
- The cited failing runs
  [48893461804](https://github.com/jicuser/website/actions/runs/48893461804) and
  [48893461797](https://github.com/jicuser/website/actions/runs/48893461797)
  tested earlier head `8a57d46cc731a2ba8a8364c7a23a6d4aad7ccd17` through synthetic
  merge `0944aff3a620fe23040b6ea539b7ef0418c96ab3` against base
  `d1f2f07d7227456eb0220e681f1d35982df7009d`.
- The final PR runs tested head `0d35c7f` through synthetic merge `35e7a5e`.
  Subsequent main push runs tested `5a0625e`.

## What the original failures meant

The main job (`150365784833`) reported **35 failed, 417 passed** in Chromium.
The following classification counts failed test cases, not distinct defects.

| Classification                                            | Count | Evidence                                                                                                                  |
| --------------------------------------------------------- | ----: | ------------------------------------------------------------------------------------------------------------------------- |
| Outdated copy, navigation, theme or structural assertions |    32 | Intended shorter labels and relocated journeys were still selected using their former wording or position.                |
| Real 320px shortcut wrapping                              |     2 | `home-header.spec.mjs`: light and dark cases failed the unchanged single-line height check. Both cover one layout defect. |
| Invitation accessibility and ambiguous image selection    |     1 | `fajr-attendance.spec.mjs`: the image locator matched the poster plus four decorative SVGs.                               |

### The 32 outdated assertions

| Test file                         | Count | Old expectation and current design                                                                                                                                        |
| --------------------------------- | ----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `account-sections.spec.mjs`       |     7 | Shared fixture expected `My JIC account`; heading is `My JIC`. The tests stopped before their permission checks.                                                          |
| `admin-reliability.spec.mjs`      |     4 | Old light-theme RGB value, removed eyebrow, and `Welcome, Centre owner`; current title is `Staff home`, with owner identity separately.                                   |
| `compact-followup.spec.mjs`       |     1 | Removed `Use online` filler; the resource link still leads to `/worship`.                                                                                                 |
| `fajr-club-public.spec.mjs`       |     5 | Old breakfast prose and `Help with children’s breakfast`; concise CTA is `Support breakfast`.                                                                             |
| `home-compact.spec.mjs`           |     4 | Expected Janazah, Nikah, Courses, Madrassah, Hall hire and Volunteer; current six destinations are Live radio, Donate, Learning, Community Hub, Rijāl ul-Fajr and My JIC. |
| `layout-spacing.spec.mjs`         |     2 | Expected four secondary home cards; intended design has three.                                                                                                            |
| `liquid-glass-language.spec.mjs`  |     2 | Old donation heading and secondary home-card count.                                                                                                                       |
| `page-atmosphere.spec.mjs`        |     1 | Selected `See holiday dates`; the hero now offers `Join us` and its registration form.                                                                                    |
| `public-journey-clarity.spec.mjs` |     1 | Expected longer default youth and Madrassah copy.                                                                                                                         |
| `public-organisation.spec.mjs`    |     1 | Expected `Read & Learn` and `Volunteer with JIC`; current headings are `Read & learn` and `Volunteer`.                                                                    |
| `reminder-navigation.spec.mjs`    |     2 | Assumed direct Janazah/Nikah home shortcuts; services are accessible through Community Hub.                                                                               |
| `service-form-coverage.spec.mjs`  |     1 | Generic class enquiry moved into `Other class enquiries`; dedicated course enquiries remain prominent.                                                                    |
| `worship-reading.spec.mjs`        |     1 | Case-sensitive expectation for the former `Read & Learn` heading.                                                                                                         |

The same main job's WebKit step reported **4 failed, 13 passed**: all four
failures were the obsolete six home-shortcut labels, at 320px/390px in light/dark.
The feature-flagged forms/certificates step already passed **18/18**.

The focused run repeated **5 Fajr failures** (job `150365785109`, 17 passed) and
**11 account failures** (job `150365785202`, 68 passed). All sixteen also occurred
in the main suite. They must not be added as sixteen additional regressions.

## Fixes already present in the merged PR

Comparison: `8a57d46..0d35c7f`.

- `src/styles/home.css` uses two shortcut columns below 480px, keeping complete
  labels and compact icons. The failing 320px `home-header.spec.mjs` geometry
  assertions were not changed.
- Decorative icons in `FajrDialog.jsx` and `FajrInvitation.jsx` gained
  `aria-hidden="true"`. The invitation test selects the named poster and also
  requires exactly one accessible image in the dialog.
- Home tests now verify the intended labels and exact destinations. Existing
  44–80px tap-target heights, text-overflow, single-line, prayer-card-height and
  document-overflow checks remain.
- Service navigation tests follow Community Hub to Janazah/Nikah and assert the
  destination. Class-form coverage opens the actual disclosure before checking
  its enquiry link.
- Account tests use current headings while retaining role visibility, direct
  URL guards, fail-closed responses, retries and selected-permission assertions.
- Fajr tests retain public date/join access, safe support-link handling and
  no-write checks. The separate attendance sign-in link has an explicit return
  destination assertion.
- Focused workflow coverage increased to include attendance and home/navigation
  checks. Relevant geometry and permission coverage was not skipped to obtain
  the later green results.

## Latest results retrieved from logs

| Version and run                                                                                        | Result                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Final PR head: [48900155504](https://github.com/jicuser/website/actions/runs/48900155504)              | Validation passed: 1,484 Node/SQL tests, 452 Chromium, 17 WebKit and 18 flagged forms/certificates.                                                  |
| Final PR head focused: [48900155500](https://github.com/jicuser/website/actions/runs/48900155500)      | Accounts 79/79; Ramadan/Fajr 29/29; design/navigation 41/41.                                                                                         |
| Final PR head Arabic/TV: [48900155486](https://github.com/jicuser/website/actions/runs/48900155486)    | 38/38, including the saved-draft test described below.                                                                                               |
| Main merge validation: [48902323271](https://github.com/jicuser/website/actions/runs/48902323271)      | Validation passed: 1,484 Node/SQL tests, 452 Chromium, 17 WebKit and 18 flagged forms/certificates. Last browser step finished 12 December 00:17:43. |
| Main merge focused: [48902323310](https://github.com/jicuser/website/actions/runs/48902323310)         | Accounts 79/79; Ramadan/Fajr 29/29; design/navigation 41/41.                                                                                         |
| Main merge public bookings: [48902323428](https://github.com/jicuser/website/actions/runs/48902323428) | Workflow succeeded.                                                                                                                                  |
| Main merge Arabic/TV: [48902323436](https://github.com/jicuser/website/actions/runs/48902323436)       | **37 passed, 1 failed**: saved TV draft storage was checked before successful publication was observed.                                              |

## The newer TV failure and local follow-up

Job `150396265977` failed
`tv-editor-workflow.spec.mjs` → `saved draft survives refresh only for its selected
screen and publishes once`. Its immediate `sessionStorage` assertion expected
`null` after the fixture recorded one write, but received the saved draft.
The requested screen had the correct portrait orientation and the other screen
retained landscape.

The test only waited for the fixture's `writes.length`; that proves receipt of
the request, not that the response reached the browser. Production
`BackgroundSettings.jsx` deliberately awaits `tvRequest` before removing the
draft. Its code, `tvLocalDraft.js`, and the original test were all unchanged from
the PR base. The same case passed in the preceding PR run. These facts support a
pre-existing asynchronous test race; they do not establish a production TV
regression.

The local follow-up adds an optional response gate to the existing TV fixture,
used only by this case. It records the server write but holds its acknowledgement
until the test verifies that the recoverable draft remains and publication is
still pending. After releasing the response, the test waits for **All changes
published** and polls for draft removal. Exactly one write, the selected screen,
the expected revision and isolation from the other screen remain asserted.
No production TV code changed; no sleeps or retries hide the failure.

This gate makes the request/response ordering explicit and targets the actual
failure seam. Supported local checks passed:

- `node --check` for the fixture and TV test file.
- Targeted ESLint and Prettier checks for the changed files.
- `playwright test tests/browser/tv-editor-workflow.spec.mjs --list`: five tests
  discovered, including the revised draft-publication case.
- `git diff --check` for the two changed test files.

Browser execution of the follow-up remains pending: the local browser binary is
unavailable and installation returned HTTP 403. The checks above do not
constitute a browser pass. No push, merge or deployment is part of this review.
