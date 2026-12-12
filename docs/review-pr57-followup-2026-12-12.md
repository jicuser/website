# PR #57 follow-up review and local fixes

Reviewed 12 December 2026 against main commit
`5a0625efea10cf7d3cec7903e5898083ba3008f5`.

Local branch: `review/pr57-validation-20261212`.

## Outcome

The 11 December failures cited in the request were from an earlier PR revision.
PR #57 was already merged before this review began. Its later full validation
passed on both the final PR revision and the merge commit. The review found two
further Fajr usability regressions and an installed-home layout coverage gap,
and prepared local fixes. It also corrected the asynchronous test boundary
behind the newer TV workflow failure.

No push, GitHub comment, new PR, merge, deployment or production data change was
performed as part of this review. A new follow-up branch is necessary because
PR #57 is closed and merged.

See [the CI evidence audit](review-pr57-ci-evidence-2026-12-12.md) for the complete
failure classification, run URLs and commit identifiers. That document records
historical CI evidence, not browser execution of these local changes.

## Findings and changes

### 1. Staff family guidance disappeared from the Fajr page

**Confirmed regression, fixed locally.** The Fajr content editor still saves
`familyNote`, and the content model still validates it, but the redesign
replaced its public rendering with a fixed sentence. Staff could save useful
supervision or arrival guidance that visitors would never see.

The existing **Come as a family** step now renders `config.familyNote`. Its
normalized default remains available when no custom text exists. The note is
shown once in the existing paragraph; no additional section or generic filler
has been introduced.

Files: `src/features/fajr-club/FajrClubPage.jsx`,
`tests/public-page-actions.test.mjs`,
`tests/browser/fajr-club-public.spec.mjs`.

The new real-component Node regression failed before this change and passed
after it. The browser regression also checks that custom text is shown once
and the read-only page journey makes no writes.

### 2. A denied child profile trapped the parent in attendance

**Confirmed regression, fixed locally.** The SQL fixture reproduced a valid
guardian profile list containing a child whose separate Fajr access was
disabled. Reading that child's attendance correctly failed. The interface
then discarded the data and, with it, the profile selector. Refreshing retried
the same inaccessible child.

The existing error notice now offers **My attendance** when the public page
has a selected child. It returns to the parent's normal guarded self read.
The previous identity's name and badges remain hidden during the error. The
action is not offered when a containing account view supplies a fixed subject.

Files: `src/features/fajr-club/FajrAttendance.jsx`,
`tests/fajr-attendance-recovery.test.mjs`,
`tests/browser/fajr-attendance.spec.mjs`.

The retained actual-component Node regression failed before the fix and passed
after it. It checks rendering, identity isolation and the actual recovery
handler; it stubs effects and does not establish the fresh RPC round-trip. The
new browser journey checks parent attendance, a denied child selection, absence
of stale parent data, return to the parent and no attendance submission.

### 3. The phone grid correction excluded installed-app mode

**Confirmed selector omission; visual impact still needs a browser run.** The
merged narrow-screen correction used `:not(.jic-app-home)`, so the installed
daily dashboard retained three columns for the same six destinations. Existing
320px assertions exercised the normal browser page only.

The two-column rule below 480px now also applies to the installed homepage.
Installed-mode card padding, icon dimensions, touch targets and appearance
styles keep their existing rules. Four new browser cases cover installed mode
at 320px and 390px in both themes, including complete one-line labels, no
overflow, usable touch targets and navigation into Community Hub. They wait
for installed-navigation styling before taking measurements.

Files: `src/styles/home.css`, `tests/browser/home-compact.spec.mjs`.

This is a small extension of the already validated layout correction, but its
new installed-mode measurements have not been executed locally. No screenshot
or visual pass is claimed.

### 4. The newest TV failure checks storage before response completion

**Test synchronization defect; no production TV regression established.** The
latest main Arabic/TV workflow failed one saved-draft check, while the same test
passed in the full main suite and preceding PR run. It waited for the mock
server to record a request and immediately expected browser storage to be
cleared. The application correctly clears its recoverable draft only after the
successful response arrives. This application code was not changed in PR #57.

