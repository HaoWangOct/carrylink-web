# 007: Local reservation integrity and conflict handling

- Status: Proposed for production, evaluated only in the verification database
- Date: 2026-12-16
- Author: Implementation Engineer
- Decision authority: Owner for product and release decisions
- Approval evidence: Owner requested independent database, concurrency and consistency verification on 2026-12-16.
- Related task: [P0](../progress/2026-12-16-p0-accounts-capacity.md), [local foundation](ADR-004-local-postgresql-foundation.md)
- Supersedes / superseded by: None

## Context and constraints

The existing proof performs a conditional update and insert in one serializable transaction. Concurrent writers can conflict and the original foreign keys do not enforce agreement among the match, request, trip and capacity.

## Options considered

An in-process lock would cover one server. Database constraints and a conditional update apply across connections. Retrying individual statements would reuse stale decisions.

## Proposed decision

Add composite foreign keys, retain the active-request unique index, retry the complete database operation for recognized serialization or deadlock errors with a bounded delay, and verify totals against the active reservation rows. Keep this proof internal. It receives an already accepted match and an explicit future expiry.

The local experiment exposed an eight-hour discrepancy in an Asia/Shanghai PostgreSQL session. Set all Prisma runtime and seed sessions to UTC. Verify expiry against the inserted value and the match using the database clock after waiting for locks. Use a separate pg connection to verify stored instants and sums. A maximum of five attempts covers only replayable database work.

## Consequences

The database can reject inconsistent joins even outside this function. Existing inconsistent rows would block migration and require investigation. Exhausted retries remain an explicit error. No background expiry or release behavior is introduced.

## Human approval requirements

Consent, release, rebooking, cancellation and authorization policy remain pending. No new public reservation API, fee or eligibility rule.

## Validation and follow-up

Use separate connections, assert overlapping updates, inspect exact rejection conditions and audit counters. Follow [PostgreSQL serialization guidance](https://www.postgresql.org/docs/17/mvcc-serialization-failure-handling.html) and [Prisma transaction guidance](https://www.prisma.io/docs/orm/prisma-client/queries/transactions).
