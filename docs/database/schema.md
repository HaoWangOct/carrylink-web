# Initial relational schema

The source of truth is `prisma/schema.prisma` plus committed migration SQL. IDs are UUIDs; instants use `TIMESTAMPTZ`; local interpretation retains IANA time-zone identifiers; physical quantities are integer grams, cubic centimetres, and millimetres; optional money is integer minor units plus an uppercase three-letter currency.

Migration `20260912130000_quote_pair_check` corrects the initial quote CHECK without editing the previously applied migration. Amount/currency must both be absent (unquoted) or both present with the existing nonnegative-integer/uppercase-currency rules. Prisma's nullable fields remain unchanged; paired nullability is enforced by SQL.

## Implemented foundation

| Area | Tables | Important rules |
| --- | --- | --- |
| Identity/profile | `users`, `profiles`, `traveler_profiles`, `sender_capabilities`, `identity_verifications` | Unique issuer/subject, one profile/capability per user, provider-owned auth secrets excluded, verification metadata only. |
| Private drafts | `listing_drafts` | Owner, type, route, calendar dates, integer measures, type-specific shape and monotonic edit version. No public visibility. |
| Geography/travel | `cities`, `trips`, `flights`, `capacities` | Stable city codes, distinct route endpoints, full schedule/time zones for published trips, ordered flight segments, one bounded capacity per trip. |
| Demand/matching | `requests`, `matches` | Positive integer units, valid ready/deadline interval, versioned saved proposals; search candidates are not persisted automatically. |
| Commitment | `reservations`, `orders`, `order_events` | One active reservation per request, one order per request and accepted match, distinct sender/traveler, immutable agreement snapshot, separate physical/financial/case state. |
| Development payments | `sandbox_payments` | One pending or successful attempt per order. Local simulations have no amount. PayPal Sandbox stores the configured decimal string, currency and provider references for verification only. |
| Infrastructure | `outbox_jobs`, `audit_logs` | Unique effect keys, claim index, append-oriented event/audit records with minimal JSON context. |

Cross-table acceptance rules cannot all be expressed as checks. The reservation service verifies accepted/current request, match, trip, participants, and capacity, then performs a conditional counter update and reservation insert in one serializable transaction. The database also checks that counter values remain nonnegative and never exceed totals.

The reservation migration enforces both the capacity/trip pair and match/trip/request triple. Linked orders and participants are audited in tests. Arbitrary SQL writers can still violate order-level relationships or introduce counter drift. The reservation service retries recognized serialization and deadlock failures up to five total attempts. Client and seed connections set UTC, and the final expiry comparison uses the database clock after insertion.

## Sandbox and production boundaries

The [development sandbox](order-sandbox.md) adds explicit opt-in via a trip matching a draft version. A sandbox match has a rotating confirmation reference. Each message, proof issuance, redemption and dispute entry belongs to an order. The server filters by participant and exposes only the displayed activity. The sandbox stores the configured PayPal test value separately from any future production quote or ledger.

The first real transaction needs Request, Match, Trip, Capacity, Reservation, and Order boundaries. It does not yet implement the complete match-acceptance command or order state machine because consent, item eligibility, price, expiry, cancellation, and evidence policy remain unapproved.

Future migrations will own `payments`, `refunds`, `payouts`, `payout_accounts`, `provider_events`, `ledger_entries`, `conversations`, `conversation_memberships`, `messages`, `handovers`, `deliveries`, `reviews`, `disputes`, and `risk_flags`. They are documented instead of created as placeholders so their invariants and retention rules can be approved first.

## Migration discipline

Change the Prisma schema, generate a named migration against a disposable local database, review its SQL, add any justified PostgreSQL constraints Prisma cannot express, regenerate the client, and run the complete database check. Production migration execution remains a later human-controlled operational task.
