# Local PostgreSQL foundation

## Task goal and scope

Implementation Engineer. Establish a local-only PostgreSQL/Prisma database foundation, first migration, deterministic fictional seed, repository/service read slice, and capacity-reservation transaction proof. Preserve the existing frontend and account-onboarding working tree. No cloud, production auth, payment, worker, public write endpoint, commit, merge, or frontend redesign.

## Implementation summary

- Researched Mercur and official Medusa architecture; mapped modular/API/workflow principles without copying schema or adopting their runtime.
- Added PostgreSQL 17 Compose service with a named volume, loopback port, environment-owned credentials, healthcheck, and development restart policy.
- Added Prisma 7.10 with the PostgreSQL driver adapter, explicit generated output, migration configuration, scripts, and ignored generated files.
- Implemented the approved foundation schema and reviewed SQL checks/indexes. Deferred policy-dependent modules.
- Added deterministic fictional users/profiles/capabilities → trips/flights/capacity → requests/matches → orders/reservations, including no-match, constrained-capacity, completed, disputed, and demo-verification cases.
- Added server-only client/transaction boundaries, trips repository/application service, development-only server-rendered read page, and atomic reservation proof with rollback-safe conditional capacity update.

## Files changed

Database/runtime: `compose.yaml`, `.env.example`, `.gitignore`, `package.json`, `package-lock.json`, `prisma.config.ts`, `prisma/schema.prisma`, initial migration, seed, `src/server/db/*`, `src/server/trips/*`, `src/app/database-trips/page.tsx`, `scripts/check-database.ts`.

Documentation: `docs/database/*`, `docs/decisions/ADR-004-local-postgresql-foundation.md`, this record. Existing account-onboarding and unrelated working-tree files were preserved.

## Tests

- `npm run db:generate` — passed; Prisma Client 7.10 generated to ignored `src/generated/prisma`.
- `npx prisma validate` — passed.
- `npm run typecheck` — passed after database implementation.
- `npm run lint` — passed with zero warnings after database implementation.
- With explicit user approval, installed Homebrew PostgreSQL 17.11 and started its local service. Against dedicated local database `carrylink_verify_20260912`, the first `npm run db:migrate:deploy` applied the migration and the second reported no pending migrations.
- `npm run db:seed` twice — passed; deterministic upserts produced stable records without duplication. Node 26 emitted a non-fatal `module.register()` deprecation warning from the current `tsx` loader.
- `npm run db:check` — passed after declaring the `server-only` marker as a direct dependency. Verified connection, exact representative counts, published-trip repository/service output, invalid request constraint rejection, successful capacity reservation, over-capacity rejection, unchanged counters after rejection, and no rejected reservation row.
- `DATABASE_URL=...carrylink_verify_20260912... PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION=... npx prisma migrate reset --force` — passed after the user explicitly consented. Prisma identified only PostgreSQL database `carrylink_verify_20260912`, reapplied `20260912120000_initial_foundation`, and reported `Database reset successful`. No production URL was used.
- Post-reset schema evidence — `_prisma_migrations` contains the completed initial migration; all eight sampled core tables (`users`, `trips`, `capacities`, `requests`, `matches`, `reservations`, `orders`, `outbox_jobs`) and all three sampled custom checks exist.
- Post-reset `npm run db:seed` — passed explicitly. Post-reset `npm run db:check` — passed.
- Strengthened transaction proof — passed: a conditional capacity update followed by a deliberately duplicate reservation ID caused the insert to fail and the transaction to roll back both counters; a valid reservation then succeeded; a second over-capacity reservation was rejected without counter or row changes; cleanup restored the proof fixture.
- Opt-in server-rendered slice — passed against the production build on port 3210 with `CARRYLINK_DATABASE_DEMO=enabled`: returned Shanghai → Berlin, Demo Traveler Alpha, and 5.0 kg available from PostgreSQL. The pre-existing dev server on port 3000 was preserved; the temporary port-3210 server was stopped.
- `npm run build` — passed against Next.js 16.3.4; all 15 routes generated and `/database-trips` remained dynamic. The first sandbox run failed because the CSS worker could not bind a local port. An initial escalated retry reused the poisoned cache; the failed `.next` directory was moved recoverably to `/private/tmp/carrylink-db-next-failed-20260912`, then a fresh escalated build passed.
- `git diff --check` — passed.
- `npm audit --omit=dev` — reports four high-severity findings in the Prisma CLI dependency path (`prisma` → `@prisma/config`/`deepmerge-ts` and `mysql2`). The installed application uses PostgreSQL through `@prisma/adapter-pg`, not MySQL. npm's offered fix is a breaking downgrade to Prisma 6.19.3 and was not applied. Prisma 7.10.0 is the latest stable registry release; Prisma 8 is release-candidate only at this date.

