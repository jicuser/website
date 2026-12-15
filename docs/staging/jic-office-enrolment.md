# Office setup without email: staging checkpoint

This draft tests the storage boundary only. It does not introduce a public
endpoint, register an Auth user, change Admin, or modify existing sign-in.
The SQL file is outside the migration directory. Do not apply it to production.

**Member journey:** request one account without choosing a username or role.
After verifying the person, authorised JIC staff assign a username and issue a
short-lived credential for private, in-person setup. It can only open initial
setup, not sign into My JIC. The member chooses their own password. Nobody at
JIC can see or choose that permanent password. Keep existing email sign-in.

**Staging release gates**

1. Preserve the request review and actor delegation checks. Bind setup to the
   exact approved request, existing verified Auth ID and creation nonce. Issuing,
   reissuing and recording an audit event must not expose a password or code.
2. Validate a server-only mapping to a non-deliverable Auth identifier that
   works with [managed password authentication](https://supabase.com/docs/reference/javascript/auth-signinwithpassword).
   Keep mapping data out of browser responses and logs. Test native login,
   sessions, recovery and existing email accounts against isolated Supabase
   Auth, not just the database fixture.
3. Add a shared rate limit before resolving credentials. Public replies must
   not distinguish unknown, disabled, setup-pending or wrong-password accounts.
   Test the response shape and compare timing under equivalent conditions.
4. Consume the credential via a guarded row update. Never pass plaintext to
   SQL or log it. This proof applies one winning update, but doesn't model
   independent database connections. Test concurrent claims on isolated
   Supabase, then simulate an Auth write that succeeds after a timeout. Do not
   retry a possibly completed password change, reset the claim, return a session
   or publish the mapping until completion has been verified.
5. Verify the target's protections on issue, claim and completion, including
   disable/revoke races and redundant office requests. Reissue must retire the
   old credential rather than extend it and must not allow two approvals to
   attach the same Auth account.

Keep owner access preview read-only and audited. It can show the account's
effective hubs and sections, with sample records where needed; do not sign in
as the member or show private inbox content. Official case correspondence
belongs behind separate scoped permissions. Member messaging is a separate
feature, limited to verified family, approved groups or opted-in connections,
not a searchable directory.
