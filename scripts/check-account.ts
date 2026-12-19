// Local contract test. The browser talks to a real Next dev server using the
// official Supabase SDK. Only this process simulates the upstream Auth HTTP API.
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { chromium, type Browser, type APIRequestContext } from "playwright-core";
import { Pool } from "pg";
import { requireDraftDatabase } from "./database-target";
import type { Workspace } from "../src/auth/drafts";

const connectionString = requireDraftDatabase();
assert.match(new URL(connectionString).pathname, /^\/carrylink_drafts_test_/, "Use an isolated carrylink_drafts_test_* database");
const pool = new Pool({ connectionString });
const executablePath = process.env.CHROME_PATH || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
if (!executablePath) throw new Error("Set CHROME_PATH to an installed browser.");

const credentials = () => ({ email: randomUUID() + "@example.test", password: randomUUID() });
const alice = credentials(), bob = credentials();
const code = String(randomInt(100000, 1000000));
const key = "sb_publishable_" + randomUUID();
type User = { id: string; email: string; role: string };
const users = new Map<string, User>();
const sessions = new Map<string, User>();
const refresh = new Map<string, User>();
let refreshes = 0;
const auth = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
  const url = new URL(req.url!, "http://127.0.0.1");
  const send = (payload: unknown, status = 200) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(payload));
  };
  const deny = () => send({ message: "Invalid fixture session" }, 401);
  const session = (user: User, renew = false) => {
    const access_token = randomUUID(), refresh_token = randomUUID();
    sessions.set(access_token, user);
    refresh.set(refresh_token, user);
    return send({ access_token, refresh_token, token_type: "bearer", expires_in: renew ? 5 : 3600, user });
  };
  if (req.headers.apikey !== key) return deny();
  const identity = [alice, bob].find(x => x.email === body.email && x.password === body.password);
  const token = req.headers.authorization?.slice(7) ?? "";
  const current = sessions.get(token);
  if (url.pathname === "/auth/v1/user" && current) return send(current);
  if (url.pathname === "/auth/v1/logout" && current && url.searchParams.get("scope") === "local") {
    sessions.delete(token);
    return send({});
  }
  if (url.pathname === "/auth/v1/signup" && identity) {
    const user = { id: randomUUID(), email: identity.email, role: "authenticated" };
    users.set(identity.email, user);
    return identity === bob ? session(user) : send(user);
  }
  if (url.pathname === "/auth/v1/verify" && body.type === "email" && body.token === code && body.email === alice.email) {
    return session(users.get(alice.email)!);
  }
  if (url.pathname === "/auth/v1/token") {
    const user = refresh.get(body.refresh_token);
    if (url.searchParams.get("grant_type") === "refresh_token" && user) {
      refreshes++;
      return session(user);
    }
    if (identity && users.has(identity.email)) return session(users.get(identity.email)!, true);
  }
  return deny();
});

async function listen(server: Server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected loopback port");
  return address.port;
}

const provider = "http://127.0.0.1:" + await listen(auth);
const tmp = createServer();
const port = await listen(tmp);
await new Promise<void>(resolve => tmp.close(() => resolve()));
const base = "http://127.0.0.1:" + port;
const endpoint = base + "/api/account";
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
  stdio: "ignore",
  env: { ...process.env, CARRYLINK_AUTH_MODE: "supabase", CARRYLINK_ORDER_SANDBOX: "disabled", SUPABASE_URL: provider,
    SUPABASE_PUBLISHABLE_KEY: key, NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1" },
});

async function post(context: APIRequestContext, data: object, status = 200, origin = base) {
  const response = await context.post(endpoint, { data, headers: { origin } });
  assert.equal(response.status(), status, "Unexpected account response for " + Object.keys(data).join(","));
  assert.match(response.headers()["cache-control"], /no-store/);
  const result = await response.text();
  assert.ok(!result.includes("access_token") && !result.includes("refresh_token") && !result.includes("@example.test"));
  return JSON.parse(result) as Workspace;
}