## Decisions

[ADR-004](../decisions/ADR-004-local-postgresql-foundation.md) records the accepted local PostgreSQL/Prisma foundation and deferred production hosting. Money uses nullable integer minor units/currency only; fictional orders remain `NOT_QUOTED`. The transaction service assumes an accepted match and does not decide consent or hold timing.

## Known limitations

- Docker Compose itself remains unexecuted because Docker is unavailable; equivalent PostgreSQL 17.11 behavior was verified through the documented native fallback. The dedicated local verification database remains available with fictional seed data.
- The opt-in local read route is intentionally unstyled beyond basic existing utilities, disabled unless `CARRYLINK_DATABASE_DEMO=enabled`, and not linked publicly; no new Figma screen exists for this diagnostic proof.
- No payment/refund/payout, messaging, custody, dispute, review, risk, provider-event, ledger, worker, production roles/RLS, backup, or cloud setup exists.
- Prisma 7 officially recommends active LTS Node releases; this machine uses Node 26.8.2. Generation/type checks pass, but live database checks should also be repeated under the project's production Node LTS once selected.
- The Prisma development CLI has four high-severity transitive audit findings as described above; no forced breaking downgrade was applied. Review upstream resolution before deployment work.

## Next steps

1. Reviewer/Historian reviews schema invariants, migration SQL, seed privacy, boundaries, and live evidence.
2. Remove the dedicated local verification database when it is no longer useful; no production or unrelated database cleanup is authorized by this task.
3. Obtain human decisions for item eligibility, consent/hold expiry, order transitions, money, identity, retention, and production hosting before dependent implementation.

## Review status

Ready for review: **YES**. Live PostgreSQL migration, repeat deploy, deterministic seed, destructive reset/recreate, representative read, constraint, transaction, rollback, typecheck, lint, build, and diff checks pass. Independent Reviewer/Historian review remains pending.

## Independent Reviewer / Historian audit — 2026-09-12

**Review result: CHANGES REQUIRED. Ready to merge: NO.** The local architecture is appropriate, but the implementation is not accepted pending R1–R4 below. The preceding implementation report is preserved as historical evidence; its readiness statement is not this review's approval.

### Scope and repository evidence

Reviewed HEAD `612d2ed` plus the current working tree on **`feature/account-onboarding`**. The review request named `feature/frontend-interactions`; actual checkout and prior implementation history identify account-onboarding. No branch switch was performed. Read architecture/domain/roadmap, ADR-001/004, database documentation, debt/history, schema, complete initial migration, seed, database/trips services, read page, Compose/environment/package files and relevant diffs. Existing navigation/auth work predates this database sprint and remains separate. No existing lockfile package version changed relative to HEAD; database tooling additions explain the dependency expansion.

Reviewer writes are limited to this record and `docs/technical-debt.md`. No application/schema/migration/dependency edits, installs, commits, merges, reset, seed, test-data deletion or other database writes occurred. `db:check` was deliberately not executed: inspection shows it deletes reservations and overwrites counters. All reviewer PostgreSQL queries used the explicit local `carrylink_verify_20260912` URL with `PGOPTIONS='-c default_transaction_read_only=on'`; the server confirmed read-only mode.

### Required corrections

**R1 — High: seed reruns can break reservation/capacity consistency.** `prisma/seed.ts:48` deletes only one fixed proof reservation. Lines 146–155 reset capacity counters to fixed fixture totals while retaining all other reservations. A valid call to `createCapacityReservation` without the optional fixed ID creates a random-ID hold on the seeded Berlin→Shanghai trip; reseeding retains that hold but sets its reserved counters to zero. A later request can then consume already reserved capacity. This is established by the two source paths, not a reviewer write reproduction. The current clean fixture is consistent; it does not disprove the rerun defect. Define and document explicit seed ownership semantics; preserve/recompute counters from retained reservations or fail safely on a modified fixture graph. Test seed → ordinary successful reservation → seed → counter/active-row agreement and subsequent rejection. Do not solve this by silently deleting unrelated developer records. Stable IDs/counts in two consecutive clean seeds are insufficient evidence of safe reruns.

