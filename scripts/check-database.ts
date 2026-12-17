import "dotenv/config";
import { randomUUID } from "node:crypto";
import { deepEqual, rejects } from "node:assert/strict";
import { Pool } from "pg";
import { requireVerificationDatabase } from "./database-target";

import { getDatabase } from "../src/server/db/client";
import { createCapacityReservation, CapacityReservationError } from "../src/server/trips/create-capacity-reservation";
import { listPublishedTrips } from "../src/server/trips/list-published-trips";

requireVerificationDatabase();
const database = getDatabase();
const proofMatchId = "60000000-0000-4000-8000-000000000004";
const rejectedMatchId = "60000000-0000-4000-8000-000000000005";
const proofReservationId = randomUUID();
const proofCapacityId = "40000000-0000-4000-8000-000000000002";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function expectDatabaseConstraint() {
  const pool = new Pool({ connectionString: requireVerificationDatabase() });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await rejects(client.query("UPDATE requests SET weight_grams=0 WHERE id=(SELECT id FROM requests LIMIT 1)"),
      { code: "23514", constraint: "requests_route_schedule_units_check" });
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await pool.end();
  }
}

async function checkReservationTransaction() {
  const baseline = await database.capacity.findUniqueOrThrow({ where: { id: proofCapacityId } });
  assert(!baseline.reservedWeightGrams && !baseline.reservedVolumeCm3 && baseline.version === 1,
    "Reservation check requires the unmodified proof fixture.");
  try {
    await rejects(createCapacityReservation({
        matchId: proofMatchId,
        // A seeded reservation already owns this primary key.
        reservationId: "71000000-0000-4000-8000-000000000001",
        expiresAt: new Date("2030-04-14T00:00:00.000Z"),
      }), { code: "P2002" });
    let capacity = await database.capacity.findUniqueOrThrow({ where: { id: proofCapacityId } });
    assert(capacity.reservedWeightGrams === 0, "Failed reservation did not roll back reserved weight.");
    assert(capacity.reservedVolumeCm3 === 0, "Failed reservation did not roll back reserved volume.");
    assert(await database.reservation.count({ where: { matchId: proofMatchId } }) === 0, "Failed reservation left a row.");

    await createCapacityReservation({
      matchId: proofMatchId,
      reservationId: proofReservationId,
      expiresAt: new Date("2030-04-14T00:00:00.000Z"),
    });

    capacity = await database.capacity.findUniqueOrThrow({ where: { id: proofCapacityId } });
    assert(capacity.reservedWeightGrams === 1_000, "Successful reservation did not reserve weight.");
    assert(capacity.reservedVolumeCm3 === 8_000, "Successful reservation did not reserve volume.");

    let unavailable = false;
    try {
      await createCapacityReservation({
        matchId: rejectedMatchId,
        expiresAt: new Date("2030-04-14T00:00:00.000Z"),
      });
    } catch (error) {
      unavailable = error instanceof CapacityReservationError && error.code === "CAPACITY_UNAVAILABLE";
    }
    assert(unavailable, "Over-capacity reservation was not rejected.");

    capacity = await database.capacity.findUniqueOrThrow({ where: { id: proofCapacityId } });
    assert(capacity.reservedWeightGrams === 1_000, "Rejected reservation changed reserved weight.");
    assert(capacity.reservedVolumeCm3 === 8_000, "Rejected reservation changed reserved volume.");
    assert(await database.reservation.count({ where: { matchId: rejectedMatchId } }) === 0, "Rejected reservation created a row.");
  } finally {
    await database.$transaction(async tx => {
      const removed = await tx.reservation.deleteMany({ where: { id: proofReservationId, matchId: proofMatchId } });
      if (removed.count) await tx.capacity.update({
        where: { id: proofCapacityId },
        data: { reservedWeightGrams: { decrement: 1000 }, reservedVolumeCm3: { decrement: 8000 }, version: { decrement: 1 } },
      });
    });
  }
}

async function main() {
  const [users, trips, requests, orders] = await Promise.all([
    database.user.count(), database.trip.count(), database.request.count(), database.order.count(),
  ]);
  assert(users === 5, `Expected 5 seeded users, found ${users}.`);
  assert(trips === 3, `Expected 3 seeded trips, found ${trips}.`);
  assert(requests === 6, `Expected 6 seeded requests, found ${requests}.`);
  assert(orders === 3, `Expected 3 seeded orders, found ${orders}.`);

  const published = await listPublishedTrips({ origin: "CN-SHANGHAI", destination: "DE-BERLIN" });
  assert(published.length === 1, "Representative published-trip query returned an unexpected result.");
  assert(published[0]?.availableWeightGrams === 5_000, "Published-trip availability is incorrect.");

  assert(published[0].availableVolumeCm3 === 40_000, "Published-trip volume is incorrect.");
  const shanghai = "30000000-0000-4000-8000-000000000001";
  const berlin = "30000000-0000-4000-8000-000000000002";
  const beijing = "30000000-0000-4000-8000-000000000003";
  for (const [filters, ids] of [
    [{}, [shanghai, berlin, beijing]],
    [{ origin: "cn-shanghai", destination: "DE-BERLIN", departingOnOrAfter: "2030-04-10" }, [shanghai]],
    [{ origin: "CN-SHANGHAI", destination: "DE-BERLIN", departingOnOrAfter: "2030-04-11" }, []],
    [{ origin: "DE-BERLIN", destination: "CN-SHANGHAI" }, [berlin]],
    [{ departingOnOrAfter: "2030-04-15" }, [berlin, beijing]],
    [{ origin: "CN-BEIJING", destination: "DE-BERLIN" }, []],
  ] as const) {
    deepEqual((await listPublishedTrips(filters)).map(trip => trip.id), ids);
  }

  await expectDatabaseConstraint();
  await checkReservationTransaction();
  console.log("Database checks passed: connection, fixtures, read query, constraints, and capacity transaction.");
}

main().finally(async () => database.$disconnect());
