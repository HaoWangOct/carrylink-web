# 008: Supabase Auth development integration and owner-scoped drafts

- Status: Accepted for the development integration only. Production remains proposed.
- Date: 2026-12-16
- Author: Implementation Engineer
- Decision authority: Project owner
- Approval evidence: On 2026-12-16 the owner selected Supabase Auth for a development project, installation of its official SDK and owner-provided configuration. The request covers persistent personal trips and requests.
- Related task: [P0](../progress/2026-12-16-p0-accounts-capacity.md), [identity separation](ADR-003-account-onboarding.md), [local foundation](ADR-004-local-postgresql-foundation.md)
- Supersedes the development-only SDK deferral in [ADR-003](ADR-003-account-onboarding.md). Its production gates remain in force.

## Context and constraints

The public demo resets on reload. Its synthetic accounts cannot authorize data. Verification seeds replace every fixture and must have no access to retained drafts.

## Options considered

A separate PostgreSQL development database supports testing without touching hosted tables. A hosted database with reviewed row policies would need project and privacy decisions. The existing demo and browser storage do not provide durable ownership.

## Development decision

Keep Supabase calls in a server-only route using the official SSR client and HttpOnly cookies. Validate the session with getUser before draft operations, bind a unique configured issuer and subject to the existing user model, and store private date-only drafts separately from publishable inventory. Use owner filters and revision checks. Each creation combines the owner and a per-editor random identifier to prevent duplicate inserts on retry. Duplicate and stale submissions return 409. A session tag detects browser account changes without authorizing access. Use an opt-in loopback development mode. Never fall back to demo credentials.

## Consequences

A fresh browser session can recover both draft types by signing back in. The development database needs a separate local URL. Its public marketplace is unaffected. No cross-account sharing, publication, real order status changes, or identity checks are introduced.

## Human approval requirements

H3 and H5 production privacy, hosting, consent, recovery, provider email delivery and retention decisions remain open. The approved development emails are recorded below. Production migrations, real trip or request data and public activation of the account system remain outside this decision.

## Validation and follow-up

Use synthetic users to check persistence, ownership, stale edits, session loss, and demo isolation. Report external project verification separately from local API contract tests. See [SSR setup](https://supabase.com/docs/guides/auth/server-side/creating-a-client) and [server identity lookup](https://supabase.com/docs/reference/javascript/auth-getuser).

### Local provider verification, 2026-12-16

The original upstream contract test remains available for deterministic error injection. An additional [standalone Auth check](../database/private-accounts.md) runs the official Supabase Auth executable, a loopback-only SMTP receiver and two disposable databases. It validates OTP delivery to that receiver, token renewal, ownership, session removal and persistence across a Next server restart. It makes no hosted changes. Hosted Auth settings and real inbox delivery need a designated development project and test recipients.

### Hosted development and confirmation links, 2026-12-17

The project owner authorized a free `carrylink-dev` project in Frankfurt in the current Supabase organization on 2026-12-16. The owner separately authorized a single signup confirmation email to the organization's owner and reserved the confirmation click for themselves. See the [task record](../progress/2026-12-16-p0-accounts-capacity.md) for the approval and observed results. Only authentication runs on the hosted project. The local PostgreSQL draft database remains separate.

Use the default [email link flow](https://supabase.com/docs/guides/auth/auth-email-passwordless) alongside password signup and numeric codes. Limit account creation to registration. The server derives the return address from the validated loopback origin. The exact callback path is `/account/confirm`. The client removes the URL parameters, then submits the authorization code to the same-origin account handler. Only this handler receives the HttpOnly verifier scoped to `/api/account`. It exchanges the single-use code and verifies the user. The workspace still checks identity on every read and write.

This design requires the initiating browser profile and host to complete [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow). Email confirmation alone does not establish a CarryLink session. The standalone `--link-only` check exercises the callback without sending mail outside the machine. The development server excludes the callback from request logging and the [launch instructions](../database/private-accounts.md) limit local trace collection.

On 2026-12-17 the owner authorized one additional login email for the same verified account, with the owner opening the link in Chrome. The hosted session and local workspace read both succeeded. The owner also authorized publishing the changes through GitHub and Vercel. The deployed public demo retains the server-side restrictions on development accounts and databases.
