import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";
import { requireVerificationDatabase } from "./database-target";
import { getDatabase } from "../src/server/db/client";
import { CapacityReservationError, createCapacityReservation } from "../src/server/trips/create-capacity-reservation";

const pool = new Pool({ connectionString: requireVerificationDatabase() });
const db = getDatabase();
const future = () => new Date(Date.now() + 3_600_000);
const reserve = (matchId: string) => createCapacityReservation({ matchId, expiresAt: future() });
const expected = (code: string) => (error: unknown) =>
  error instanceof CapacityReservationError && error.code === code;

async function audit() {
  const { rows } = await pool.query(`
    SELECT c.id FROM capacities c LEFT JOIN reservations r
      ON r.capacity_id = c.id AND r.status IN ('HELD', 'COMMITTED')
    GROUP BY c.id HAVING c.reserved_weight_grams <> coalesce(sum(r.weight_grams),0)
      OR c.reserved_volume_cm3 <> coalesce(sum(r.volume_cm3),0)
      OR c.reserved_weight_grams > c.total_weight_grams
      OR c.reserved_volume_cm3 > c.total_volume_cm3`);
  assert.deepEqual(rows, [], "Active ledger and capacity counters must agree");
  const mismatches = await pool.query(`
    SELECT r.id FROM reservations r
    JOIN matches m ON m.id = r.match_id
    JOIN requests q ON q.id = r.request_id
    JOIN trips t ON t.id = r.trip_id
    JOIN capacities c ON c.id = r.capacity_id
    LEFT JOIN orders o ON o.id = r.order_id
    WHERE c.trip_id <> r.trip_id OR m.trip_id <> r.trip_id OR m.request_id <> r.request_id
       OR (m.request_version = q.version AND (q.weight_grams, q.volume_cm3) <> (r.weight_grams, r.volume_cm3))
       OR (r.order_id IS NOT NULL AND
         (o.trip_id, o.request_id, o.match_id, o.traveler_id, o.sender_id)
         IS DISTINCT FROM (r.trip_id, r.request_id, r.match_id, t.traveler_id, q.sender_id))`);
  assert.deepEqual(mismatches.rows, [], "Linked order, participants, request and reserved quantities must agree");
}

// Hold the target rows until every writer reaches the conditional UPDATE.
// A sequential execution or a connection failure must never count as a race.
async function overlap(capacities: string[], matches: string[], expireWhileWaiting = false) {
  const blocker = await pool.connect();
  let writers: Promise<PromiseSettledResult<Awaited<ReturnType<typeof reserve>>>[]> | undefined;
  try {
    await blocker.query("BEGIN");
    await blocker.query("SELECT id FROM capacities WHERE id = ANY($1::uuid[]) FOR UPDATE", [capacities]);
    const expiresAt = expireWhileWaiting ? new Date(Date.now() + 1000) : future();
    writers = Promise.allSettled(matches.map(matchId => createCapacityReservation({ matchId, expiresAt })));
    const deadline = Date.now() + 4500;
    for (;;) {
      const result = await pool.query(`SELECT count(*)::int AS waiting FROM pg_stat_activity
        WHERE datname=current_database() AND wait_event_type='Lock' AND state='active'
          AND query LIKE '%UPDATE "capacities"%'`);
      if (result.rows[0].waiting >= matches.length) break;
      assert.ok(Date.now() < deadline, "Not all concurrent writers reached the barrier");
      await delay(15);
    }
    if (expireWhileWaiting) await delay(Math.max(0, expiresAt.getTime() - Date.now() + 50));
  } finally {
    await blocker.query("ROLLBACK");
    blocker.release();
    await writers;
  }
  return writers;
}

