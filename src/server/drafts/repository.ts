import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { cities, countryCities, type City } from "@/content/geography";
import type { Draft, Workspace } from "@/auth/drafts";
import type { ListingDraft } from "@/generated/prisma/client";
import { getDraftDatabase } from "@/server/db/client";

export class AccountError extends Error {
  constructor(readonly status: number) { super("Account request rejected"); }
}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function invalid(): never { throw new AccountError(422); }

function city(value: unknown): City {
  if (typeof value !== "string" || !Object.hasOwn(cities, value)) invalid();
  return value as City;
}

function date(value: unknown) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) invalid();
  const day = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value) invalid();
  return day;
}

// Convert positive decimal strings directly to integer grams, cm³ or mm.
function units(value: unknown, digits: 1 | 3) {
  if (typeof value !== "string" || !/^\d{1,10}(\.\d{1,3})?$/.test(value)) invalid();
  const [whole, fraction = ""] = value.split(".");
  if (fraction.length > digits) invalid();
  const n = Number(whole + fraction.padEnd(digits, "0"));
  if (n < 1 || n > 2147483647) invalid();
  return n;
}

function description(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.length > 300 || value.includes("\0")) invalid();
  return value.trim();
}

function parse(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) invalid();
  const body = input as Record<string, unknown>;
  const { id, version, kind, createId } = body;
  if (kind !== "trip" && kind !== "request") invalid();
  const allowed = ["kind", "origin", "destination", "arrival", "weight", "volume", "id", "version", "createId",
    ...(kind === "trip" ? ["departure"] : ["item", "area", "length", "width", "height"])];
  if (Object.keys(body).some(k => !allowed.includes(k))) invalid();
  const origin = city(body.origin), destination = city(body.destination);
  if (countryCities.DE.includes(origin) === countryCities.DE.includes(destination)) invalid();
  const arrival = date(body.arrival);
  const departure = kind === "trip" ? date(body.departure) : null;
  if (departure && departure > arrival) invalid();
  const data = {
    origin, destination, arrival, departure,
    weightGrams: units(body.weight, 3), volumeCm3: units(body.volume, 3),
    ...(kind === "request" ? {
      item: description(body.item), area: description(body.area),
      lengthMm: units(body.length, 1), widthMm: units(body.width, 1), heightMm: units(body.height, 1),
    } : {}),
  };
  if (id === undefined && version === undefined) {
    if (typeof createId !== "string" || !uuid.test(createId)) invalid();
    return { data, kind, createId } as const;
  }
  if (createId !== undefined) invalid();
  if (typeof id !== "string" || !uuid.test(id) || typeof version !== "number" ||
      !Number.isInteger(version) || version < 1 || version >= 2147483647) invalid();
  return { data, kind, id, version } as const;
}

function serialize(row: ListingDraft): Draft {
  return {
    id: row.id, kind: row.kind, version: row.version,
    origin: city(row.origin), destination: city(row.destination),
    arrival: row.arrival.toISOString().slice(0, 10),
    weight: String(row.weightGrams / 1000), volume: String(row.volumeCm3 / 1000),
    ...(row.kind === "trip" ? { departure: row.departure!.toISOString().slice(0, 10) } : {
      item: row.item!, area: row.area!, length: String(row.lengthMm! / 10),
      width: String(row.widthMm! / 10), height: String(row.heightMm! / 10),
    }),
  };
}

// The issuer comes from server configuration and the subject from auth.getUser().
// The account tag only detects a changed browser session. It never grants access.
export function accountTag(authIssuer: string, authSubject: string) {
  return createHash("sha256").update(authIssuer + "/" + authSubject).digest("hex");
}

export async function workspace(authIssuer: string, authSubject: string,
  save?: { account: unknown; draft: unknown }): Promise<Workspace> {
  if (!uuid.test(authSubject)) throw new AccountError(401);
  const account = accountTag(authIssuer, authSubject);
  if (save && save.account !== account) throw new AccountError(403);
  const update = save && parse(save.draft);
  const db = getDraftDatabase();
  return db.$transaction(async tx => {
    const identity = { authIssuer, authSubject };
    const user = await tx.user.upsert({
      where: { authIssuer_authSubject: identity },
      create: { id: randomUUID(), ...identity }, update: { authSubject },
      select: { id: true, status: true },
    });
    if (user.status !== "ACTIVE") throw new AccountError(403);
    const ownerId = user.id;
    if (update) {
      const { id, kind, version, data } = update;
      if (id !== undefined) {
        const saved = await tx.listingDraft.updateMany({
          where: { ownerId, id, kind, version },
          data: { ...data, version: { increment: 1 } },
        });
        if (saved.count !== 1) throw new AccountError(409);
      } else {
        // Scope a stable retry key to this owner. A repeated submission cannot
        // insert a second row, overwrite the first, or reveal another owner's ID.
        const hash = createHash("sha256").update(ownerId + "/" + update.createId).digest("hex");
        const draftId = [hash.slice(0, 8), hash.slice(8, 12), "8" + hash.slice(13, 16),
          "8" + hash.slice(17, 20), hash.slice(20, 32)].join("-");
        const result = await tx.listingDraft.createMany({
          data: [{ ...data, id: draftId, kind, ownerId }], skipDuplicates: true,
        });
        if (result.count !== 1) throw new AccountError(409);
      }
    }
    const rows = await tx.listingDraft.findMany({ where: { ownerId }, orderBy: [{ updatedAt: "desc" }, { id: "desc" }] });
    return { account, drafts: rows.map(serialize) };
  });
}
