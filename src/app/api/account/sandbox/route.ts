import { command, reply } from "@/server/auth/account-http";
import { privateAccounts } from "@/server/auth/mode";
import { accountClient } from "@/server/auth/supabase";
import { AccountError } from "@/server/drafts/repository";
import { sandbox } from "@/server/sandbox/service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const host = request.headers.get("host") ?? "";
  const url = new URL(request.url);
  if (!privateAccounts(host) || !privateAccounts(url.hostname) ||
      process.env.CARRYLINK_ORDER_SANDBOX !== "enabled") return reply({}, 404);
  const origin = url.protocol + "//" + host;
  if (request.headers.get("origin") !== origin ||
      request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return reply({}, 403);
  try {
    const input = await command(request);
    const { auth, issuer } = await accountClient(url.protocol === "https:");
    const { data: { user }, error } = await auth.getUser();
    if (error || !user || user.is_anonymous) return reply({}, 401);
    return reply(await sandbox(issuer, user.id, origin, input));
  } catch (error) {
    if (error instanceof AccountError) return reply({}, error.status);
    const code = (error as { code?: string })?.code;
    return reply({}, code === "P2002" || code === "P2034" ? 409 : 503);
  }
}
