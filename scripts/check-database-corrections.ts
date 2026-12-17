import "dotenv/config";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { Pool } from "pg";
import { requireDraftDatabase, requireVerificationDatabase } from "./database-target";
import { getDatabase } from "../src/server/db/client";
import { createCapacityReservation } from "../src/server/trips/create-capacity-reservation";
import { InvalidTripQueryError, listPublishedTrips } from "../src/server/trips/list-published-trips";

const connectionString = requireVerificationDatabase();
const database = getDatabase();
const seed = () => execFileSync(process.execPath, ["--import", "tsx", "prisma/seed.ts"], { env: process.env, stdio: "pipe" });

async function main() {
  const safe = { DATABASE_URL: "postgresql://fixture@127.0.0.1:5432/carrylink_verify_guard", CARRYLINK_DATABASE_MODE: "verification", NODE_ENV: "test" } as const;
  assert.ok(requireVerificationDatabase(safe));
  const drafts = safe.DATABASE_URL.replace("_verify_", "_drafts_");
  assert.ok(requireDraftDatabase({ ...safe, CARRYLINK_DRAFT_DATABASE_URL: drafts }));
  for (const url of [safe.DATABASE_URL, drafts + "?host=remote.example", drafts.replace("127.0.0.1", "remote.example")]) {
    assert.throws(() => requireDraftDatabase({ ...safe, CARRYLINK_DRAFT_DATABASE_URL: url }), /Database operation refused/);
  }
  assert.throws(() => requireDraftDatabase({ ...safe, CARRYLINK_DRAFT_DATABASE_URL: drafts, NODE_ENV: "production" }));

  for (const change of [
    { DATABASE_URL: drafts },
    { DATABASE_URL: "postgresql://fixture@127.0.0.1/arbitrary" },
    { DATABASE_URL: "postgresql://fixture@production.example/carrylink_verify_guard" },
    { DATABASE_URL: `${safe.DATABASE_URL}?host=production.example` },
    { CARRYLINK_DATABASE_MODE: "" }, { NODE_ENV: "production" },
  ] as const) {
    const environment = { ...process.env, ...safe, ...change };
    assert.throws(() => requireVerificationDatabase(environment), /Database operation refused/);
    // Each actual entry point must fail before making a connection. No unsafe
    // target is contacted and no reset consent is supplied to these probes.
    for (const args of [
      ["--import", "tsx", "prisma/seed.ts"],
      ["--conditions", "react-server", "--import", "tsx", "scripts/check-database.ts"],
      ["node_modules/prisma/build/index.js", "migrate", "reset", "--force"],
    ]) {
      const result = spawnSync(process.execPath, args, { env: environment, encoding: "utf8", timeout: 15000 });
      assert.notEqual(result.status, 0);
      assert.match(result.stdout + result.stderr, /Database operation refused/);
    }
  }
  console.log("Target guards: valid local accepted; unsafe seed/check/reset entry points refused.");

  for (const date of ["2030-02-28", "2030-03-02", "2032-02-29", "2000-02-29"]) {
    let called = false;
    await listPublishedTrips({ departingOnOrAfter: date }, { listPublished: async (filter) => {
      called = true; assert.equal(filter.departingOnOrAfter?.toISOString(), `${date}T00:00:00.000Z`); return [];
    } });
    assert.ok(called);
  }
  for (const date of ["2030-02-29", "2030-02-30", "1900-02-29", "2030-04-31", "2030-13-01", "2030-00-01", "2030-01-00"]) {
    await assert.rejects(listPublishedTrips({ departingOnOrAfter: date }, { listPublished: async () => { throw new Error("Invalid date reached repository"); } }), InvalidTripQueryError);
  }
  console.log("Calendar validation: ordinary, impossible, leap and century dates passed.");

  seed();
  const baseline = await database.reservation.findMany({ orderBy: { id: "asc" }, select: { id: true, capacityId: true, weightGrams: true, volumeCm3: true, status: true } });
  await createCapacityReservation({ matchId: "60000000-0000-4000-8000-000000000004", expiresAt: new Date("2030-04-14T00:00:00Z") });
  assert.equal(await database.reservation.count(), 4);
  seed();
  assert.deepEqual(await database.reservation.findMany({ orderBy: { id: "asc" }, select: { id: true, capacityId: true, weightGrams: true, volumeCm3: true, status: true } }), baseline);
  seed();
  for (const capacity of await database.capacity.findMany({ include: { reservations: true } })) {
    const active = capacity.reservations.filter(r => r.status === "HELD" || r.status === "COMMITTED");
    assert.equal(capacity.reservedWeightGrams, active.reduce((sum, r) => sum + r.weightGrams, 0));
    assert.equal(capacity.reservedVolumeCm3, active.reduce((sum, r) => sum + r.volumeCm3, 0));
  }
  console.log("Seed replacement: added random-ID reservation removed; repeated fixture graph and capacity totals agree.");

  const pool = new Pool({ connectionString });
  const client = await pool.connect();
  try {
    for (const [amount, currency, accepted] of [[100, "EUR", true], [null, null, true], [100, null, false], [null, "EUR", false], [-1, "EUR", false], [100, "eur", false], [100, "EU1", false]] as const) {
      await client.query("BEGIN");
      try {
        await client.query("UPDATE orders SET quote_amount_minor=$1, quote_currency=$2 WHERE id='70000000-0000-4000-8000-000000000001'", [amount, currency]);
        assert.equal(accepted, true, "Invalid quote was accepted");
      } catch (error) {
        if (accepted) throw error;
        assert.equal((error as { code?: string }).code, "23514");
        assert.equal((error as { constraint?: string }).constraint, "orders_participants_money_version_check");
      } finally { await client.query("ROLLBACK"); }
    }
  } finally { client.release(); await pool.end(); }
  console.log("Quote constraint: paired/absent accepted; partial, negative and invalid currency rejected.");
}

main().finally(async () => database.$disconnect());
