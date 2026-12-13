# Account creation and setup

> **Current JIC operation:** Outgoing account email is not configured. Keep `VITE_ENABLE_ACCOUNT_EMAIL` off. Staff approve a new account and share a one-time setup link privately with the verified person. Existing users who select **Forgot password?** are directed to the JIC office; a new-account link is not an existing-account reset link.

## Request-only account creation

Visitors choose **Request account** at `/portal` (also `/portal?mode=create`), or
open `/account/request`. Both routes submit the same protected `request-access`
form. The request contains a name, email, requested connection to JIC and optional
needs. It does not create an Auth user, sign anyone in or grant access.

An authorised admin reviews the pending request under **Accounts → Pending
requests**, chooses the permitted tools, and approves it. The database records
that decision and claims a short processing lease before `manage-user` creates
the user through the Auth Admin API. Database checks complete the request and
save the approved access. Existing accounts receive only the additional approved
access; existing permissions are preserved. Receipt of a request is not proof of
email ownership, approval or invitation delivery.

For a new account, the admin chooses **One-time setup link**. The setup link uses Supabase's native invitation verification and
does not require SMTP. It appears privately to the authorised admin only after
the approval completes. The recipient opens it, chooses **Accept invitation**, and
sets their own password. Opening or previewing the page does not use the invitation.
The admin must verify the recipient and share it privately; manual delivery does
not establish ownership of the stated email address. Never open another person's
setup link in the admin's browser.

The link is held only in the current Accounts view until dismissed, expired from
the view, or navigation clears it. It is not saved in application records, audit
payloads or browser storage. The recipient's first-party setup URL carries the
native token hash in its fragment, which is captured in memory and removed from
the address bar on arrival. Only the recipient's explicit **Accept invitation**
click calls native `verifyOtp({ token_hash, type: 'invite' })`. A pre-existing
browser session cannot unlock the password form while an invitation is pending.
Its validity is controlled by Auth;
it is single-use and expires according to hosted Auth settings. An email
invitation still needs a configured sender. A successful API response is not
proof that an email reached an inbox.

Existing members use password sign-in. If JIC configures email later, optional email-link sign-in always sets `shouldCreateUser: false`. The profile trigger still accepts only the ID and
display name; it does not trust staff roles, owner status or permissions in metadata.
The legacy direct-invitation action is refused even for owners. Recovery and setup email actions stay hidden while account email is off.

### Interrupted approval

An approval is recorded as `approving` before an account is created. During its
two-minute processing lease, other approvals and declines are blocked. If an
external service fails or its response is lost, the request stays visible as
**Finishing account setup**. After the lease expires, an authorised admin can
resume it. The server first checks whether the email now has an Auth account,
then finishes that account rather than trying to create a duplicate. New manual
setup accounts carry an atomic, server-controlled association to the approved
request in `app_metadata`. Public form data and editable `user_metadata` cannot
create that association.

The **Needs setup** queue allows a new link to be issued after a lost response.
This is restricted to accounts created for that request that are still
unconfirmed and have never signed in. An unrelated existing account never gets
a bearer sign-in, invitation or recovery link through request approval. Existing members should contact the office for account help while email is unavailable. Setup-link issuance rechecks the
current reviewer's permissions and the target's status before returning a link.
No raw link or Auth token is stored to support retries.

A resume uses the originally approved access. It cannot replace those grants
with a new request body. The current reviewer must still have account-management
permission and authority to grant every stored permission; revoked access fails
closed. The database locks reviewer and target profiles before merging grants,
so concurrent access updates are preserved. Existing accounts and historical
records are never automatically deleted to compensate for an interrupted invite.
Changing access later remains an explicit action in **Access & permissions**.

Only the server receives the private processing token. The admin queue receives
the status, recorded access and lease-expiry time, with an exact count and bounded
pagination. All account endpoint responses use `Cache-Control: no-store`.

## Required deployment order

The baseline request workflow and `20261130150603_account_requests_member_signup.sql`
must already be deployed before this additive update.

