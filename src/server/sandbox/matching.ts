import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma, type ListingDraft } from "@/generated/prisma/client";
import { cities, countryCities, type City } from "@/content/geography";
import type { Agreement, Candidate, Proposal, SandboxCommand } from "@/auth/order-sandbox";
import { AccountError } from "@/server/drafts/repository";

type Tx = Prisma.TransactionClient;
const sandbox = "sandbox-v1";
const day = (date: Date) => date.toISOString().slice(0, 10);
// The sandbox compares calendar days. Never infer a real flight time from a draft.
const endOfDay = (date: Date) => new Date(date.getTime() + 86_399_999);
const conflict = () => new AccountError(409);

async function city(tx: Tx, code: string) {
  if (!Object.hasOwn(cities, code)) throw conflict();
  const germany = countryCities.DE.includes(code as City);
  return tx.city.upsert({
    where: { code }, update: {},
    create: { id: randomUUID(), code, countryCode: germany ? "DE" : "CN", name: cities[code as City].en,
      timeZone: germany ? "Europe/Berlin" : "Asia/Shanghai" },
  });
}

export async function publish(tx: Tx, actor: string, draft: ListingDraft) {
  if (draft.kind !== "trip" || !draft.departure || day(draft.departure) < day(new Date())) throw conflict();
  const existing = await tx.trip.findUnique({ where: { id: draft.id }, include: { capacity: true } });
  if (existing) {
    if (existing.travelerId !== actor || !existing.capacity || existing.capacity.closed) throw conflict();
    if (existing.version === draft.version) return;
    if (existing.capacity.reservedWeightGrams || existing.capacity.reservedVolumeCm3) throw conflict();
  }
  const origin = await city(tx, draft.origin), destination = await city(tx, draft.destination);
  const fields = {
    originCityId: origin.id, destinationCityId: destination.id, version: draft.version,
    departureAt: draft.departure, arrivalAt: endOfDay(draft.arrival),
    originTimeZone: origin.timeZone, destinationTimeZone: destination.timeZone,
  };
  const capacity = { totalWeightGrams: draft.weightGrams, totalVolumeCm3: draft.volumeCm3 };
  if (existing) {
    await tx.trip.update({ where: { id: draft.id }, data: { ...fields,
      capacity: { update: { ...capacity, version: { increment: 1 } } } } });
  } else {
    await tx.trip.create({ data: { ...fields, id: draft.id, travelerId: actor, status: "PUBLISHED",
      capacity: { create: { ...capacity, id: randomUUID() } } } });
  }
}

// A trip is searchable only if its owner explicitly published this exact draft version.
// Use the same SQL predicate for search, sender consent, inbox validity and final confirmation.
const eligible = Prisma.sql`
  FROM listing_drafts r
  JOIN users sender ON sender.id = r.owner_id AND sender.status = 'ACTIVE'
  JOIN listing_drafts d ON d.origin = r.origin AND d.destination = r.destination
  JOIN trips t ON t.id = d.id AND t.traveler_id = d.owner_id AND t.version = d.version
  JOIN users traveler ON traveler.id = t.traveler_id AND traveler.status = 'ACTIVE'
  JOIN capacities c ON c.trip_id = t.id
  WHERE r.kind = 'request' AND d.kind = 'trip' AND r.owner_id <> t.traveler_id
    AND sender.auth_issuer = traveler.auth_issuer
    AND t.status = 'PUBLISHED' AND NOT c.closed
    AND d.departure >= (clock_timestamp() AT TIME ZONE 'UTC')::date AND d.arrival <= r.arrival
    AND c.total_weight_grams - c.reserved_weight_grams >= r.weight_grams
    AND c.total_volume_cm3 - c.reserved_volume_cm3 >= r.volume_cm3
    AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.request_id = r.id)
`;

