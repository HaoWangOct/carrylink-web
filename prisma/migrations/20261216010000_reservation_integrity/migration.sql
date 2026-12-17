-- Existing single-column references cannot ensure these IDs belong together.
CREATE UNIQUE INDEX capacities_id_trip_id_key ON capacities (id, trip_id);
CREATE UNIQUE INDEX matches_id_trip_id_request_id_key ON matches (id, trip_id, request_id);
ALTER TABLE reservations DROP CONSTRAINT reservations_capacity_id_fkey,
  DROP CONSTRAINT reservations_match_id_fkey,
  ADD CONSTRAINT reservations_capacity_trip_fkey FOREIGN KEY (capacity_id, trip_id)
    REFERENCES capacities (id, trip_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT reservations_match_trip_request_fkey FOREIGN KEY (match_id, trip_id, request_id)
    REFERENCES matches (id, trip_id, request_id) ON DELETE RESTRICT ON UPDATE RESTRICT;
-- Prisma requires this exact key to model the one-to-one composite relation.
CREATE UNIQUE INDEX reservations_match_id_trip_id_request_id_key ON reservations (match_id, trip_id, request_id);