type Scenario = "weight" | "volume" | "exact" | "same-match" | "same-request" | "guards";
async function run(scenario: Scenario) {
  const tripIds = [randomUUID(), randomUUID()];
  const capacities = [randomUUID(), randomUUID()];
  const count = scenario === "weight" || scenario === "volume" ? 6 : 2;
  const requests = Array.from({ length: count }, () => randomUUID());
  const matches = Array.from({ length: count }, () => randomUUID());
  const prototype = await db.trip.findUniqueOrThrow({ where: { id: "30000000-0000-4000-8000-000000000002" } });
  const senderId = "20000000-0000-4000-8000-000000000004";
  const { originCityId, destinationCityId } = prototype;
  try {
    await db.$transaction(async tx => {
      for (const [i, id] of tripIds.entries()) {
        await tx.trip.create({ data: { ...prototype, id } });
        await tx.capacity.create({ data: {
          id: capacities[i], tripId: id,
          totalWeightGrams: scenario === "weight" ? 1000 : scenario === "exact" ? 2000 : 10000,
          totalVolumeCm3: scenario === "volume" ? 8000 : scenario === "exact" ? 16000 : 80000,
        } });
      }
      for (const [i, id] of matches.entries()) {
        await tx.request.create({ data: {
          id: requests[i], senderId, originCityId, destinationCityId,
          readyAt: new Date("2030-04-01Z"), deadlineAt: new Date("2030-04-18Z"),
          itemDescription: "Concurrency fixture", weightGrams: 1000, volumeCm3: 8000, status: "COMMITTED",
        } });
        const crossTrip = scenario === "same-request" && i === 1;
        await tx.match.create({ data: {
          id, tripId: tripIds[crossTrip ? 1 : 0], requestId: requests[crossTrip ? 0 : i],
          status: "ACCEPTED", proposerId: senderId, requestVersion: 1, tripVersion: 1,
          rankingVersion: "fixture", reasonSnapshot: {},
        } });
      }
    });

    if (scenario === "guards") {
      const matchId = matches[0];
      await assert.rejects(createCapacityReservation({ matchId, expiresAt: new Date(0) }), expected("INVALID_INPUT"));
      await db.match.update({ where: { id: matchId }, data: { expiresAt: new Date(0) } });
      await assert.rejects(reserve(matchId), expected("MATCH_NOT_RESERVABLE"));
      await db.request.update({ where: { id: requests[1] }, data: { version: 2 } });
      await assert.rejects(reserve(matches[1]), expected("MATCH_NOT_RESERVABLE"));
      await db.match.update({ where: { id: matchId }, data: { expiresAt: null } });
      const [expired] = await overlap(capacities, [matchId], true);
      assert.ok(expired.status === "rejected" && expected("MATCH_NOT_RESERVABLE")(expired.reason));
      await db.capacity.update({ where: { id: capacities[0] }, data: { closed: true } });
      await assert.rejects(reserve(matchId), expected("CAPACITY_UNAVAILABLE"));
      for (const [cap, req, constraint] of [
        [capacities[1], requests[0], "reservations_capacity_trip_fkey"],
        [capacities[0], requests[1], "reservations_match_trip_request_fkey"],
      ]) {
        await assert.rejects(pool.query(`INSERT INTO reservations
          (id, capacity_id, trip_id, request_id, match_id, weight_grams, volume_cm3, status, updated_at)
          VALUES ($1,$2,$3,$4,$5,1000,8000,'HELD',now())`, [randomUUID(), cap, tripIds[0], req, matchId]),
          { code: "23503", constraint });
      }
    } else {
      const targets = scenario === "same-match" ? [matches[0], matches[0]] : matches;
      const settled = await overlap(capacities, targets);
      const winners = settled.filter(s => s.status === "fulfilled");
      const rejected = settled.filter(s => s.status === "rejected");
      const code = scenario.startsWith("same") ? "MATCH_NOT_RESERVABLE" : "CAPACITY_UNAVAILABLE";
      for (const failure of rejected) if (!expected(code)(failure.reason)) throw failure.reason;
      assert.equal(winners.length, scenario === "exact" ? 2 : 1);
      assert.equal(rejected.length, count - winners.length);
      for (const { value } of winners) {
        const { rows } = await pool.query("SELECT expires_at FROM reservations WHERE id=$1", [value.id]);
        assert.equal(rows[0].expires_at.toISOString(), value.expiresAt?.toISOString());
      }
      console.log(scenario, "overlapping writers", count, "winners", winners.length, "rejected", rejected.length);
    }
    const rows = await db.capacity.findMany({ where: { id: { in: capacities } }, include: { reservations: true } });
    assert.equal(rows.flatMap(r => r.reservations).length, scenario === "guards" ? 0 : scenario === "exact" ? 2 : 1);
    for (const row of rows) {
      assert.equal(row.version, 1 + row.reservations.length);
      assert.equal(row.reservedWeightGrams, row.reservations.length * 1000);
      assert.equal(row.reservedVolumeCm3, row.reservations.length * 8000);
    }
    await audit();
  } finally {
    await db.$transaction([
      db.reservation.deleteMany({ where: { matchId: { in: matches } } }),
      db.match.deleteMany({ where: { id: { in: matches } } }),
      db.request.deleteMany({ where: { id: { in: requests } } }),
      db.capacity.deleteMany({ where: { id: { in: capacities } } }),
      db.trip.deleteMany({ where: { id: { in: tripIds } } }),
    ]);
  }
}

try {
  const seed = await pool.query("SELECT departure_at FROM trips WHERE id='30000000-0000-4000-8000-000000000002'");
  assert.equal(seed.rows[0].departure_at.toISOString(), "2030-04-15T09:00:00.000Z");
  await audit();
  for (const scenario of ["weight", "volume", "exact", "same-match", "same-request", "guards"] as const) {
    await run(scenario);
  }
  await audit();
  console.log("PASS concurrent reservations, counters, revisions, foreign keys, expiry, stale versions and closed capacity.");
} finally {
  await db.$disconnect();
  await pool.end();
}
