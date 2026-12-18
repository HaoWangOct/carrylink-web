import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import type { APIRequestContext, BrowserContext, Page } from "playwright-core";
import type { Draft, Workspace } from "../../src/auth/drafts";
import type { SandboxView } from "../../src/auth/order-sandbox";

type User = { context: BrowserContext; account: string };
type Account = (context: APIRequestContext, action: string, values?: object) => Promise<Workspace>;

export async function checkOrders(site: string, url: string, users: User[], post: Account) {
  const target = new URL(url);
  assert.ok(target.hostname === "127.0.0.1" && target.pathname === "/carrylink_drafts_test_auth");
  const db = new Client({ connectionString: url });
  const api = site + "/api/account/sandbox";
  const [sender, traveler, other] = users;
  const call = (user: User, body: object, origin = site) =>
    user.context.request.post(api, { data: { account: user.account, ...body }, headers: { origin } });
  async function send(user: User, action: string, values: object = {}, status = 200) {
    const response = await call(user, { action, ...values });
    assert.equal(response.status(), status, "Unexpected response to " + action);
    const raw = await response.text();
    assert.ok(!/authSubject|actorId|access_token|externalId|issuer|@example\.test|"hash"|captureId|ownerId|private area/.test(raw));
    return JSON.parse(raw) as SandboxView;
  }
  async function save(user: User, data: object): Promise<Draft> {
    const { drafts } = await post(user.context.request, "save", { account: user.account, draft: data });
    const row = drafts.find(d => d.id === ("id" in data ? data.id : undefined)) ?? drafts[0];
    assert.ok(row);
    return row;
  }
  const route = { origin: "munich", destination: "shanghai", arrival: "2034-02-02", weight: "2.375", volume: "10.5" };
  const trip = () => ({ ...route, createId: randomUUID(), kind: "trip", departure: "2034-02-01" });
  const parcel = () => ({ ...route, createId: randomUUID(), kind: "request",
    item: "Books", area: "private area", length: "20", width: "10", height: "10" });
  const ref = (row: Draft) => ({ draftId: row.id, version: row.version });
  const pair = (r: Draft, t: Draft) => ({ ...ref(r), tripId: t.id, tripVersion: t.version });
  async function click(page: Page, name: string) {
    const request = page.waitForResponse(r => r.url() === api && r.request().method() === "POST");
    await page.getByTestId("sandbox-" + name).first().click();
    assert.equal((await request).status(), 200, "Browser operation failed: " + name);
    await page.locator('[data-testid="sandbox"][aria-busy="false"]').waitFor();
  }
  async function open(user: User) {
    const page = await user.context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(site + "/account");
    await page.getByTestId("sandbox-refresh").waitFor();
    await page.getByTestId("sandbox").locator("fieldset").waitFor();
    return page;
  }
  const checkNoOrders = async () => {
    const row = await db.query("SELECT (SELECT count(*)::int FROM orders) AS n, sum(reserved_weight_grams)::int AS g FROM capacities");
    assert.deepEqual(row.rows[0], { n: 0, g: 0 });
  };
  await db.connect();
  try {
    assert.equal((await call(sender, {action:"list"}, "https://example.test")).status(), 403);
    await send(sender, "list", { account: other.account }, 403);
    await send(sender, "list", { actor: traveler.account }, 422);
    const a = await save(traveler, trip()), b = await save(sender, parcel());
    await send(other, "offer", ref(a), 404);
    assert.equal((await send(sender, "search", ref(b))).candidates?.length, 0);
    const tp = await open(traveler), sp = await open(sender);
    await click(tp, "offer");
    await click(sp, "search");
    await click(sp, "propose");
    const proposal = (await send(sender, "list")).proposals[0];
    assert.equal(proposal.stale, false);
    await checkNoOrders();
    const confirm = { matchId: proposal.matchId };
    await send(sender, "confirm", confirm, 404);
    await send(other, "confirm", confirm, 404);
    assert.equal((await send(other, "list")).proposals.length, 0);
    const revised = await save(sender, { ...b, item: "Books revised" });
    await send(traveler, "confirm", confirm, 409);
    assert.ok((await send(sender, "list")).proposals[0].stale);
    const next = await send(sender, "propose", pair(revised, a));
    assert.notEqual(next.proposals[0].matchId, proposal.matchId);
    await send(traveler, "confirm", confirm, 404);
    const current = { matchId: next.proposals[0].matchId };
    // Inject a late failure in the disposable database, after the capacity update.
    await db.query("ALTER TABLE order_events ADD CONSTRAINT test_abort CHECK(event_type <> 'confirmed')");
    await send(traveler, "confirm", current, 503);
    await db.query("ALTER TABLE order_events DROP CONSTRAINT test_abort");
    await checkNoOrders();
    await click(tp, "refresh");
    await click(tp, "confirm");
    await click(sp, "refresh");
    const view = await send(traveler, "confirm", current);
    assert.equal(view.orders.length, 1);
    const orderId = view.orders[0].orderId;
    assert.equal(view.orders[0].item, "Books revised");
    assert.equal((await send(sender, "search", ref(revised))).candidates?.length, 0);
    assert.equal((await send(other, "list")).orders.length, 0);
    await send(other, "message", { orderId, commandId: randomUUID(), text: "unauthorized" }, 404);
    console.log("PASS explicit search, two-party consent, stale versions, third-party isolation, rollback and confirmation replay.");

    const command = () => ({ orderId, commandId: randomUUID() });
    await send(traveler, "startPayment", command(), 409);
    const start = command();
    const first = (await send(sender, "startPayment", start)).orders[0].attemptId;
    assert.ok(first);
    assert.equal((await send(sender, "startPayment", start)).orders[0].attemptId, first);
    await send(sender, "simulate", { orderId, attemptId: first, result: "failed" });
    const second = (await send(sender, "startPayment", command())).orders[0].attemptId;
    assert.ok(second && second !== first);
    await send(sender, "simulate", { orderId, attemptId: first, result: "success" }, 409);
    await send(sender, "paypal", { orderId, attemptId: second }, 409);
    await send(sender, "simulate", { orderId, attemptId: second, result: "success", status: "PAID" }, 422);
    for (let i=0; i<2; i++) await send(sender, "simulate", { orderId, attemptId: second, result: "success" });
    assert.equal((await db.query("SELECT count(*)::int AS n FROM order_events WHERE event_type='paymentSucceeded'")).rows[0].n, 1);

    const msg = { ...command(), text: "Test <b>receipt</b>" };
    await send(sender, "message", msg);
    await send(sender, "message", msg);
    await send(sender, "message", { ...msg, text: "different" }, 409);
    await send(sender, "reply", { ...command(), text: "too early" }, 409);
    const disputed = (await send(sender, "dispute", { ...command(), text: "Missing sample" })).orders[0];
    assert.ok(disputed.disputed && disputed.physical === "MATCHED" && disputed.financial === "PAID");
    const replied = await send(traveler, "reply", { ...command(), text: "Checking sample" });
    assert.equal(replied.orders[0].events.filter(e => e.type === "message").length, 1);
    await tp.reload();
    await tp.getByText(msg.text, {exact:true}).waitFor();
    console.log("PASS local payment retry, duplicate and out-of-order results, persistent text and independent dispute.");

    const issue = async (user: User, stage: string) => {
      const result = await send(user, "issue", { ...command(), stage });
      assert.ok(result.proofCode && /^[A-F0-9]{12}$/.test(result.proofCode));
      return result.proofCode;
    };
    await send(sender, "issue", { ...command(), stage: "delivery" }, 409);
    const replaced = await issue(sender, "pickup");
    const pickup = await issue(sender, "pickup");
    await send(sender, "message", { ...command(), text: "My code is " + pickup.toLowerCase() }, 422);
    await send(traveler, "reply", { ...command(), text: pickup }, 422);
    await send(traveler, "redeem", {orderId, stage:"pickup", code:replaced}, 422);
    await send(sender, "redeem", {orderId, stage:"pickup", code:pickup}, 409);
    await send(other, "redeem", {orderId, stage:"pickup", code:pickup}, 404);
    const settle = await Promise.all([0,1].map(() => call(traveler,
      { action:"redeem", orderId, stage:"pickup", code:pickup.toLowerCase() })));
    assert.deepEqual(settle.map(r => r.status()).sort(), [200,409]);
    const delivery = await issue(traveler, "delivery");
    await send(sender, "redeem", {orderId, stage:"delivery", code:pickup}, 422);
    const done = await send(sender, "redeem", {orderId, stage:"delivery", code:delivery});
    assert.equal(done.orders[0].physical, "DELIVERED");
    assert.equal(done.orders[0].disputed, true);
    assert.ok(!JSON.stringify(done).includes(delivery));
    await send(sender, "redeem", {orderId, stage:"delivery", code:delivery}, 409);
    assert.equal((await db.query("SELECT count(*)::int AS n FROM order_events WHERE payload::text LIKE $1", ["%"+pickup+"%"])).rows[0].n, 0);
    console.log("PASS one-use handover, rotation, concurrent redemption and separate delivery.");

    const shared = await save(traveler, trip());
    await send(traveler, "offer", ref(shared));
    const own = await save(traveler, parcel());
    assert.equal((await send(traveler, "search", ref(own))).candidates?.length, 0);
    for (const change of [{ volume: "10.501" }, { weight: "2.376" }, { arrival: "2034-01-30" }, { origin: "berlin" }]) {
      const mismatch = await save(other, { ...parcel(), ...change });
      assert.equal((await send(other, "search", ref(mismatch))).candidates?.length, 0);
    }
    const proposed = async (user: User, t: Draft, request?: Draft) => {
      const r = request ?? await save(user, parcel());
      const result = await send(user, "propose", pair(r, t));
      return { action: "confirm", matchId: result.proposals[0].matchId };
    };
    const x = await proposed(sender, shared), y = await proposed(other, shared);
    const race = await Promise.all([x,y].map(body => call(traveler, body)));
    assert.deepEqual(race.map(r => r.status()).sort(), [200,409]);
    const fresh = await save(sender, parcel());
    const t1 = await save(traveler, trip()), t2 = await save(other, trip());
    await send(traveler, "offer", ref(t1));
    await send(other, "offer", ref(t2));
    const p = await proposed(sender,t1,fresh), q = await proposed(sender,t2,fresh);
    const competing = await Promise.all([call(traveler,p),call(other,q)]);
    assert.deepEqual(competing.map(r => r.status()).sort(),[200,409]);
    const totals = (await db.query(`SELECT count(*)::int AS n, sum(reserved_weight_grams)::int AS grams,
      sum(reserved_volume_cm3)::int AS volume, (SELECT count(*)::int FROM reservations WHERE status='COMMITTED') AS reservations,
      (SELECT count(*)::int FROM orders) AS orders FROM capacities`)).rows[0];
    assert.deepEqual(totals, {n:4,grams:7125,volume:31500,reservations:3,orders:3});
    console.log("PASS pre-filtering, concurrent last-capacity and same-request races, SQL reconciliation.");

    const newOrder = (await send(traveler, "list")).orders.find(row => row.orderId !== orderId)!;
    await send(traveler, "redeem", { orderId:newOrder.orderId, stage:"pickup", code:pickup }, 422);
    const uncommitted = await save(traveler, trip());
    await send(traveler, "offer", ref(uncommitted));
    const original = await save(sender, parcel());
    const stale = await proposed(sender, uncommitted, original);
    const revision = await save(traveler, { ...uncommitted, weight:"2.4" });
    await send(traveler, "confirm", { matchId: stale.matchId }, 409);
    assert.ok(!(await send(sender, "search", ref(original))).candidates?.some(c=>c.tripId===revision.id));
    await send(traveler,"offer",ref(revision));
    assert.ok((await send(sender, "search", ref(original))).candidates?.some(c=>c.tripId===revision.id));
    // Generate 51 earlier departures with insufficient weight in this disposable database.
    await db.query(`WITH fresh AS (
      INSERT INTO listing_drafts(id,owner_id,kind,origin,destination,departure,arrival,weight_grams,volume_cm3,updated_at)
      SELECT gen_random_uuid(),owner_id,kind,origin,destination,departure-1,arrival-1,1,volume_cm3,now()
        FROM listing_drafts CROSS JOIN generate_series(1,51) WHERE id = $1 RETURNING *
      ), published AS (
      INSERT INTO trips(id,traveler_id,origin_city_id,destination_city_id,departure_at,arrival_at,origin_time_zone,
        destination_time_zone,status,updated_at)
      SELECT d.id,d.owner_id,t.origin_city_id,t.destination_city_id,d.departure,d.arrival + interval '1 hour',
        t.origin_time_zone,t.destination_time_zone,'PUBLISHED',now() FROM fresh d JOIN trips t ON t.id=$1 RETURNING id)
      INSERT INTO capacities(id,trip_id,total_weight_grams,total_volume_cm3,updated_at)
      SELECT gen_random_uuid(),id,1,10500,now() FROM published`, [revision.id]);
    assert.ok((await send(sender, "search", ref(original))).candidates?.some(c=>c.tripId===revision.id));
    await db.query("UPDATE users SET status='SUSPENDED' WHERE id = (SELECT owner_id FROM listing_drafts WHERE id=$1)", [revision.id]);
    await send(traveler,"list",{},403);
    await tp.evaluate(() => { Object.defineProperty(window, "BroadcastChannel", { value: undefined }); });
    const invalidated = tp.waitForResponse(r => r.url() === api && r.status() === 403);
    await tp.getByTestId("sandbox-refresh").click();
    await invalidated;
    await tp.locator('input[name="email"]').waitFor();
    assert.equal(await tp.getByTestId("sandbox").count(),0);
    assert.ok(!(await send(sender, "search", ref(original))).candidates?.some(c=>c.tripId===revision.id));
    console.log("PASS cross-order proof isolation, trip edits, filtering before LIMIT, suspended session cleared.");
  } finally { await db.end(); }
}
