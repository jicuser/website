# Account email configuration

## Member account flow

Members can choose **Create account** at `/portal`, or arrive directly at
`/portal?mode=create`. They enter a name and email address and request a verification
link. Opening the link verifies the address and signs them in. Existing members
can request a sign-in link without creating another account; existing password
sign-in remains available.

The Auth trigger creates a basic member profile. It does not accept staff roles,
owner status, permissions or family links from signup metadata. Those are approved
separately through **People & access**. A successful email request is not proof of
inbox delivery or completed verification.

## Verified production checks — 30 November 2026

Read-only checks of the production public Auth settings confirmed:

- Email authentication enabled.
- Public signup enabled (`disable_signup: false`).
- Email confirmation required (`mailer_autoconfirm: false`).
- The enabled `on_auth_user_created` trigger inserts the ID and display name only.
- New profiles default to `member`, active, with no owner status or staff permissions.

`npm run check:account` repeats the public configuration, return-origin, provider,
signup and confirmation checks without creating an account or sending an email.
The output deliberately reports SMTP delivery, hosted templates and the redirect
allowlist as requiring separate verification. The available project connector
does not expose those hosted settings; the dashboard requires sign-in.

A recent Auth log showed a confirmation mail-send event. That event does not
prove inbox delivery or establish which SMTP configuration is active. No real
signup, invitation or recovery email was sent as part of these checks.

## Prepared email templates

HTML files in the repository do not automatically update hosted Auth templates.
Back up the existing hosted subjects and HTML privately before applying changes.

| Auth template | Repository file | Subject |
| --- | --- | --- |
| Confirm signup | `supabase/email-templates/confirmation.html` | Jamatia Islamic Centre — confirm your email |
| Magic link | `supabase/email-templates/magic-link.html` | Jamatia Islamic Centre — your sign-in link |
| Invite user | `supabase/email-templates/invite.html` | Jamatia Islamic Centre — set up your account |
| Reset password | `supabase/email-templates/recovery.html` | Jamatia Islamic Centre — password reset |

Keep every action link as `{{ .ConfirmationURL }}`. This verifies the token before
redirecting. Do not replace it with the website URL or expose raw tokens in copy.

## Hosted configuration to finish

1. In Authentication URL Configuration, confirm Site URL `https://jicmasjid.org`
   and the exact allowed redirect URLs below. The website normalises its `www` alias to
   the canonical return origin. Preserve valid mobile deep links and other
   approved redirects; do not add broad wildcards or unapproved preview hosts.
2. Keep **Allow new users to sign up** and **Confirm email** enabled. Leave staff
   and family access approval in place. Do not disable confirmation to work around
   email-delivery problems.
3. Inspect the existing SMTP or Send Email Hook configuration. Supabase's built-in
   sender is restricted to project-organisation recipients and a small rate limit;
   ordinary community signup requires a production email provider. Reuse an
   approved organisation-controlled sender and existing provider if available.
   Sender name: `Jamatia Islamic Centre`. SMTP credentials belong in hosted Auth
   settings, never frontend variables, repository files or chat. Provider setup,
   paid subscriptions and DNS changes require their own concrete review.
4. Apply the four prepared templates. Disable email link rewriting/click tracking
   for authentication emails at the sending provider.
5. Check the existing `JIC_SITE_URL` Edge secret only where an override is set. The
   `manage-user/site-url.mjs` production fallback is already `https://jicmasjid.org`
   with `/admin/setup` as its invitation/recovery destination.
6. With a consenting test recipient, verify a fresh account email from request to
   inbox to signed-in `/portal`, and confirm that its profile has no staff access.
   Test an existing member's sign-in link and a staff invitation/recovery link.
   Check an expired/reused link and mobile email-browser handling. Never use an
   old email as proof that newly saved configuration works.

Website deployment and the account database are already in place. Deploying
another frontend build or Edge Function will not itself configure SMTP, hosted
templates or the Auth redirect allowlist.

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
- https://supabase.com/docs/reference/javascript/auth-admin-deleteuser
