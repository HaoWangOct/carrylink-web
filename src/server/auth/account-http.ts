import "server-only";
import { NextResponse } from "next/server";
import { AccountError } from "@/server/drafts/repository";

export function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: {
    "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie", "X-Content-Type-Options": "nosniff",
  } });
}

export async function command(request: Request): Promise<Record<string, unknown>> {
  const stream = request.body?.getReader();
  if (!stream) throw new AccountError(400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await stream.read();
    if (done) break;
    size += value.byteLength;
    if (size > 8192) {
      await stream.cancel();
      throw new AccountError(413);
    }
    chunks.push(value);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch { /* Do not echo request data. */ }
  throw new AccountError(400);
}
