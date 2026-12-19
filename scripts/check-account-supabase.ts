// End-to-end development verification against an actual Supabase Auth executable.
// No managed API, organization, existing database or external mail delivery is used.
import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { accessSync, constants, existsSync } from "node:fs";
import { isAbsolute } from "node:path";
import { chromium, type APIRequestContext, type Browser } from "playwright-core";
import type { Workspace } from "../src/auth/drafts";
import { freePort, host, localEnv, ready, secret, stop, withLocalDatabases } from "./supabase-test/local";
import { withAuth } from "./supabase-test/provider";
import { checkOrders } from "./supabase-test/orders";

const binary = process.env.CARRYLINK_AUTH_BIN;
const linkMode = process.argv.includes("--link-only");
const orderMode = process.argv.includes("--orders-only");
if (!binary || !isAbsolute(binary)) throw new Error("Provide the absolute path to the official Supabase Auth executable in CARRYLINK_AUTH_BIN.");
accessSync(binary, constants.X_OK);
const executablePath = process.env.CHROME_PATH || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
if (!executablePath) throw new Error("Set CHROME_PATH to an installed browser.");

const version = execFileSync(binary, ["version"], { env: localEnv, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
if (!/^v?2\.\d+\.\d+$/.test(version)) throw new Error("Expected a stable Supabase Auth v2 release");
console.log("Testing standalone Supabase Auth", version);

// Let cleanup finish on interruption instead of exiting inside Playwright.
const interruption = new AbortController();
function cancel() {
  process.exitCode = 130;
  interruption.abort(new Error("Local Auth test interrupted"));
}
process.once("SIGINT", cancel);
process.once("SIGTERM", cancel);

const identity = () => ({ email: randomUUID() + "@example.test", password: secret() });
const alice = identity(), bob = identity(), third = identity();
const port = await freePort();
const site = "http://" + host + ":" + port;
const endpoint = site + "/api/account";

async function post(context: APIRequestContext, action: string, values: object = {}, expected = 200) {
  const response = await context.post(endpoint, { data: { action, ...values }, headers: { origin: site } });
  assert.equal(response.status(), expected, "Unexpected response to " + action);
  const json = await response.text();
  assert.ok(!/access_token|refresh_token|@example\.test/.test(json), "Private provider data in response");
  return JSON.parse(json) as Workspace;
}

await withLocalDatabases(async ({ cwd, authUrl, draftsUrl, authDb }) => {
  interruption.signal.throwIfAborted();
  await withAuth({ binary, cwd, database: authUrl, site, linkMode,
    addresses: [alice.email, bob.email, ...(orderMode ? [third.email] : [])] }, async provider => {
    let next: ChildProcess | undefined;
    let browser: Browser | undefined;
    const start = async () => {
      interruption.signal.throwIfAborted();
      next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", host, "--port", String(port)], {
        stdio: "ignore",
        env: { ...localEnv, NEXT_TRACE_SPAN_THRESHOLD_MS: "2147483647",
          CARRYLINK_ORDER_SANDBOX: orderMode ? "enabled" : "disabled", CARRYLINK_SANDBOX_PAYMENTS: "local",
          CARRYLINK_AUTH_MODE: "supabase", SUPABASE_URL: provider.origin,
          SUPABASE_PUBLISHABLE_KEY: provider.key, CARRYLINK_DRAFT_DATABASE_URL: draftsUrl },
      });
      await ready(next, endpoint, 401, "Next dev");
    };
    const stopBrowser = () => { void browser?.close().catch(() => undefined); };
    interruption.signal.addEventListener("abort", stopBrowser, { once: true });
    try {
      await start();
      interruption.signal.throwIfAborted();
      browser = await chromium.launch({
        executablePath, headless: true, handleSIGINT: false, handleSIGTERM: false,
        env: { ...localEnv, HOME: cwd, TMPDIR: cwd },
      });
      interruption.signal.throwIfAborted();
      const a = await browser.newContext(), b = await browser.newContext();
      if (orderMode) {
        const users = [];
        for (const [context, person] of [[a, alice], [b, bob], [await browser.newContext(), third]] as const) {
          await post(context.request, "signup", person, 202);
          const { account } = await post(context.request, "confirm",
            { email: person.email, code: await provider.code(person.email) });
          users.push({ context, account });
        }
        await checkOrders(site, draftsUrl, users, post);
        return;
      }
      const page = await a.newPage();
      page.setDefaultTimeout(15000);
      if (linkMode) {
        const invalid = page.waitForResponse(r => r.url() === endpoint && r.request().method() === "POST");
        await page.goto(site + "/account/confirm?code=short");
        assert.equal((await invalid).status(), 422, "Callback failed the same-origin check");
        await page.locator("main").getByRole("alert").waitFor();
        assert.ok(page.url() === site + "/account/confirm", "Callback query remained in history");
        console.log("PASS invalid callback rejected with query cleared.");
      }
      await page.goto(site + "/signup");
      // Playwright's default failure text echoes the supplied input.
      const fill = async (field: "email" | "password" | "code", value: string) => {
        try { await page.locator("input[name=" + field + "]").fill(value); }
        catch { throw new Error("Could not fill " + field + " in the signup form"); }
      };
      await fill("email", alice.email);
      if (linkMode) {
        const unknown = await b.request.post(endpoint, {
          data: { action: "loginLink", email: bob.email }, headers: { origin: site },
        });
        assert.ok([401, 202].includes(unknown.status()), "Unexpected login link response");
        assert.equal((await authDb.query("SELECT count(*)::int AS n FROM auth.users")).rows[0].n, 0,
          "Requesting a login link created an account");
        await page.getByRole("button", { name: "Use an email link" }).click();
        const signup = page.waitForResponse(r => r.url() === endpoint && r.request().method() === "POST");
        await page.getByRole("button", { name: "Send email link" }).click();
        assert.equal((await signup).status(), 202, "Expected email link");
        const openLink = async (email: string, replay = false) => {
          const link = await provider.code(email);
          assert.ok(URL.canParse(link), "Expected a local confirmation link");
          const url = new URL(link);
          assert.ok(url.origin === provider.origin && url.pathname === "/auth/v1/verify",
            "Unexpected local verification endpoint");
          // Use a new tab in the same profile, as when following a webmail link.
          const tab = await a.newPage();
          try {
            const exchange = tab.waitForResponse(r => r.url() === endpoint && r.request().method() === "POST",
              { timeout: 15000 });
            const [, result] = await Promise.all([tab.goto(link), exchange]);
            assert.equal(result.status(), 200);
            await tab.waitForURL(site + "/account", { timeout: 15000 });
            await tab.getByRole("heading", { name: "My drafts", exact: true }).waitFor({ timeout: 15000 });
          } catch { throw new Error("Local email link did not open an authenticated workspace"); }
          finally { await tab.close(); }
          const account = (await post(a.request, "list")).account;
          await post(a.request, "logout");
          if (replay) {
            const retry = await a.newPage();
            try {
              await retry.goto(link);
              await retry.locator("main").getByRole("alert").waitFor({ timeout: 10000 });
              assert.ok(retry.url() === site + "/account/confirm");
            } catch { throw new Error("Reused link did not show a clean error page"); }
            finally { await retry.close(); }
            assert.equal((await a.request.get(endpoint)).status(), 401);
          }
          return account;
        };
        const owner = await openLink(alice.email, true);
        console.log("PASS login-only does not register, passwordless signup and PKCE callback, replay rejected.");
        await post(a.request, "signup", bob, 202);
        assert.notEqual(await openLink(bob.email), owner);
        await post(a.request, "loginLink", { email: alice.email }, 202);
        assert.equal(await openLink(alice.email), owner);
        const verified = await authDb.query("SELECT count(*)::int AS n FROM auth.users WHERE email_confirmed_at IS NOT NULL");
        assert.equal(verified.rows[0].n, 2);
        console.log("PASS password signup for a separate account and passwordless return to the original account.");
        return;
      }
      await fill("password", alice.password);
      const signup = page.waitForResponse(r => r.url() === endpoint && r.request().method() === "POST");
      await page.getByRole("button", { name: "Create an account" }).click();
      assert.equal((await signup).status(), 202, "Expected email verification");
      const code = await provider.code(alice.email);
      await fill("code", code);
      await page.getByRole("button", { name: "Continue" }).click();
      await page.getByRole("heading", { name: "My drafts", exact: true }).waitFor();
      const owner = await post(a.request, "list");
      await post(b.request, "confirm", { email: alice.email, code }, 401);
      await post(b.request, "signup", bob, 202);
      const other = await post(b.request, "confirm", { email: bob.email, code: await provider.code(bob.email) });
      assert.notEqual(owner.account, other.account);
      const verified = await authDb.query("SELECT count(*)::int AS n FROM auth.users WHERE email_confirmed_at IS NOT NULL");
      assert.equal(verified.rows[0].n, 2);
      console.log("PASS Supabase Auth verified two local email codes and rejected a replay.");

      const shared = { origin: "munich", destination: "shanghai", arrival: "2031-02-02", weight: "2.375", volume: "10.5" };
      const trip = { ...shared, createId: randomUUID(), kind: "trip", departure: "2031-02-01" };
      const request = { ...shared, createId: randomUUID(), kind: "request", item: "Sample", area: "Test",
        length: "20", width: "10", height: "10" };
      await post(a.request, "save", { account: owner.account, draft: trip });
      const saved = await post(a.request, "save", { account: owner.account, draft: request });
      assert.equal(saved.drafts.length, 2);
      await post(b.request, "save", { account: other.account, draft: saved.drafts[0] }, 409);
      assert.equal((await post(b.request, "list")).drafts.length, 0);
      assert.ok(provider.rotations() > 0, "No successful token renewal from Auth");
      await post(a.request, "logout");
      assert.equal((await a.request.get(endpoint)).status(), 401);
      assert.equal((await post(b.request, "list")).account, other.account);
      await post(b.request, "logout");
      const sessions = async () => (await authDb.query("SELECT count(*)::int AS n FROM auth.sessions")).rows[0].n;
      assert.equal(await sessions(), 0, "Auth retained a signed-out session");
      console.log("PASS real token renewal, owner-only access, independent logout and server-side session removal.");

      await stop(next);
      await start();
      const again = await browser.newContext();
      const restored = await post(again.request, "login", alice);
      assert.equal(restored.account, owner.account);
      assert.deepEqual(restored.drafts, saved.drafts);
      await post(again.request, "logout");
      assert.equal(await sessions(), 0);
      console.log("PASS both draft types restored after a Next server restart and new browser login.");
    } finally {
      interruption.signal.removeEventListener("abort", stopBrowser);
      try { await browser?.close(); } finally { await stop(next); }
    }
  });
});
