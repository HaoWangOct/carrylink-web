# ADR-004: Local PostgreSQL and Prisma database foundation

- Status: Accepted for local development foundation; production hosting remains undecided
- Date: 2026-09-12
- Author: Implementation Engineer
- Decision authority: User request dated 2026-09-12
- Approval evidence: The local-database foundation task explicitly authorizes PostgreSQL, provisionally Prisma, migrations, deterministic seed data, a read slice, and a transaction proof
- Related: [architecture](../architecture/architecture.md), [domain model](../architecture/domain-model.md), [database guide](../database/README.md), [task record](../progress/2026-09-12-local-postgresql-foundation.md)

## Context

CarryLink needs reproducible relational persistence before replacing mock marketplace flows. Capacity commitments, exclusive request commitments, immutable order snapshots, and durable jobs need foreign keys, checks, uniqueness, and transactions. The existing account-onboarding adapter is demo-only and does not establish a production identity provider.

## Decision

Use PostgreSQL 17 for local development through Docker Compose, with native PostgreSQL 17 as a documented fallback. Use Prisma ORM 7.10 with its PostgreSQL driver adapter for typed ordinary access and committed SQL migrations for database-specific checks. Keep database access server-only behind repositories and application services. Generated Prisma client files are reproducible artifacts and remain ignored.

The first schema implements the identity reference/profile, participant capabilities, city, trip/flight/capacity, request/match/reservation/order, verification metadata, order event, audit, and outbox-job foundations. Money-bearing provider operations, messaging, custody, disputes, reviews, risk, and accounting are deferred until their domain and policy gates are approved.

Capacity reservation uses a serializable transaction plus a conditional PostgreSQL update. The database counter check prevents reserved units exceeding totals, and reservation creation rolls back with the counter update on failure. The proof assumes an accepted, non-stale match; it does not decide how consent is obtained or how long a hold lasts.

## Consequences

Fresh local databases are reproducible from migrations and seeds, while UI code cannot import Prisma through the intended boundary. Some invariants span rows and still require guarded services. PostgreSQL check constraints and a partial unique index are maintained in reviewed migration SQL because Prisma schema cannot represent them directly.

PostgreSQL is the portability boundary. No Supabase, RDS, production credentials, cloud resources, Redis, worker runtime, payment provider, or auth provider is configured. A later managed PostgreSQL decision must evaluate region, backups, pooling, migration operations, privacy, availability, and cost separately.
