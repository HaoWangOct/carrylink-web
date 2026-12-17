import "server-only";

import { randomUUID } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { inDatabaseTransaction } from "@/server/db/transaction";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class CapacityReservationError extends Error {
  constructor(
    readonly code: "INVALID_INPUT" | "MATCH_NOT_RESERVABLE" | "CAPACITY_UNAVAILABLE",
    message: string,
  ) {
    super(message);
  }
}

export interface CreateCapacityReservationInput {
  matchId: string;
  expiresAt: Date;
  reservationId?: string;
}

export async function createCapacityReservation(input: CreateCapacityReservationInput) {
  if (!uuidPattern.test(input?.matchId) || (input.reservationId !== undefined && !uuidPattern.test(input.reservationId)) ||
      !(input.expiresAt instanceof Date) || !Number.isFinite(input.expiresAt.getTime()) || input.expiresAt.getTime() <= Date.now()) {
    throw new CapacityReservationError("INVALID_INPUT", "A valid match and expiry are required.");
  }

  const id = input.reservationId ?? randomUUID();
  return inDatabaseTransaction(async (transaction) => {
    const match = await transaction.match.findUnique({
      where: { id: input.matchId },
      include: {
        request: { include: { reservations: {
          where: { status: { in: ["HELD", "COMMITTED"] } }, select: { id: true }, take: 1,
        } } },
        trip: { include: { capacity: true } },
        reservation: true,
      },
    });

    if (
      !match ||
      match.status !== "ACCEPTED" ||
      match.request.status !== "COMMITTED" ||
      match.trip.status !== "PUBLISHED" ||
      match.requestVersion !== match.request.version ||
      match.tripVersion !== match.trip.version ||
      match.request.senderId === match.trip.travelerId ||
      match.request.reservations.length > 0 ||
      (match.expiresAt && match.expiresAt.getTime() <= Date.now()) ||
      match.reservation ||
      !match.trip.capacity
    ) {
      throw new CapacityReservationError(
        "MATCH_NOT_RESERVABLE",
        "The accepted match is stale, already reserved, or otherwise ineligible.",
      );
    }

    const capacity = match.trip.capacity;
    const updated = await transaction.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      UPDATE "capacities"
      SET
        "reserved_weight_grams" = "reserved_weight_grams" + ${match.request.weightGrams},
        "reserved_volume_cm3" = "reserved_volume_cm3" + ${match.request.volumeCm3},
        "version" = "version" + 1,
        "updated_at" = CURRENT_TIMESTAMP
      WHERE "id" = ${capacity.id}::uuid
        AND "closed" = false
        AND "total_weight_grams" - "reserved_weight_grams" >= ${match.request.weightGrams}
        AND "total_volume_cm3" - "reserved_volume_cm3" >= ${match.request.volumeCm3}
      RETURNING "id"
    `);

    if (updated.length !== 1) {
      throw new CapacityReservationError(
        "CAPACITY_UNAVAILABLE",
        "Trip capacity is no longer available.",
      );
    }

    const created = await transaction.reservation.create({
      data: {
        id,
        capacityId: capacity.id,
        tripId: match.tripId,
        requestId: match.requestId,
        matchId: match.id,
        weightGrams: match.request.weightGrams,
        volumeCm3: match.request.volumeCm3,
        status: "HELD",
        expiresAt: input.expiresAt,
      },
    });

    // Check stored instants after waiting for row and unique-index locks.
    const [clock] = await transaction.$queryRaw<Array<{ valid: boolean }>>`
      SELECT clock_timestamp() < LEAST(r.expires_at, m.expires_at) AS valid
      FROM reservations r JOIN matches m ON m.id = r.match_id
      WHERE r.id = ${id}::uuid
    `;
    if (!clock?.valid) {
      throw new CapacityReservationError("MATCH_NOT_RESERVABLE", "The match or reservation has expired.");
    }
    return created;
  }).catch((error: unknown) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const cause = (error.meta?.driverAdapterError as { cause?: { constraint?: { index?: string } } })?.cause;
      const key = cause?.constraint?.index;
      if (key === "reservations_one_active_per_request_idx" || key === "reservations_match_id_key" ||
          key === "reservations_match_id_trip_id_request_id_key") {
        throw new CapacityReservationError("MATCH_NOT_RESERVABLE", "Capacity already reserved.");
      }
    }
    throw error;
  });
}