**R2 — Medium: nullable money CHECK accepts incomplete quotes.** `prisma/migrations/20260912120000_initial_foundation/migration.sql:519` permits `(100, NULL)` and `(NULL, 'EUR')`, because the expression becomes NULL and PostgreSQL CHECK accepts unknown. Independently read the installed constraint using `pg_get_constraintdef` and evaluated the same money expression over a VALUES table; `expression IS NOT FALSE` returned true for both invalid combinations. No order insert was attempted. Require both fields non-null in the populated branch (and retain nonnegative amount/currency checks); add cases for each missing field, both absent, valid pair, negative amount, and malformed currency. This repairs an already implemented representation invariant without selecting pricing policy.

**R3 — High: development mutation scripts do not enforce their target boundary.** `scripts/check-database.ts:7,40–45,93–98` loads the general application `DATABASE_URL`, deletes a fixed reservation, and zeroes capacity counters. `prisma/seed.ts:7–10,48–51` also accepts any configured URL before performing deletes/upserts. Neither validates a dedicated local database or requires a deliberate test/seed opt-in. The local guide presents `db:check` as a verification command on the normal development database without disclosing these mutations. A copied environment or populated development database can therefore receive destructive fixture operations; exact record counts do not establish safe ownership. This is a concrete code path, not evidence that production was accessed. Add shared fail-closed local target validation before connection/mutation, require explicit test database configuration for the suite, and document its destructive fixture behavior. Do not treat Prisma's reset-specific AI consent mechanism as protection for ordinary client writes.

**R4 — Medium: read-query validation normalizes impossible calendar dates.** `src/server/trips/list-published-trips.ts:41` checks only regex and finite Date value. Independently invoked the exported service with an injected read-only fake repository: `departingOnOrAfter: '2030-02-30'` reached the repository as `2030-03-02T00:00:00.000Z`. Reject normalized/nonexistent dates by calendar validation or an ISO date round trip before querying. Cover leap and non-leap February boundaries; no database mutation or product policy decision is necessary.

### Architecture, schema and transaction assessment

The opt-in Server Component calls the trips service → repository → Prisma → PostgreSQL. Database/service modules import `server-only`; no client component imports Prisma or receives credentials. The repository selects public display/route/capacity fields and caps reads at 50. Account demo auth remains in its own module with no database import. The reservation operation is a bounded transaction coordinator; a separate repository for every command is unnecessary now.

UUID keys, unique issuer/subject, one profile/capability per user, owned trips/flight sequence/capacity, integer units, timestamptz/date distinction, separate order physical/financial/case states, foreign keys and the partial unique active-reservation index are appropriate. Migration DDL is additive initialization with no DROP/TRUNCATE or hidden data setup. Prisma models and SQL agree on the inspected objects; custom CHECKs and the partial index are intentionally SQL-only. The migration is source-control appropriate but currently untracked, consistent with the no-commit instruction. A migration lock file is absent; include standard provider-lock metadata when preparing the eventual implementation handoff.

The serializable transaction and conditional UPDATE serialize competing capacity writes and prevent overselling **through this operation while counters are consistent**. A failed insert rolls the update back; one active request reservation is independently unique. The existing suite covers sequential success, insufficient weight/volume, and duplicate-ID rollback. It contains no simultaneous competing calls, stale-version cases, separate weight-only/volume-only exhaustion, or exact-boundary cases. PostgreSQL serialization errors currently propagate without retry/domain-error mapping. Concurrency safety follows from the code/DB isolation design; no executed concurrency test is claimed. Add concurrent conflict coverage during the R1/R3 correction pass; a complete production engine is not requested.

Accepted status and input versions are checked, but consent timestamps, match expiry, future hold expiry, route/date eligibility and actor authorization are not. All five seeded accepted matches lack consent timestamps, confirmed read-only. This is acceptable only as a documented prevalidated fixture/transaction proof under ADR-004; do not reuse it as a real acceptance command. A past expiry currently still creates HELD capacity. Full lifecycle/expiry release, dimensions, idempotency and bounded conflict recovery remain before live integration.

