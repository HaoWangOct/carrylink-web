import "server-only";
import { setTimeout as delay } from "node:timers/promises";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getDatabase } from "./client";

function retryable(error: unknown): boolean {
  const failure = error as { code?: string; meta?: { code?: string; driverAdapterError?: { cause?: { originalCode?: string } } } };
  const state = failure?.meta?.code ?? failure?.meta?.driverAdapterError?.cause?.originalCode ?? failure?.code;
  return failure?.code === "P2034" || state === "40001" || state === "40P01";
}

// Only use with replayable database work. Never perform external effects here.
export async function inDatabaseTransaction<T>(
  operation: (transaction: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return serializable(getDatabase(), operation);
}

export async function serializable<T>(db: PrismaClient, operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(operation, {
        isolationLevel: "Serializable", maxWait: 5_000, timeout: 10_000,
      });
    } catch (error) {
      if (attempt >= 4 || !retryable(error)) throw error;
      await delay(10 * 2 ** attempt + Math.floor(Math.random() * 10));
    }
  }
}