1. Apply `20261130183633_request_bound_account_setup.sql`. It adds request-bound
   activation and setup-link checks while preserving the earlier approval interfaces
   during rollout. It does not create, approve or delete any existing account.
2. Deploy the matching `manage-user` handler with its relative dependencies. It
   validates staff identity and current grants on the server. The private request
   and activation RPCs are service-role-only; neither anonymous nor ordinary
   signed-in clients can invoke them directly. `request-access` is unchanged and
   remains behind human-check, size and rate-limit checks.
3. **Disable public signup in hosted Authentication settings** (`disable_signup:
true` / **Allow new users to sign up: off**). Keep email verification enabled.
   This server setting is required to reject direct signup and new social-account
   creation. The frontend cannot enforce that boundary. `supabase/config.toml`
   records `enable_signup = false` for local configuration; deploying the website
   or Edge Functions does not apply the hosted setting.
4. Deploy the frontend. Test new-account approval, a lost response, setup-link
   regeneration and refusal for an existing account with isolated test adapters.
   Check read-only production settings and unauthenticated permission boundaries.
   No real request, invitation or account is created by the automated tests.

`npm run check:account` checks the public Auth settings without sending an email.
It now reports `requestOnlyCreation: enforced_by_auth_settings` only when the
server explicitly reports `disable_signup: true`; open or unknown settings cannot
pass this check. SMTP delivery, hosted templates and redirect allowlists still
need separate verification.

### Earlier production baseline

The read-only check on 30 November 2026 **before this request-only change** found
public signup enabled, email confirmation required and basic member profiles with
no staff permissions. This is a historical baseline, not proof that the required
hosted signup restriction has since been applied. Verify the current settings after
changing them. Do not claim request-only account creation is fully enforced from
a frontend deployment alone.

### Manual setup deployment — 30 November 2026

The additive `request_bound_account_setup` migration was applied to the existing
project as hosted version `20261130185302`; its reviewed source is
`20261130183633_request_bound_account_setup.sql`. `manage-user` version 10 is active
with gateway JWT verification retained and the explicit invitation-acceptance handoff.
All six new workflow functions were
checked: anonymous and ordinary authenticated clients cannot execute them, while
the service role can. The advisor findings were unchanged from the pre-deployment
baseline. No real account, request, invitation or setup link was created for tests.

The separate hosted public-signup control still requires dashboard configuration.
The latest read-only check for this deployment reported `disable_signup: false`.
The request form and approval workflow are available, but this is **not** proof
of strict request-only Auth account creation. Recheck the hosted setting after an
authorised administrator turns off **Allow new users to sign up**.

## Prepared email templates

HTML files in the repository do not automatically update hosted Auth templates.
Back up the existing hosted subjects and HTML privately before applying changes.

| Auth template  | Repository file                              | Subject                                      |
| -------------- | -------------------------------------------- | -------------------------------------------- |
| Confirm signup | `supabase/email-templates/confirmation.html` | Jamatia Islamic Centre — confirm your email  |
| Magic link     | `supabase/email-templates/magic-link.html`   | Jamatia Islamic Centre — your sign-in link   |
| Invite user    | `supabase/email-templates/invite.html`       | Jamatia Islamic Centre — set up your account |
| Reset password | `supabase/email-templates/recovery.html`     | Jamatia Islamic Centre — password reset      |

Keep every action link as `{{ .ConfirmationURL }}`. This verifies the token before
redirecting. Do not replace it with the website URL or expose raw tokens in copy.

## Hosted configuration to verify

Check the Site URL, exact redirects and signup policy for the manual flow. The provider, hosted templates and delivery steps below apply **only if JIC later decides to enable outgoing account email**; they are not required to issue a private setup link.

1. In Authentication URL Configuration, confirm Site URL `https://jicmasjid.org`
   and the exact allowed redirect URLs below. The website normalises its `www` alias to
   the canonical return origin. Preserve valid mobile deep links and other
   approved redirects; do not add broad wildcards or unapproved preview hosts.