Further schema limits need explicit future treatment: separate foreign keys do not enforce order/match/request/trip participant agreement; counters are not automatically tied to reservation sums; JSON snapshots and audit/event rows are not database-immutable, and seed upserts overwrite them. Global unique request→order and request/trip→match plus unique match→reservation prohibit some historical rebooking/reproposal patterns despite the domain's active-commitment language. Resolve lifecycle cardinality with approved rebooking policy before implementing it. Do not advertise these as already enforced invariants.

### Seed, local development and privacy

Fictional graph includes five users, three trips, six requests, three orders, no-match demand, constrained capacity, completed/disputed state and pending demo verification. Fixed IDs and upserts provide repeatable clean-fixture counts, not byte-identical data: timestamps change and some optional fields are left as previously edited. The completed order on a future published trip with NOT_QUOTED financial state is a synthetic scenario, not a valid production lifecycle demonstration. R1 governs unsafe reruns; no additional payment/dispute/messaging tables are demanded.

Compose pins PostgreSQL 17.11, uses environment variables, a named external-to-repo volume, loopback port, healthcheck and development restart policy. Docker absence is not a blocker; native PostgreSQL 17.11 was independently queried. The fallback is broadly workable but should provide concrete role/password/database creation commands and mention that `.env` is not automatically exported into shell readiness commands. The guide's “reset schema and reseed” bullet is inaccurate for Prisma 7: seed must run explicitly, as its later sequence correctly says. Changing POSTGRES_PORT also requires changing DATABASE_URL. These are runbook corrections, not reasons to install another runtime.

Environment example contains placeholders, no real credentials. Generated Prisma client is ignored. No database binaries/documents are stored in schema rows. Classification covers names, DOB, address, email/phone, verification, future documents, messages/evidence, audit and provider references with sensible storage ownership. It uses PUBLIC/SENSITIVE/HIGHLY SENSITIVE but does not define PRIVATE separately. Production access/retention policies remain proposals; tables in `public` do not themselves mean anonymous exposure, and there is no Data API configured. The opt-in read flag is not host/auth authorization; restrict use to fictional local data. No GDPR/compliance conclusion is made.

### Dependencies and upstream pattern review

Fresh `npm audit --omit=dev` reproduces four high-severity affected package entries: `prisma`, `@prisma/config`, `deepmerge-ts`, `mysql2`. This is not four independently reachable application vulnerabilities. Installed Prisma pins mysql2 3.15.3 and its config pins deepmerge-ts 7.1.5. The application connection path uses `@prisma/adapter-pg`/pg; no MySQL endpoint or arbitrary recursive config-input path was found. These are non-blocking local tooling debt on current evidence, not a blanket runtime-safety certification or production acceptance. The audit still reports them with `--omit=dev`, so the earlier “CLI-only” wording must not imply production install graphs necessarily exclude them.

Registry metadata lists mysql2 3.23.1+ in the same major, above both cited advisory ranges. A scoped transitive override to a patched 3.x is a reasonable remediation candidate that avoids a Prisma downgrade, but Prisma's exact pin means compatibility must be tested. Deepmerge-ts remediation crosses to major 8; do not assume a safe non-breaking override. Prefer an upstream patched Prisma/config release for that path. No dependency was changed and no remediation was claimed tested. See [DeepmergeTS advisory](https://github.com/advisories/GHSA-ggr8-5vv4-36mx) and [MySQL2 decompression advisory](https://github.com/advisories/GHSA-rgwj-5xj2-c3m3). Node 26/tsx warning is reproduced, non-fatal; select/test a supported LTS before production.