export function candidates(tx: Tx, actor: string, draft: ListingDraft, tripId?: string) {
  if (draft.kind !== "request") throw conflict();
  return tx.$queryRaw<Candidate[]>(Prisma.sql`
    SELECT t.id AS "tripId", t.version AS "tripVersion", d.origin, d.destination,
      to_char(d.departure, 'YYYY-MM-DD') AS departure, to_char(d.arrival, 'YYYY-MM-DD') AS arrival,
      c.total_weight_grams - c.reserved_weight_grams AS "availableGrams",
      c.total_volume_cm3 - c.reserved_volume_cm3 AS "availableCm3"
    ${eligible}
      AND r.id = ${draft.id}::uuid AND r.owner_id = ${actor}::uuid AND r.version = ${draft.version}
      ${tripId ? Prisma.sql`AND t.id = ${tripId}::uuid` : Prisma.empty}
    ORDER BY d.arrival, d.departure, t.id LIMIT 50
  `);
}

export async function propose(tx: Tx, actor: string, draft: ListingDraft, cmd: Extract<SandboxCommand, { action: "propose" }>) {
  const [trip] = await candidates(tx, actor, draft, cmd.tripId);
  if (!trip || trip.tripVersion !== cmd.tripVersion) throw conflict();
  const before = await tx.match.findUnique({
    where: { requestId_tripId: { requestId: draft.id, tripId: trip.tripId } },
  });
  if (before && (before.proposerId !== actor || before.status === "ACCEPTED")) throw conflict();
  if (before?.status === "PROPOSED" && before.requestVersion === draft.version && before.tripVersion === trip.tripVersion) return;
  const { origin, destination, arrival, departure } = trip;
  const snapshot: Agreement = { origin, destination, departure, arrival, deadline: day(draft.arrival),
    grams: draft.weightGrams, cm3: draft.volumeCm3, item: draft.item!,
    dimensionsMm: [draft.lengthMm!, draft.widthMm!, draft.heightMm!] };
  const route = await tx.trip.findUniqueOrThrow({ where: { id: trip.tripId } });
  const request = {
    originCityId: route.originCityId, destinationCityId: route.destinationCityId,
    readyAt: new Date(day(new Date()) + "T00:00:00Z"), deadlineAt: endOfDay(draft.arrival),
    itemDescription: snapshot.item, weightGrams: snapshot.grams, volumeCm3: snapshot.cm3,
    lengthMm: draft.lengthMm, widthMm: draft.widthMm, heightMm: draft.heightMm, version: draft.version,
  };
  const current = await tx.request.findUnique({ where: { id: draft.id } });
  if (current && (current.senderId !== actor || current.status !== "OPEN")) throw conflict();
  await tx.request.upsert({ where: { id: draft.id }, update: request,
    create: { ...request, id: draft.id, senderId: actor, status: "OPEN" } });
  const consent = { sandboxRef: randomUUID(), requestVersion: draft.version, tripVersion: trip.tripVersion,
    status: "PROPOSED" as const, senderConsentedAt: new Date(), travelerConsentedAt: null, reasonSnapshot: snapshot };
  // Rotate the confirmation reference on revision so an old button can never accept new terms.
  await tx.match.upsert({
    where: { requestId_tripId: { requestId: draft.id, tripId: trip.tripId } }, update: consent,
    create: { ...consent, id: randomUUID(), requestId: draft.id, tripId: trip.tripId,
      proposerId: actor, rankingVersion: sandbox },
  });
}

