# CarryLink database foundation

This directory documents the **local development database**, not a production database or launch-ready marketplace backend.

CarryLink uses PostgreSQL as its canonical relational database and Prisma as the provisional typed data-access tool. UI and HTTP code call application services; services call module repositories; repositories and transaction coordinators use Prisma; Prisma connects to PostgreSQL. Server Components call services directly rather than making HTTP requests back into the same application. Prisma must not be imported into Client Components.

## Local paths

Use [fixture verification](local-development.md) for reservation tests and [development accounts](private-accounts.md) for private user drafts. They require separate databases. See [ADR-007](../decisions/ADR-007-capacity-integrity.md) and [ADR-008](../decisions/ADR-008-supabase-private-drafts.md).

## Current scope

- Foundation: identity reference, private profile, sender/traveler capability, city, trip, flight, capacity, request, saved match, reservation, order, identity-verification metadata, order event, audit log, and outbox job.
- First real transaction: atomic capacity reservation for an already accepted/current match, with one active request reservation and bounded integer weight/volume.
- [Order sandbox](order-sandbox.md) covers opt-in test trips, two-party confirmation, order events and test payment attempts in the separate draft database.
- Future production modules include payment, refund, payout/account, provider event, ledger, conversations/messages, handover/delivery, review, dispute, and risk flag. These require approved policies and module-specific migrations rather than speculative columns.

The local read proof is `/database-trips` when `CARRYLINK_DATABASE_DEMO=enabled`. It validates filters, calls a trips application service and repository, and queries only on the server. It is disabled unless explicitly enabled and is not linked into the existing frontend.

See [local development](local-development.md), [schema](schema.md), [indexes](indexing.md), [data classification](data-classification.md), and [reference patterns](reference-patterns.md). The architectural decision is [ADR-004](../decisions/ADR-004-local-postgresql-foundation.md).

## Portability

Migrations target standard PostgreSQL rather than a cloud vendor. A later approved production phase may select Supabase PostgreSQL, AWS RDS, or another managed PostgreSQL provider. That phase must add environment separation, backups/restore drills, pooling, observability, access roles, encrypted storage/transport, reviewed migration execution, and regional/privacy evidence. Nothing here configures or validates production infrastructure.
