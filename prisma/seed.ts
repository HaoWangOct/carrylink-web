import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../src/generated/prisma/client";
import { requireVerificationDatabase } from "../scripts/database-target";

const connectionString = requireVerificationDatabase();

const database = new PrismaClient({ adapter: new PrismaPg({ connectionString, options: "-c timezone=UTC" }) });

const ids = {
  cityBerlin: "10000000-0000-4000-8000-000000000001",
  cityHamburg: "10000000-0000-4000-8000-000000000002",
  cityShanghai: "10000000-0000-4000-8000-000000000003",
  cityBeijing: "10000000-0000-4000-8000-000000000004",
  travelerA: "20000000-0000-4000-8000-000000000001",
  travelerB: "20000000-0000-4000-8000-000000000002",
  senderA: "20000000-0000-4000-8000-000000000003",
  senderB: "20000000-0000-4000-8000-000000000004",
  senderC: "20000000-0000-4000-8000-000000000005",
  tripShanghaiBerlin: "30000000-0000-4000-8000-000000000001",
  tripBerlinShanghai: "30000000-0000-4000-8000-000000000002",
  tripBeijingHamburg: "30000000-0000-4000-8000-000000000003",
  capacityShanghaiBerlin: "40000000-0000-4000-8000-000000000001",
  capacityBerlinShanghai: "40000000-0000-4000-8000-000000000002",
  capacityBeijingHamburg: "40000000-0000-4000-8000-000000000003",
  requestExistingOrder: "50000000-0000-4000-8000-000000000001",
  requestCompleted: "50000000-0000-4000-8000-000000000002",
  requestDisputed: "50000000-0000-4000-8000-000000000003",
  requestNoMatch: "50000000-0000-4000-8000-000000000004",
  requestCapacityProof: "50000000-0000-4000-8000-000000000005",
  requestCapacityReject: "50000000-0000-4000-8000-000000000006",
  matchExistingOrder: "60000000-0000-4000-8000-000000000001",
  matchCompleted: "60000000-0000-4000-8000-000000000002",
  matchDisputed: "60000000-0000-4000-8000-000000000003",
  matchCapacityProof: "60000000-0000-4000-8000-000000000004",
  matchCapacityReject: "60000000-0000-4000-8000-000000000005",
  orderExisting: "70000000-0000-4000-8000-000000000001",
  orderCompleted: "70000000-0000-4000-8000-000000000002",
  orderDisputed: "70000000-0000-4000-8000-000000000003",
} as const;

const timestamp = (value: string) => new Date(value);

