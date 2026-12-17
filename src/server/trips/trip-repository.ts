import "server-only";

import type { PrismaClient } from "@/generated/prisma/client";

export interface PublishedTripFilter {
  originCode?: string;
  destinationCode?: string;
  departingOnOrAfter?: Date;
}

export interface PublishedTripRecord {
  id: string;
  travelerDisplayName: string;
  origin: { code: string; name: string; timeZone: string };
  destination: { code: string; name: string; timeZone: string };
  departureAt: Date;
  arrivalAt: Date;
  availableWeightGrams: number;
  availableVolumeCm3: number;
}

export interface TripRepository {
  listPublished(filter: PublishedTripFilter): Promise<PublishedTripRecord[]>;
}

export class PrismaTripRepository implements TripRepository {
  constructor(private readonly database: PrismaClient) {}

  async listPublished(filter: PublishedTripFilter): Promise<PublishedTripRecord[]> {
    const trips = await this.database.trip.findMany({
      where: {
        status: "PUBLISHED",
        departureAt: filter.departingOnOrAfter
          ? { gte: filter.departingOnOrAfter }
          : { not: null },
        originCity: filter.originCode ? { code: filter.originCode } : undefined,
        destinationCity: filter.destinationCode
          ? { code: filter.destinationCode }
          : undefined,
        capacity: { is: { closed: false } },
      },
      select: {
        id: true,
        departureAt: true,
        arrivalAt: true,
        traveler: { select: { profile: { select: { displayName: true } } } },
        originCity: { select: { code: true, name: true, timeZone: true } },
        destinationCity: { select: { code: true, name: true, timeZone: true } },
        capacity: {
          select: {
            totalWeightGrams: true,
            reservedWeightGrams: true,
            totalVolumeCm3: true,
            reservedVolumeCm3: true,
          },
        },
      },
      orderBy: [{ departureAt: "asc" }, { id: "asc" }],
      take: 50,
    });

    return trips.flatMap((trip) => {
      if (!trip.departureAt || !trip.arrivalAt || !trip.capacity) return [];

      return [{
        id: trip.id,
        travelerDisplayName: trip.traveler.profile?.displayName ?? "Demo traveler",
        origin: trip.originCity,
        destination: trip.destinationCity,
        departureAt: trip.departureAt,
        arrivalAt: trip.arrivalAt,
        availableWeightGrams:
          trip.capacity.totalWeightGrams - trip.capacity.reservedWeightGrams,
        availableVolumeCm3:
          trip.capacity.totalVolumeCm3 - trip.capacity.reservedVolumeCm3,
      }];
    });
  }
}
