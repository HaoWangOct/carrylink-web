# Indexing decisions

Indexes support known ownership, listing, commitment, and operational queries. They are not added to every foreign key or status field by default; future query plans should drive additions.

| Index | Reason |
| --- | --- |
| `listing_drafts_owner_id_updated_at_idx` | List a single owner's private drafts in reverse update order. |
| Composite keys on capacities, matches and reservations | Support paired foreign keys and Prisma's one-to-one mapping for the accepted match. |
| `trips_route_departure_status_idx` | Published-trip discovery filters a directed city pair, departure instant, and status. |
| `trips_traveler_status_idx` | Traveler dashboard/ownership lookup with lifecycle filtering. |
| `requests_route_deadline_status_idx` | Open-request discovery uses directed route, deadline, and status. |
| `requests_sender_status_idx` | Sender-owned request lists. |
| Match request/trip + status indexes | Resolve proposals from either aggregate without scanning all matches. Unique request/trip prevents duplicate saved proposals. |
| `reservations_trip_status_expiry_idx` | Capacity reconciliation and future expiry worker query current holds for a trip. |
| `reservations_one_active_per_request_idx` | Partial unique index enforces at most one HELD/COMMITTED reservation while retaining history. |
| Order request/match unique indexes | Enforce one order per request and accepted match. |
| Order trip/sender/traveler indexes | Participant histories and trip operations, ordered by creation time/status where relevant. |
| Verification user/status/created index | Retrieve a user's verification attempt history and current state. |
| Order-event order/created index | Replay one order's chronological event history. |
| `outbox_jobs_claim_idx` | Future worker claims due jobs by status and availability. Unique effect key supports deduplication. |
| Audit target/created and created indexes | Target history and retention/operations scans. |

Primary keys, one-to-one uniqueness, city code, auth issuer/subject, and outbox effect key create their own indexes. Low-cardinality status-only indexes were intentionally omitted. No geospatial, full-text, payment, or messaging index is added before those queries and modules exist.