export async function confirm(tx: Tx, actor: string, ref: string) {
  const m = await tx.match.findFirst({
    where: { sandboxRef: ref, rankingVersion: sandbox, trip: { travelerId: actor } },
    include: { trip: true, request: true },
  });
  if (!m) throw new AccountError(404);
  if (m.status === "ACCEPTED") return;
  const r = m.request;
  if (m.status !== "PROPOSED" || !m.senderConsentedAt || r.status !== "OPEN" || r.senderId !== m.proposerId ||
      r.senderId === actor || m.requestVersion !== r.version || m.tripVersion !== m.trip.version) throw conflict();
  // Lock the inputs before checking their versions and the database clock. Any failure
  // rolls back the consent, counters, order, reservation and initial event together.
  const [capacity] = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT c.id ${eligible}
      AND r.id = ${r.id}::uuid AND r.owner_id = ${r.senderId}::uuid AND r.version = ${m.requestVersion}
      AND t.id = ${m.tripId}::uuid AND t.version = ${m.tripVersion}
      AND r.weight_grams = ${r.weightGrams} AND r.volume_cm3 = ${r.volumeCm3}
    FOR UPDATE OF c, t, d, r
  `);
  if (!capacity) throw conflict();
  const reserved = await tx.$executeRaw`
    UPDATE capacities SET reserved_weight_grams = reserved_weight_grams + ${r.weightGrams},
      reserved_volume_cm3 = reserved_volume_cm3 + ${r.volumeCm3}, version = version + 1, updated_at = clock_timestamp()
    WHERE id = ${capacity.id}::uuid AND NOT closed
      AND total_weight_grams - reserved_weight_grams >= ${r.weightGrams}
      AND total_volume_cm3 - reserved_volume_cm3 >= ${r.volumeCm3}
      AND (clock_timestamp() AT TIME ZONE 'UTC')::date <= ${m.trip.departureAt!}::date
  `;
  if (reserved !== 1) throw conflict();
  const accepted = await tx.request.updateMany({ where: { id: r.id, status: "OPEN", version: m.requestVersion },
    data: { status: "COMMITTED" } });
  if (accepted.count !== 1) throw conflict();
  await tx.match.update({ where: { id: m.id }, data: { status: "ACCEPTED", travelerConsentedAt: new Date() } });
  await tx.match.updateMany({ where: { requestId: r.id, status: "PROPOSED" }, data: { status: "STALE" } });
  const orderId = randomUUID();
  await tx.order.create({ data: { id: orderId, tripId: m.tripId, requestId: r.id, matchId: m.id,
    senderId: r.senderId, travelerId: actor, agreementSnapshot: m.reasonSnapshot as Prisma.InputJsonValue } });
  await tx.reservation.create({ data: { id: randomUUID(), matchId: m.id, tripId: m.tripId, requestId: r.id,
    orderId, capacityId: capacity.id, weightGrams: r.weightGrams, volumeCm3: r.volumeCm3, status: "COMMITTED" } });
  await tx.orderEvent.create({ data: { id: randomUUID(), orderId, actorId: actor,
    actorType: "traveler", eventType: "confirmed", payload: {} } });
  // Later unique/FK checks can also wait on locks. Recheck after the last write.
  const [clock] = await tx.$queryRaw<{ valid: boolean }[]>`
    SELECT (clock_timestamp() AT TIME ZONE 'UTC')::date <= ${m.trip.departureAt!}::date AS valid`;
  if (!clock.valid) throw conflict();
}

export async function proposals(tx: Tx, actor: string): Promise<Proposal[]> {
  const pending = await tx.match.findMany({
    where: { rankingVersion: sandbox, sandboxRef: { not: null }, status: "PROPOSED",
      OR: [{ proposerId: actor }, { trip: { travelerId: actor } }] },
    orderBy: [{ senderConsentedAt: "desc" }, { id: "asc" }],
  });
  if (!pending.length) return [];
  const valid = await tx.$queryRaw<{ ref: string }[]>(Prisma.sql`
    SELECT m.sandbox_ref AS ref FROM matches m WHERE m.status = 'PROPOSED'
      AND m.sandbox_ref IS NOT NULL AND EXISTS (
        SELECT 1 ${eligible}
          AND t.id = m.trip_id AND r.id = m.request_id AND r.version = m.request_version
          AND t.version = m.trip_version AND (t.traveler_id = ${actor}::uuid OR r.owner_id = ${actor}::uuid)
      )
  `);
  const refs = new Set(valid.map(row => row.ref));
  return pending.map(m => ({
    ...m.reasonSnapshot as Agreement, matchId: m.sandboxRef!,
    role: m.proposerId === actor ? "sender" : "traveler",
    proposedAt: m.senderConsentedAt!.toISOString(), stale: !refs.has(m.sandboxRef!),
  }));
}