The test now deliberately holds the successful save response. It asserts that
the draft remains intact and publishing stays pending, releases the response,
then waits for the published state and draft removal. It still requires one
write, the correct screen and revision, and isolation from the other screen.
There are no arbitrary sleeps and no production TV changes.

Files: `tests/browser/helpers/tvAdmin.mjs`,
`tests/browser/tv-editor-workflow.spec.mjs`.

The revised test parses successfully, but browser execution is still required
to close the latest failed workflow conclusively.

### 5. A visibility test could pass without checking a current shortcut

The old test hid Hall hire, which is no longer a homepage shortcut. Its absence
therefore proved nothing about the redesign's visibility filtering.

The test now first verifies all six current shortcuts, hides the Fajr page,
reloads the saved setting, and asserts that only Fajr disappears while the
other five exact destinations remain.

File: `tests/browser/community-experience.spec.mjs`.

## Design and permissions retained

The six approved home destinations remain **Live radio, Donate, Learning,
Community Hub, Rijāl ul-Fajr and My JIC**. Janazah, Nikah and other services keep
their existing routes through the Hub. No removed decorative prose or obsolete
shortcut is restored to satisfy a test.

The local patch does not modify authentication, database migrations, row-level
security, RPC implementations, permission grants or form/payment submission
logic. The reviewed attendance boundary continues to require an active allowed
account and self/explicit pupil ownership. Staff attendance operations retain
the `forms_madrassah` permission; content-editing permission alone does not
expose the register. The existing SQL tests cover anonymous/direct-table denial,
guardian isolation, identity changes, duplicate prevention, expired codes,
single-use passes and stale review protection.

## Validation and limitations

The clean baseline passed `npm run validate` locally: ESLint, TypeScript,
**1,484 Node/SQL tests** and the Vite production build. Existing large-chunk
warnings were reported by the build; the build succeeded.

The final follow-up passed the same complete validation command:

```sh
VITE_SUPABASE_URL=https://ci-validation.supabase.co \
VITE_SUPABASE_ANON_KEY=sb_publishable_ci_validation_only \
JIC_PUBLIC_PREVIEWS=off npm run validate
```

The URL and key above are deliberately non-production CI placeholders. Public
preview fetching is disabled for this verification build.

| Local check                           | Result                                       |
| ------------------------------------- | -------------------------------------------- |
| Source ESLint (`npm run check`)       | Passed                                       |
| TypeScript (`npm run typecheck`)      | Passed                                       |
| Full Node/SQL suite                   | **1,487 passed; 0 failed; 0 skipped**        |
| Production build                      | Passed; existing large-chunk warnings remain |
| Targeted ESLint on changed test files | Passed                                       |
| Diff whitespace check                 | Passed                                       |
| Main Playwright test discovery        | 458 cases loaded; **not executed**           |
| WebKit Playwright test discovery      | 21 cases loaded; **not executed**            |

The increase from 1,484 to 1,487 Node tests is one saved-family-guidance case and
two attendance-recovery/ownership cases. The two confirmed Fajr defects have
red-before/green-after Node evidence. The new browser coverage consists of four
installed-home cases, one saved-family-guidance journey and one denied-profile
recovery journey; existing visibility and TV-publication cases were strengthened.
An independent review of the product and test diff found no blocking issue.

Historical browser passes must not be read as verification of the new local
changes.

Local browser execution was attempted. The system Chromium launcher failed
because `/usr/lib/chromium/chromium` is missing. Standard
`npx playwright install chromium webkit` failed with HTTP 403 from the download
endpoint. This is an environment block, not an application test failure.
Playwright discovery can validate test loading but cannot validate rendering,
interaction or screenshots.

The remaining release gate is browser CI for the follow-up: Chromium, WebKit,
the focused Fajr/account/design groups and the revised TV case. New browser
results require an approved external action; none has been triggered here.