async function main() {
  await database.$transaction(async (transaction) => {
    // This database is exclusively disposable fictional fixtures. Replace the
    // complete graph atomically; never combine retained holds with reset counters.
    await transaction.listingDraft.deleteMany();
    await transaction.auditLog.deleteMany();
    await transaction.outboxJob.deleteMany();
    await transaction.orderEvent.deleteMany();
    await transaction.sandboxPayment.deleteMany();
    await transaction.reservation.deleteMany();
    await transaction.order.deleteMany();
    await transaction.match.deleteMany();
    await transaction.request.deleteMany();
    await transaction.capacity.deleteMany();
    await transaction.flight.deleteMany();
    await transaction.trip.deleteMany();
    await transaction.identityVerification.deleteMany();
    await transaction.senderCapability.deleteMany();
    await transaction.travelerProfile.deleteMany();
    await transaction.profile.deleteMany();
    await transaction.user.deleteMany();
    await transaction.city.deleteMany();

    const cities = [
      [ids.cityBerlin, "DE-BERLIN", "DE", "Berlin", "Europe/Berlin"],
      [ids.cityHamburg, "DE-HAMBURG", "DE", "Hamburg", "Europe/Berlin"],
      [ids.cityShanghai, "CN-SHANGHAI", "CN", "Shanghai", "Asia/Shanghai"],
      [ids.cityBeijing, "CN-BEIJING", "CN", "Beijing", "Asia/Shanghai"],
    ] as const;
    for (const [id, code, countryCode, name, timeZone] of cities) {
      await transaction.city.upsert({
        where: { id },
        update: { code, countryCode, name, timeZone },
        create: { id, code, countryCode, name, timeZone },
      });
    }

    const users = [
      [ids.travelerA, "traveler-a", "Demo Traveler Alpha"],
      [ids.travelerB, "traveler-b", "Demo Traveler Beta"],
      [ids.senderA, "sender-a", "Demo Sender Alpha"],
      [ids.senderB, "sender-b", "Demo Sender Beta"],
      [ids.senderC, "sender-c", "Demo Sender Gamma"],
    ] as const;
    for (const [userId, authSubject, displayName] of users) {
      await transaction.user.upsert({
        where: { id: userId },
        update: { authIssuer: "seed.local", authSubject, status: "ACTIVE", locale: "en" },
        create: { id: userId, authIssuer: "seed.local", authSubject, status: "ACTIVE", locale: "en" },
      });
      await transaction.profile.upsert({
        where: { userId },
        update: { displayName },
        create: { id: userId.replace(/^2/, "8"), userId, displayName },
      });
    }

    for (const userId of [ids.travelerA, ids.travelerB]) {
      await transaction.travelerProfile.upsert({
        where: { userId },
        update: { status: "ELIGIBLE", publicBio: "Fictional local-development traveler." },
        create: {
          id: userId.replace(/^2/, "9"), userId, status: "ELIGIBLE",
          publicBio: "Fictional local-development traveler.",
        },
      });
    }
    for (const userId of [ids.senderA, ids.senderB, ids.senderC]) {
      await transaction.senderCapability.upsert({
        where: { userId },
        update: { status: "ACTIVE", contactPreference: null },
        create: { id: userId.replace(/^2/, "a"), userId, status: "ACTIVE" },
      });
    }

    const trips = [
      {
        id: ids.tripShanghaiBerlin, travelerId: ids.travelerA,
        originCityId: ids.cityShanghai, destinationCityId: ids.cityBerlin,
        departureAt: timestamp("2030-04-10T02:00:00.000Z"), arrivalAt: timestamp("2030-04-10T14:00:00.000Z"),
        originTimeZone: "Asia/Shanghai", destinationTimeZone: "Europe/Berlin",
      },
      {
        id: ids.tripBerlinShanghai, travelerId: ids.travelerB,
        originCityId: ids.cityBerlin, destinationCityId: ids.cityShanghai,
        departureAt: timestamp("2030-04-15T09:00:00.000Z"), arrivalAt: timestamp("2030-04-16T01:00:00.000Z"),
        originTimeZone: "Europe/Berlin", destinationTimeZone: "Asia/Shanghai",
      },
      {
        id: ids.tripBeijingHamburg, travelerId: ids.travelerA,
        originCityId: ids.cityBeijing, destinationCityId: ids.cityHamburg,
        departureAt: timestamp("2030-05-01T01:00:00.000Z"), arrivalAt: timestamp("2030-05-01T15:00:00.000Z"),
        originTimeZone: "Asia/Shanghai", destinationTimeZone: "Europe/Berlin",
      },
    ];
    for (const trip of trips) {
      await transaction.trip.upsert({
        where: { id: trip.id },
        update: { ...trip, status: "PUBLISHED", termsVersion: 1, version: 1 },
        create: { ...trip, status: "PUBLISHED", termsVersion: 1, version: 1 },
      });
    }

    const flights = [
      ["31000000-0000-4000-8000-000000000001", ids.tripShanghaiBerlin, "PVG", "BER", "2030-04-10T02:00:00.000Z", "2030-04-10T14:00:00.000Z"],
      ["31000000-0000-4000-8000-000000000002", ids.tripBerlinShanghai, "BER", "PVG", "2030-04-15T09:00:00.000Z", "2030-04-16T01:00:00.000Z"],
      ["31000000-0000-4000-8000-000000000003", ids.tripBeijingHamburg, "PEK", "HAM", "2030-05-01T01:00:00.000Z", "2030-05-01T15:00:00.000Z"],
    ] as const;
    for (const [id, tripId, departureAirport, arrivalAirport, departure, arrival] of flights) {
      await transaction.flight.upsert({
        where: { id },
        update: { tripId, sequence: 1, departureAirport, arrivalAirport, scheduledDeparture: timestamp(departure), scheduledArrival: timestamp(arrival), status: "PLANNED" },
        create: { id, tripId, sequence: 1, departureAirport, arrivalAirport, scheduledDeparture: timestamp(departure), scheduledArrival: timestamp(arrival), status: "PLANNED" },
      });
    }

    const capacities = [
      [ids.capacityShanghaiBerlin, ids.tripShanghaiBerlin, 8_000, 60_000, 3_000, 20_000],
      [ids.capacityBerlinShanghai, ids.tripBerlinShanghai, 1_200, 10_000, 0, 0],
      [ids.capacityBeijingHamburg, ids.tripBeijingHamburg, 2_000, 15_000, 0, 0],
    ] as const;
    for (const [id, tripId, totalWeightGrams, totalVolumeCm3, reservedWeightGrams, reservedVolumeCm3] of capacities) {
      await transaction.capacity.upsert({
        where: { id },
        update: { tripId, totalWeightGrams, totalVolumeCm3, reservedWeightGrams, reservedVolumeCm3, closed: false, version: 1 },
        create: { id, tripId, totalWeightGrams, totalVolumeCm3, reservedWeightGrams, reservedVolumeCm3, closed: false, version: 1 },
      });
    }

    const requests = [
      [ids.requestExistingOrder, ids.senderA, ids.cityShanghai, ids.cityBerlin, "2030-04-01T00:00:00.000Z", "2030-04-12T00:00:00.000Z", "Fictional books", 1_000, 7_000, "COMMITTED"],
      [ids.requestCompleted, ids.senderB, ids.cityShanghai, ids.cityBerlin, "2030-04-01T00:00:00.000Z", "2030-04-12T00:00:00.000Z", "Fictional clothing", 1_500, 10_000, "FULFILLED"],
      [ids.requestDisputed, ids.senderC, ids.cityShanghai, ids.cityBerlin, "2030-04-01T00:00:00.000Z", "2030-04-12T00:00:00.000Z", "Fictional accessory", 500, 3_000, "COMMITTED"],
      [ids.requestNoMatch, ids.senderA, ids.cityBerlin, ids.cityHamburg, "2030-04-01T00:00:00.000Z", "2030-04-05T00:00:00.000Z", "Fictional no-match parcel", 700, 4_000, "OPEN"],
      [ids.requestCapacityProof, ids.senderB, ids.cityBerlin, ids.cityShanghai, "2030-04-01T00:00:00.000Z", "2030-04-18T00:00:00.000Z", "Fictional capacity proof parcel", 1_000, 8_000, "COMMITTED"],
      [ids.requestCapacityReject, ids.senderC, ids.cityBerlin, ids.cityShanghai, "2030-04-01T00:00:00.000Z", "2030-04-18T00:00:00.000Z", "Fictional over-capacity parcel", 500, 3_000, "COMMITTED"],
    ] as const;
    for (const [id, senderId, originCityId, destinationCityId, readyAt, deadlineAt, itemDescription, weightGrams, volumeCm3, status] of requests) {
      await transaction.request.upsert({
        where: { id },
        update: { senderId, originCityId, destinationCityId, readyAt: timestamp(readyAt), deadlineAt: timestamp(deadlineAt), itemDescription, weightGrams, volumeCm3, status, version: 1 },
        create: { id, senderId, originCityId, destinationCityId, readyAt: timestamp(readyAt), deadlineAt: timestamp(deadlineAt), itemDescription, weightGrams, volumeCm3, status, version: 1 },
      });
    }

    const matches = [
      [ids.matchExistingOrder, ids.requestExistingOrder, ids.tripShanghaiBerlin, ids.senderA, "ACCEPTED"],
      [ids.matchCompleted, ids.requestCompleted, ids.tripShanghaiBerlin, ids.senderB, "ACCEPTED"],
      [ids.matchDisputed, ids.requestDisputed, ids.tripShanghaiBerlin, ids.senderC, "ACCEPTED"],
      [ids.matchCapacityProof, ids.requestCapacityProof, ids.tripBerlinShanghai, ids.senderB, "ACCEPTED"],
      [ids.matchCapacityReject, ids.requestCapacityReject, ids.tripBerlinShanghai, ids.senderC, "ACCEPTED"],
    ] as const;
    for (const [id, requestId, tripId, proposerId, status] of matches) {
      await transaction.match.upsert({
        where: { id },
        update: { requestId, tripId, proposerId, requestVersion: 1, tripVersion: 1, rankingVersion: "seed-v1", status, reasonSnapshot: { kind: "fictional-seed", routeExact: true } },
        create: { id, requestId, tripId, proposerId, requestVersion: 1, tripVersion: 1, rankingVersion: "seed-v1", status, reasonSnapshot: { kind: "fictional-seed", routeExact: true } },
      });
    }

    const orders = [
      [ids.orderExisting, ids.requestExistingOrder, ids.matchExistingOrder, ids.senderA, "MATCHED", "NONE"],
      [ids.orderCompleted, ids.requestCompleted, ids.matchCompleted, ids.senderB, "COMPLETED", "NONE"],
      [ids.orderDisputed, ids.requestDisputed, ids.matchDisputed, ids.senderC, "IN_TRANSIT", "DISPUTED"],
    ] as const;
    for (const [id, requestId, matchId, senderId, physicalStatus, caseStatus] of orders) {
      const agreementSnapshot = { kind: "fictional-seed", pricing: "not-quoted", route: "CN-SHANGHAI_DE-BERLIN" };
      await transaction.order.upsert({
        where: { id },
        update: { requestId, matchId, tripId: ids.tripShanghaiBerlin, senderId, travelerId: ids.travelerA, physicalStatus, financialStatus: "NOT_QUOTED", caseStatus, agreementSnapshot },
        create: { id, requestId, matchId, tripId: ids.tripShanghaiBerlin, senderId, travelerId: ids.travelerA, physicalStatus, financialStatus: "NOT_QUOTED", caseStatus, agreementSnapshot },
      });
    }

    const reservations = [
      ["71000000-0000-4000-8000-000000000001", ids.requestExistingOrder, ids.matchExistingOrder, ids.orderExisting, 1_000, 7_000],
      ["71000000-0000-4000-8000-000000000002", ids.requestCompleted, ids.matchCompleted, ids.orderCompleted, 1_500, 10_000],
      ["71000000-0000-4000-8000-000000000003", ids.requestDisputed, ids.matchDisputed, ids.orderDisputed, 500, 3_000],
    ] as const;
    for (const [id, requestId, matchId, orderId, weightGrams, volumeCm3] of reservations) {
      await transaction.reservation.upsert({
        where: { id },
        update: { capacityId: ids.capacityShanghaiBerlin, tripId: ids.tripShanghaiBerlin, requestId, matchId, orderId, weightGrams, volumeCm3, status: "COMMITTED", expiresAt: null },
        create: { id, capacityId: ids.capacityShanghaiBerlin, tripId: ids.tripShanghaiBerlin, requestId, matchId, orderId, weightGrams, volumeCm3, status: "COMMITTED" },
      });
    }

    await transaction.identityVerification.upsert({
      where: { id: "72000000-0000-4000-8000-000000000001" },
      update: { userId: ids.travelerA, provider: "demo-only", purpose: "seed-example", status: "PENDING", providerReference: null, verifiedAt: null },
      create: { id: "72000000-0000-4000-8000-000000000001", userId: ids.travelerA, provider: "demo-only", purpose: "seed-example", status: "PENDING" },
    });
    await transaction.orderEvent.upsert({
      where: { id: "73000000-0000-4000-8000-000000000001" },
      update: { orderId: ids.orderCompleted, eventType: "seed.order.completed", actorType: "system", payload: { fictional: true } },
      create: { id: "73000000-0000-4000-8000-000000000001", orderId: ids.orderCompleted, eventType: "seed.order.completed", actorType: "system", payload: { fictional: true } },
    });
    await transaction.outboxJob.upsert({
      where: { effectKey: "seed:order-completed:notification" },
      update: { aggregateType: "order", aggregateId: ids.orderCompleted, topic: "order.completed", payload: { fictional: true }, status: "SUCCEEDED", attempts: 1 },
      create: { id: "74000000-0000-4000-8000-000000000001", aggregateType: "order", aggregateId: ids.orderCompleted, topic: "order.completed", effectKey: "seed:order-completed:notification", payload: { fictional: true }, status: "SUCCEEDED", attempts: 1 },
    });
    await transaction.auditLog.upsert({
      where: { id: "75000000-0000-4000-8000-000000000001" },
      update: { actorType: "system", action: "seed.created", targetType: "order", targetId: ids.orderCompleted, metadata: { fictional: true } },
      create: { id: "75000000-0000-4000-8000-000000000001", actorType: "system", action: "seed.created", targetType: "order", targetId: ids.orderCompleted, metadata: { fictional: true } },
    });
  });
}

main()
  .then(() => console.log("Seeded deterministic fictional CarryLink development data."))
  .finally(async () => database.$disconnect());
