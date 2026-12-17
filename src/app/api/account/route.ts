import { NextResponse } from "next/server";
import { privateAccounts } from "@/server/auth/mode";
import { accountClient } from "@/server/auth/supabase";
import { AccountError, workspace } from "@/server/drafts/repository";

export const runtime = "nodejs";

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: {
    "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie", "X-Content-Type-Options": "nosniff",
  } });
}

async function command(request: Request): Promise<Record<string, unknown>> {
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

function checkProvider(error: { status?: number } | null) {
  if (error) throw new AccountError(error.status === 429 ? 429 : !error.status || error.status >= 500 ? 503 : 401);
}

async function handle(request: Request) {
  const host = request.headers.get("host") ?? "";
  const url = new URL(request.url);
  if (!privateAccounts(host) || !privateAccounts(url.hostname)) return reply({}, 404);
  const write = request.method === "POST";
  if (write && (request.headers.get("origin") !== url.protocol + "//" + host ||
      request.headers.get("content-type")?.split(";")[0].trim() !== "application/json")) return reply({}, 403);

  try {
    const body = write ? await command(request) : { action: "list" };
    const { action, email, password, code } = body;
    const { auth, issuer } = await accountClient(url.protocol === "https:");
    if (action === "logout") {
      checkProvider((await auth.signOut({ scope: "local" })).error);
      return reply({ signedOut: true });
    }
    // The loopback origin was checked above. Never accept a redirect from the body.
    const emailRedirectTo = url.protocol + "//" + host + "/account/confirm";
    if (action === "signupLink" || action === "loginLink") {
      if (typeof email !== "string" || !email.trim() || email.length > 320) throw new AccountError(422);
      const result = await auth.signInWithOtp({
        email: email.trim(), options: { emailRedirectTo, shouldCreateUser: action === "signupLink" },
      });
      checkProvider(result.error);
      return reply({ confirmation: true, method: "link" }, 202);
    }
    if (action === "exchange") {
      if (typeof code !== "string" || !/^[a-zA-Z0-9_-]{20,128}$/.test(code)) throw new AccountError(422);
      const flowId = body.flowId;
      if (flowId !== undefined && (typeof flowId !== "string" || !/^[a-zA-Z0-9_-]{8,64}$/.test(flowId))) {
        throw new AccountError(422);
      }
      const result = await auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
      if (result.error || !result.data.session) throw new AccountError(401);
    } else if (action === "login" || action === "signup" || action === "confirm") {
      if (typeof email !== "string" || !email.trim() || email.length > 320) throw new AccountError(422);
      if (action === "confirm") {
        if (typeof code !== "string" || !/^\d{4,12}$/.test(code)) throw new AccountError(422);
        checkProvider((await auth.verifyOtp({ email: email.trim(), token: code, type: "email" })).error);
      } else {
        if (typeof password !== "string" || !password || password.length > 1024) throw new AccountError(422);
        const credentials = { email: email.trim(), password };
        const result = action === "signup"
          ? await auth.signUp({ ...credentials, options: { emailRedirectTo } })
          : await auth.signInWithPassword(credentials);
        checkProvider(result.error);
        if (!result.data.session) return reply({
          confirmation: true, method: issuer.startsWith("https:") ? "link" : "code",
        }, 202);
      }
    } else if (action !== "save" && action !== "list") {
      throw new AccountError(400);
    }
    // Never use unverified cookie contents, a demo profile or a client-supplied owner ID.
    const { data: { user }, error } = await auth.getUser();
    if (!user) {
      if (error?.name === "AuthSessionMissingError") throw new AccountError(401);
      checkProvider(error);
      throw new AccountError(401);
    }
    if (error || user.is_anonymous) throw new AccountError(401);
    if (action === "exchange") return reply({ confirmed: true });
    const save = action === "save" ? { account: body.account, draft: body.draft } : undefined;
    return reply(await workspace(issuer, user.id, save));
  } catch (error) {
    return reply({}, error instanceof AccountError ? error.status : 503);
  }
}

export const GET = handle;
export const POST = handle;