let browser: Browser | undefined;
try {
  for (let i = 0; i < 80; i++) {
    if (app.exitCode !== null) throw new Error("Next dev failed to start. Stop any other dev server.");
    const response = await fetch(endpoint).catch(() => undefined);
    if (response) { assert.equal(response.status, 401); break; }
    await delay(250);
  }
  browser = await chromium.launch({ executablePath, headless: true });
  const a = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const b = await browser.newContext();
  const page = await a.newPage();
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.name));
  page.setDefaultTimeout(10000);
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  const fill = async (data: Record<string, string>) => {
    for (const [field, value] of Object.entries(data)) await page.locator('input[name="' + field + '"]').fill(value);
  };
  const overflow = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await post(a.request, { action: "save" }, 401);
  await post(a.request, { action: "login", ...alice }, 403, "https://foreign.example");
  await post(a.request, { action: "login", ...alice, password: "x".repeat(9000) }, 413);
  assert.equal((await a.request.get(base + "/api/auth/demo")).status(), 503);
  await page.goto(base);
  await page.getByRole("link", { name: "CarryLink", exact: true }).first().waitFor();
  await click("Menu");
  await page.getByRole("link", { name: "My drafts", exact: true }).click();
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.waitForURL("**/signup");
  await fill(alice);
  assert.ok(await page.locator("form").evaluate(f => (f as HTMLFormElement).checkValidity()));
  await click("Create an account");
  await fill({ code });
  await page.locator("select").selectOption("zh");
  await click("继续");
  await page.getByRole("heading", { name: "我的草稿" }).waitFor();
  await page.locator("select").selectOption("en");
  await click("Create Trip");
  await fill({ departure: "2031-02-01", arrival: "2031-02-02", weight: "2.375", volume: "10.5" });
  await overflow();
  await click("Save draft");
  await click("Create Request");
  await fill({ arrival: "2031-02-03", item: "Fictional books", area: "Test area", weight: "1", volume: "2",
    length: "20.1", width: "10", height: "10" });
  await page.setViewportSize({ width: 320, height: 720 });
  await overflow();
  await click("Save draft");
  await page.getByText("Fictional books").waitFor();
  await page.reload();
  await page.getByText("Fictional books").waitFor();
  const cookies = await a.cookies(endpoint);
  assert.ok(cookies.some(cookie => cookie.httpOnly && cookie.sameSite === "Strict" && cookie.path === "/api/account"));
  assert.equal((await a.cookies(base)).filter(cookie => cookie.name.startsWith("sb-")).length, 0);
  for (const lang of ["zh", "de", "en"]) {
    await page.locator("select").selectOption(lang);
    await overflow();
  }
  const first = await post(a.request, { action: "list" });
  assert.equal(first.drafts.length, 2);
  const trip = first.drafts.find(d => d.kind === "trip")!;
  assert.equal(trip.weight, "2.375");
  assert.equal(trip.departure, "2031-02-01");
  assert.equal(first.drafts.find(d => d.kind === "request")?.length, "20.1");
  const save = { action: "save", account: first.account, draft: trip };
  for (const invalid of [{ ownerId: "foreign" }, { arrival: "2031-02-29" }, { weight: "2147483.648" },
    { volume: "0" }, { origin: "beijing" }, { kind: "request" }, { weight: "1.0001" }]) {
    await post(a.request, { ...save, draft: { ...trip, ...invalid } }, 422);
  }
  const second = await post(b.request, { action: "signup", ...bob });
  assert.equal(second.drafts.length, 0);
  await post(b.request, save, 403);
  await post(b.request, { ...save, account: second.account }, 409);
  assert.equal((await post(b.request, { action: "list" })).drafts.length, 0);
  console.log("PASS email confirmation, session cookies, private creation, refresh, validation and account isolation.");

  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  await fill({ weight: "3.5" });
  await click("Save draft");
  await page.getByText("3.5 kg", { exact: false }).waitFor();
  await post(a.request, save, 409);
  const sibling = await a.newPage();
  sibling.setDefaultTimeout(10000);
  await sibling.goto(base + "/account");
  await sibling.getByText("Fictional books").waitFor();
  await page.route(endpoint, route => route.abort(), { times: 1 });
  await click("Log out");
  for (const tab of [page, sibling]) {
    await tab.getByText("Drafts are hidden.", { exact: false }).waitFor();
    assert.equal(await tab.getByText("Fictional books").count(), 0);
  }
  await click("Log out");
  await sibling.locator("input[name=email]").waitFor();
  await page.locator("input[name=email]").waitFor();
  assert.equal((await a.request.get(endpoint)).status(), 401);
  const other = await browser.newContext();
  await post(other.request, { action: "login", email: alice.email, password: randomUUID() }, 401);
  const restored = await post(other.request, { action: "login", ...alice });
  assert.equal(restored.drafts.length, 2);
  const updated = restored.drafts.find(d => d.id === trip.id)!;
  assert.equal(updated.version, 2);
  assert.equal(updated.weight, "3.5");
  assert.ok(refreshes > 0);
  const concurrent = await Promise.all(["1", "2"].map(weight => other.request.post(endpoint, {
    headers: { origin: base }, data: { ...save, draft: { ...updated, weight } },
  })));
  assert.deepEqual(concurrent.map(r => r.status()).sort(), [200, 409]);
  const final = await post(other.request, { action: "list" });
  assert.equal(final.drafts.find(d => d.id === trip.id)?.version, 3);
  const creation = { action: "save", account: second.account, draft: { kind: "trip", origin: "munich",
    destination: "beijing", departure: "2032-02-29", arrival: "2032-02-29", weight: "1", volume: "5", createId: randomUUID() } };
  await post(b.request, creation);
  await post(b.request, creation, 409);
  assert.equal((await post(b.request, { action: "list" })).drafts.length, 1);
  const scope = [provider + "/auth/v1", users.get(bob.email)!.id];
  const changed = await pool.query("UPDATE users SET status='SUSPENDED' WHERE auth_issuer=$1 AND auth_subject=$2", scope);
  assert.equal(changed.rowCount, 1);
  await post(b.request, { action: "list" }, 403);
  await post(b.request, creation, 403);
  assert.deepEqual(errors, []);
  sessions.clear();
  assert.equal((await other.request.get(endpoint)).status(), 401);
  console.log("PASS edit, stale write, logout, fresh browser login, token renewal, concurrent edits, duplicate creation, multi-tab logout failure, suspension and revoked session.");
} finally {
  await browser?.close();
  app.kill("SIGTERM");
  auth.close();
  auth.closeAllConnections();
  const ids = [...users.values()].map(user => user.id);
  const args = [provider + "/auth/v1", ids];
  await pool.query("DELETE FROM listing_drafts WHERE owner_id IN (SELECT id FROM users WHERE auth_issuer=$1 AND auth_subject=ANY($2::text[]))", args);
  await pool.query("DELETE FROM users WHERE auth_issuer=$1 AND auth_subject=ANY($2::text[])", args);
  await pool.end();
}