2. Keep **Allow new users to sign up** disabled and **Confirm email** enabled.
   Admins create accounts only after reviewing requests. Do not disable
   confirmation to work around email-delivery problems.
3. Inspect the existing SMTP or Send Email Hook configuration. Supabase's built-in
   sender is restricted to project-organisation recipients and a small rate limit;
   ordinary community email invitations require a production email provider.
   Manual setup-link delivery does not depend on this sender. Reuse an
   approved organisation-controlled sender and existing provider if available.
   Sender name: `Jamatia Islamic Centre`. SMTP credentials belong in hosted Auth
   settings, never frontend variables, repository files or chat. Provider setup,
   paid subscriptions and DNS changes require their own concrete review.
4. Apply the four prepared templates. Disable email link rewriting/click tracking
   for authentication emails at the sending provider.
5. Check the existing `JIC_SITE_URL` Edge secret only where an override is set. The
   `manage-user/site-url.mjs` production fallback is already `https://jicmasjid.org`
   with `/admin/setup` as its invitation/recovery destination.
6. With a consenting test recipient, verify a fresh request through admin approval, invitation,
   inbox and setup, and confirm that its profile has only the explicitly approved access.
   Test an existing member's sign-in link and a staff invitation/recovery link.
   Check an expired/reused link and mobile email-browser handling. Never use an
   old email as proof that newly saved configuration works.

Deploying a frontend build or Edge Function will not itself configure public
signup restrictions, SMTP, hosted templates or the Auth redirect allowlist.

### Account return allowlist

The member flow can restore one of seven approved destinations through `next`.
Verify these full values as well as the two base routes; testing only `/portal`
does not verify certificate, invoice or fundraiser continuations. All values come
from `portalDestination()` and `magicLinkOptions()`; external destinations are rejected.

```text
https://jicmasjid.org/portal
https://jicmasjid.org/admin/setup
https://jicmasjid.org/portal?next=%2Faccount%2Fcertificates
https://jicmasjid.org/portal?next=%2Faccount%2Finvoices
https://jicmasjid.org/portal?next=%2Ffundraise%2Fnew
https://jicmasjid.org/portal?next=%2Faccount%2Fcertificates%3Frequest%3Dnikah
https://jicmasjid.org/portal?next=%2Faccount%2Fcertificates%3Frequest%3Dshahadah
https://jicmasjid.org/portal?next=%2Faccount%2Fcertificates%3Frequest%3Dcourse
https://jicmasjid.org/portal?next=%2Faccount%2Fcertificates%3Frequest%3Dijazah
```

## Owner-only deletion

An active owner can delete another **disabled, non-owner** account, after typing
`DELETE`. The handler reads trusted database profiles and uses the Auth Admin API;
it does not accept role claims from request metadata. Self and all owner accounts
are protected. A registered TV input blocks deletion to avoid deleting its source.

The deletion request must be audited before the Auth call. Network uncertainty is
reported as unconfirmed and staff must reload. A confirmed deletion remains a success
when the later audit-status update fails, with a warning and the original request kept.

Content/history foreign keys and Auth's storage-ownership checks are deliberately
retained. Accounts linked to historical edits or owned uploads can be blocked.
Do not delete these records or relax constraints just to remove the account.
Keep access disabled while ownership/retention is resolved. This is not a GDPR
purge or a reassignment workflow. Existing permission checks consult active profiles;
this change does not claim already-issued JWTs become cryptographically invalid.

No real account deletion or invitation is part of automated tests. Browser tests
replace only external data; helper tests use an isolated fake Auth adapter.

## References

- https://supabase.com/docs/guides/auth/auth-email-templates
- https://supabase.com/docs/guides/auth/redirect-urls
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/auth/managing-user-data
- https://supabase.com/docs/guides/auth/general-configuration
- https://supabase.com/docs/reference/javascript/auth-admin-generatelink
- https://supabase.com/docs/reference/javascript/auth-admin-createuser
- https://supabase.com/docs/reference/javascript/auth-admin-deleteuser