Rechecked [Mercur repository](https://github.com/mercurjs/mercur) and [Medusa module isolation](https://docs.medusajs.com/learn/fundamentals/modules/isolation). Reference note appropriately distinguishes API/module/workflow inspiration from CarryLink decisions and non-adoption. No vendor/product/catalog tables, Medusa/Mercur runtime, Redis, Kafka, Kubernetes, microservices or cloud setup were imported. Ordinary PostgreSQL schema and pg adapter remain compatible in principle with managed PostgreSQL, including Supabase/RDS; no provider deployment or production access policy was tested.

### Independent checks versus implementation evidence

- Independently executed: `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check` — pass. Build completed static generation and reported the database slice dynamic. No application change was needed.
- Read-only PostgreSQL: database identity/version/read-only mode; completed migration ledger; 16 application tables; actual money CHECK; partial unique index; counts 5/3/6/3; published route capacities 5000/1200/2000 grams; active-reservation sums equal stored counters in the present clean fixture; five ACCEPTED matches lack consent timestamps — verified.
- Nonmutating injected-repository service call reproduces R4. Read-only VALUES expression evaluation reproduces R2's constraint logic.
- Earlier tool outputs support fresh migration, repeat deploy, seed/rerun, explicitly consented reset, sequential reservation success/rejection/rollback and server-rendered page. They are implementation evidence, not newly executed reviewer tests. Current ledger corroborates applied migration but does not by itself prove historical reset or rerun behavior.
- Not run: reset, seed, migrate deploy/dev, `db:check`, concurrent write experiments, browser/auth regression suite, Docker startup, production services. Browser/auth evidence remains historical; import/lockfile/build inspection found no database coupling regression.

### Resolution and decision gates

R1–R4 remain **open**, returned to Implementation Engineer. Preserve the existing account-onboarding work. Correct the bounded defects and run guarded isolated regression checks, then request re-review. Architecture direction is endorsed; implementation merge acceptance is withheld. No production operating, customs, identity/collection/retention, pricing/refund/payout, consent/expiry/cancellation, custody/liability or hosting decision is granted by this review. Those H1–H5 decisions remain with the responsible humans.

## R1–R4 correction pass — Implementation Engineer

User explicitly authorized these four corrections on `feature/account-onboarding`, preserving existing work with no commit/merge/branch switch. Number mapping: the correction brief's **R2 is target safety (review R3/TD-011)** and **R3 is money (review R2/TD-010)**. The historical review above remains intact.

### Implementation and decisions

- **R1 seed:** selected the user's preferred deterministic replacement strategy. After target validation, the seed deletes all 16 application tables' rows in dependency order and rebuilds the fictional graph within the same transaction. This removes arbitrary additional holds together with their counters rather than retaining one side. Migration history is untouched. Every row in a verification database is expressly disposable; edited fixture data is not preserved. Stable IDs/values/relationships remain deterministic, timestamps are regenerated. This is fixture ownership, not production cancellation/deletion policy.
- **R2 safety:** added shared `scripts/database-target.ts` guard to Prisma CLI config, seed and both check entry points. Requires explicit verification mode, non-production environment, loopback hostname, `carrylink_verify_*` name with restricted characters, and no alternate connection query options. All data mutations remain confined to the dedicated fictional local database. No arbitrary/hosted target is permitted. Prisma reset consent protection remains unchanged. `.env.example` and runbook now reflect the exact disposable-database contract and disclose mutating checks.
- **R3 money:** added follow-up migration `20260912130000_quote_pair_check` requiring explicit non-null amount/currency in the populated branch. Initial migration preserved. Nullable Prisma fields remain appropriate for NOT_QUOTED; no pricing/fee/currency selection or calculation policy changed.
- **R4 dates:** validate the constructed UTC date by round-tripping its YYYY-MM-DD string. Impossible dates fail before repository access; valid dates retain midnight UTC behavior. IANA zone storage and auth/frontend flows unchanged.

### Files changed in this correction pass

`prisma/seed.ts`, `prisma.config.ts`, new quote-check migration, `scripts/database-target.ts`, `scripts/check-database.ts`, `scripts/check-database-corrections.ts`, `src/server/trips/list-published-trips.ts`, `package.json` (one test script), `.env.example`, database local-development/schema docs, this record, and `docs/technical-debt.md`. No new dependencies, schema models, auth changes or infrastructure installation. Existing ADR-004 local foundation remains applicable; this correction introduces no new production architecture decision.

### Executed evidence

Database commands explicitly used `DATABASE_URL=postgresql://<local-user>@127.0.0.1:5432/carrylink_verify_20260912?schema=public` and `CARRYLINK_DATABASE_MODE=verification`. No credentials are stored in this URL and no production URL was used.

- `npm run db:migrate:deploy` — passed; applied only the new quote-pair migration on existing local schema.
- `npm run db:check:corrections` — passed. Guard accepted recognized local target and refused arbitrary local DB, remote host, alternate-host query parameter, missing mode and production environment. For each unsafe configuration, actual seed/check/reset CLI processes exited with the guard error before connecting; no successful reset was run.
- Seed fixture reconstruction starts with empty application tables inside its transaction, then recreates the complete graph. The test seeded, created an ordinary random-ID reservation (count 4), reseeded (restored original 3-row reservation projection), seeded again and checked all capacity counters against active reservation sums. All passed; whole-graph replacement semantics exercised, not just duplicate upserts.
- Quote tests executed UPDATE inside independent rolled-back transactions: amount+EUR and both NULL accepted; amount-only, currency-only, negative amount, lowercase and malformed currency rejected with PostgreSQL `23514` from the exact quote CHECK. Fixture quotes remain unmodified.
- Date tests passed for 2030-02-28, 2030-03-02, 2032-02-29, 2000-02-29; rejected 2030-02-29/30, 1900-02-29, April 31, month 13/00 and day 00 before fake repository access.
- `npm run db:check` — passed after correction suite: counts, representative read, invalid-request constraint, valid reservation, over-capacity rejection and duplicate-ID rollback remained correct.
- Initial typecheck found widened NODE_ENV literal types in the new test harness; corrected with literal assertions. Final `npm run typecheck`, `npm run lint`, `npm run build`, `git diff --check` — passed. No application change was needed to resolve lint/build.

### Limitations and handoff

Only fictional fixture records in the dedicated local verification DB were removed and reconstructed; prior extra fixture edits are recoverable only from any developer-held backup. No other database, schema reset, repository reset, main, account work, or dependency version was touched. PostgreSQL/Prisma audit debt, Node/tsx deprecation, Docker availability and concurrency/lifecycle work remain as previously reviewed and explicitly outside this pass.

**R1–R4 implemented and regression-verified; ready for Reviewer/Historian re-review: YES.** No independent closure or merge approval claimed. Next step: re-review these corrections and their fixture ownership/safety contract.

## Final independent re-review — Reviewer / Historian

2026-09-12. **Review result: PASS WITH CONCERNS. Ready to merge: YES for the reviewed local PostgreSQL foundation.** This supersedes the earlier database CHANGES REQUIRED outcome without erasing it. It is not production approval or a renewed sign-off of unrelated account-onboarding work.

### Goal, scope and verification method

Independently inspect the four corrections against the final review brief, ADR-004 and existing evidence. Branch remains `feature/account-onboarding`, HEAD `612d2ed` plus the existing working tree. Read repository/role instructions, architecture/domain/roadmap, ADR-001/004, database documentation, history/debt, correction implementation, transaction/read boundaries and Git diffs. Final numbering uses R2 target safety and R3 money; the first review numbered those oppositely.

Only read-only inspection and recorded execution evidence were used. No database connection, seed, mutating check, migration/reset command, dependency installation, application edit, branch switch, commit or merge occurred. Typecheck/lint/build and database results below are the recorded implementation results, not fresh reviewer executions. `git diff --check` passed during this review. Lockfile comparison found no removed packages or changed existing package versions; the 174 added entries resolve through the npm registry. Git status/diff inspection includes the untracked database files, which ordinary `git diff --stat` omits.

### Previous findings resolved

| Finding | Result and evidence |
| --- | --- |
| R1 — seed consistency / TD-009 | **PASS.** `prisma/seed.ts` guards its target before client construction, deletes all 16 application tables in dependency order, then rebuilds the fictional graph inside the same transaction. Extra random-ID holds cannot survive while counters reset. Three committed reservations sum to the seeded 3,000 g / 20,000 cm³; the other capacities have no retained holds. Recorded correction tests demonstrate seed → random-ID reservation → reseed restoring the original reservation projection, another seed and agreement of every counter with active rows. IDs, values and relationships are deterministic; timestamps regenerate. Whole-graph deletion is explicitly authorized/documented only for disposable fixtures without concurrent writers. |
| R2 — target safety / TD-011 | **PASS.** `scripts/database-target.ts` requires explicit verification mode, non-production NODE_ENV, PostgreSQL protocol, loopback hostname and a restricted `carrylink_verify_*` name. Only `schema=public` query options are accepted. Seed and both check scripts call it before connecting; configured Prisma CLI uses the same guard. Missing URL does not authorize data operations. Example environment and runbook consistently disclose ownership/mutations. Recorded real unsafe seed/check/reset entry-point probes exited with the guard error before connecting. Prisma's separate reset consent safeguard remains untouched. This is accidental-target protection, not resistance to edited tooling or a deliberately configured local tunnel. |
| R3 — money constraint / TD-010 | **PASS.** Follow-up migration `20260912130000_quote_pair_check` preserves migration history and explicitly requires both fields non-null in the populated branch, retaining nonnegative amount and uppercase three-letter currency checks. Both-null remains valid. Prisma's nullable BigInt/Char(3) fields agree; SQL supplies the cross-field invariant. Recorded rolled-back SQL updates accept valid/absent pairs and reject each partial pair, negative amount, lowercase and malformed currency with SQLSTATE 23514 and the named constraint. |
| R4 — strict dates / TD-012 | **PASS.** `list-published-trips.ts` checks format, finite date and exact UTC ISO date round trip before repository access. JavaScript normalization cannot accept February 30 or April 31. Recorded tests accept ordinary dates, 2032-02-29 and 2000-02-29; reject 2030-02-29/30, 1900-02-29, April 31 and zero/out-of-range components. The 400-year/100-year distinction is covered. |

### Architecture, transactions and privacy

The opt-in `/database-trips` Server Component remains a small, unlinked public-field read proof: server → application service → repository → Prisma → PostgreSQL. DB and service modules remain server-only; import inspection finds no browser Prisma access or database coupling in the separate auth adapter. No credentials enter the page projection. The flag is not production authentication: use only fictional local data. No Redis/Kafka/Kubernetes/microservices were introduced, and PostgreSQL remains the canonical relational store.

The reservation coordinator retains its serializable transaction, accepted/current match and participant checks, conditional bounded capacity UPDATE and reservation insert in one transaction. Insert failure rolls back the counter update. Recorded post-correction checks passed valid reservation, over-capacity rejection, unchanged rejected state and duplicate-ID rollback. Concurrent calls were not tested; no correction weakens the existing guarantees. Full authorization/consent/expiry lifecycle, retries and cross-row invariants remain future integration work, not claims of this proof.

Data classification appropriately separates provider-owned auth secrets from application profile/private fields, restricted verification metadata and future private object storage for identity files. Fixtures are explicitly fictional with pending demo verification. No real secrets, identity binaries, generated DB data or unrelated destructive changes were found in the reviewed changes. Generated Prisma output remains ignored. Existing account-onboarding/navigation changes remain preserved; no new account/browser regression execution is claimed.

### Migration and check evidence

Recorded original execution supports fresh initial migration, no-op repeated deploy, explicitly consented reset of only `carrylink_verify_20260912`, recreated schema, explicit post-reset seed and verification. Correction evidence separately supports application of the follow-up migration, corrected reseeding/quote/guard/date checks and the existing transaction suite. The reset predates the quote correction: a fresh reset of the complete two-migration chain is **not** claimed. The additive follow-up and successful upgrade are sufficient for this bounded review; future full-chain rehearsal remains useful. Recorded final typecheck, lint, build and diff checks all passed. No destructive operations were repeated to obtain acceptance.

### Remaining concerns, decisions and handoff

- TD-013 remains non-blocking for local development: recorded Prisma/config/deepmerge-ts/mysql2 high-severity audit entries and Node 26/tsx warning. The application uses the PostgreSQL adapter, not MySQL; no demonstrated reachable vulnerable application path was found. This does not certify production safety or imply production install graphs omit the CLI. No fresh audit/registry lookup or dependency remediation was performed.
- TD-014 retains concurrency/conflict recovery, lifecycle/expiry/auth integration, cross-row agreement, history protection, rebooking cardinality, Docker execution and native provisioning/provider-lock metadata refinements. No simultaneous-writer or production-readiness claim is made.
- Human approvals remain required for eligibility/customs, consent/hold/cancellation/custody and liability, payment/fees/currency/refunds/payouts, identity/KYC/privacy/retention, hosting and launch. ADR-001 stays proposed; only ADR-004's local scope is accepted.

**Blockers: none for this local foundation.** R1–R4 / TD-009–012 are closed by this re-review. Next step is the human-controlled merge/release workflow, preserving the separate account task's review status and retaining TD-013/014 before live integration. Reviewer files changed: this progress record and `docs/technical-debt.md` only.
