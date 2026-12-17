import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { requireDraftDatabase, requireVerificationDatabase } from "../../../scripts/database-target";

type Target = "verification" | "drafts";
type Connection = { url: string; client: PrismaClient };
const root = globalThis as typeof globalThis & { carryLinkConnections?: Partial<Record<Target, Connection>> };
const connections = root.carryLinkConnections ??= {};

function connect(target: Target, url: string): PrismaClient {
  const cached = connections[target];
  if (cached) {
    if (cached.url !== url) throw new Error("Database target changed. Restart the server.");
    return cached.client;
  }
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, options: "-c timezone=UTC" }) });
  connections[target] = { url, client };
  return client;
}

// Revalidate on every access, including hot reload and cache hits.
export function getDatabase() {
  return connect("verification", requireVerificationDatabase());
}

export function getDraftDatabase() {
  return connect("drafts", requireDraftDatabase());
}
