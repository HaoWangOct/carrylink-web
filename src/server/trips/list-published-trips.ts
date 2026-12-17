import "server-only";

import { getDatabase } from "@/server/db/client";

import {
  PrismaTripRepository,
  type PublishedTripRecord,
  type TripRepository,
} from "./trip-repository";

export interface PublishedTripQueryInput {
  origin?: string;
  destination?: string;
  departingOnOrAfter?: string;
}

const cityCodePattern = /^[A-Z0-9_-]{2,32}$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export class InvalidTripQueryError extends Error {}

function parseQuery(input: PublishedTripQueryInput) {
  const originCode = input.origin?.trim().toUpperCase() || undefined;
  const destinationCode = input.destination?.trim().toUpperCase() || undefined;

  if (originCode && !cityCodePattern.test(originCode)) {
    throw new InvalidTripQueryError("Invalid origin city code.");
  }
  if (destinationCode && !cityCodePattern.test(destinationCode)) {
    throw new InvalidTripQueryError("Invalid destination city code.");
  }
  if (originCode && destinationCode && originCode === destinationCode) {
    throw new InvalidTripQueryError("Origin and destination must differ.");
  }

  let departingOnOrAfter: Date | undefined;
  if (input.departingOnOrAfter) {
    if (!datePattern.test(input.departingOnOrAfter)) {
      throw new InvalidTripQueryError("Departure date must use YYYY-MM-DD.");
    }
    departingOnOrAfter = new Date(`${input.departingOnOrAfter}T00:00:00.000Z`);
    if (Number.isNaN(departingOnOrAfter.getTime()) || departingOnOrAfter.toISOString().slice(0, 10) !== input.departingOnOrAfter) {
      throw new InvalidTripQueryError("Departure date is invalid.");
    }
  }

  return { originCode, destinationCode, departingOnOrAfter };
}

export async function listPublishedTrips(
  input: PublishedTripQueryInput = {},
  repository: TripRepository = new PrismaTripRepository(getDatabase()),
): Promise<PublishedTripRecord[]> {
  return repository.listPublished(parseQuery(input));
}
