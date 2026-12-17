import { headers } from "next/headers";
import { isLocalHost } from "@/server/auth/mode";
import { requireVerificationDatabase } from "../../../scripts/database-target";
import { notFound } from "next/navigation";

import { InvalidTripQueryError, listPublishedTrips } from "@/server/trips/list-published-trips";

export const dynamic = "force-dynamic";

interface DatabaseTripsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function one(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export default async function DatabaseTripsPage({ searchParams }: DatabaseTripsPageProps) {
  if (process.env.CARRYLINK_DATABASE_DEMO !== "enabled" || !isLocalHost((await headers()).get("host") ?? "")) notFound();
  try { requireVerificationDatabase(); } catch { notFound(); }

  const query = await searchParams;
  let trips;
  try {
    trips = await listPublishedTrips({
      origin: one(query.origin),
      destination: one(query.destination),
      departingOnOrAfter: one(query.departingOnOrAfter),
    });
  } catch (error) {
    if (error instanceof InvalidTripQueryError) {
      return <main className="mx-auto max-w-3xl p-8"><h1 className="text-2xl font-bold">Local database trips</h1><p className="mt-4">{error.message}</p></main>;
    }
    throw error;
  }

  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-bold">Local database trips</h1>
      <p className="mt-2 text-sm text-slate-600">Development-only server-rendered proof. No browser database client is used.</p>
      <ul className="mt-6 space-y-4">
        {trips.map((trip) => (
          <li className="rounded-xl border border-slate-200 p-4" key={trip.id}>
            <h2 className="font-semibold">{trip.origin.name} → {trip.destination.name}</h2>
            <p>{trip.travelerDisplayName}</p>
            <p>{trip.departureAt.toISOString()} · {(trip.availableWeightGrams / 1000).toFixed(1)} kg available</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
