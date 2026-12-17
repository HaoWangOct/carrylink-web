import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requireDraftDatabase } from "../../../scripts/database-target";

export async function accountClient(secure: boolean) {
  requireDraftDatabase();
  const url = new URL(process.env.SUPABASE_URL ?? "");
  const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
  const hosted = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url.origin);
  const local = /^http:\/\/127\.0\.0\.1:\d+$/.test(url.origin);
  if (!(hosted || local) || url.username || url.password || url.href !== url.origin + "/" ||
      !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)) throw new Error("Missing development configuration");

  const jar = await cookies();
  const client = createServerClient(url.origin, key, {
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", redirect: "error" }) },
    cookieOptions: { path: "/api/account", sameSite: "strict", secure, httpOnly: true },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: entries => {
        for (const { name, value, options } of entries) jar.set(name, value, options);
      },
    },
  });
  return { auth: client.auth, issuer: url.origin + "/auth/v1" };
}
