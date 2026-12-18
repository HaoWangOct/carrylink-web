// Offline contract checks only. All credentials below are disposable strings.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { paypalConfig, runPayPal } from "../src/server/sandbox/paypal";

globalThis.fetch = async () => { throw new Error("Network disabled in PayPal contract tests"); };
const configured = {
  NODE_ENV: "development", PAYPAL_SANDBOX_CLIENT_ID: randomUUID(), PAYPAL_SANDBOX_CLIENT_SECRET: randomUUID(),
  PAYPAL_SANDBOX_AMOUNT: "2.5", PAYPAL_SANDBOX_CURRENCY: "EUR",
};
Object.assign(process.env, configured, { CARRYLINK_SANDBOX_PAYMENTS: "paypal" });
const quote = { amount: "2.5", currency: "EUR" };
const fresh = { ...quote, attemptId: randomUUID(), externalId: null, returnOrigin: "http://127.0.0.1:3800" };
const externalId = "TESTORDER12345678";
const known = { ...fresh, externalId };
const amount = { value: "2.50", currency_code: quote.currency };
const unit = { reference_id: fresh.attemptId, amount };
const approvalUrl = "https://www.sandbox.paypal.com/checkoutnow?token=" + externalId;
const link = { href: approvalUrl, method: "GET", rel: "payer-action" };
const createResult = { id: externalId, status: "PAYER_ACTION_REQUIRED", links: [link] };
const created = { ...createResult, intent: "CAPTURE", purchase_units: [unit] };
const approved = { ...created, status: "APPROVED" };
const capture = { id: "TESTCAPTURE123456", amount, status: "COMPLETED", final_capture: true };
const captured = (...captures: unknown[]) => ({ ...approved, status: "COMPLETED",
  purchase_units: [{ ...unit, payments: { captures } }] });
const receipt = { id: externalId, status: "COMPLETED" };
const paid = { externalId, status: "paid", captureId: capture.id };
const pending = { externalId, status: "pending" };
const error = { message: "PayPal Sandbox verification unavailable" };

function provider(...responses: unknown[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const request = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (calls.length === 1) return Response.json({ token_type: "Bearer", access_token: randomUUID() });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next instanceof Response ? next : Response.json(next);
  };
  return { calls, request };
}

for (const name of Object.keys(configured)) {
  delete process.env[name];
  assert.equal(paypalConfig(), null);
  const offline = provider();
  await assert.rejects(runPayPal(fresh, offline.request), error);
  assert.equal(offline.calls.length, 0);
  Object.assign(process.env, configured);
}
for (const [currency, value] of [["EUR", "0.00"], ["EUR", "1.001"], ["USD", "-3"], ["USD", "1e2"],
  ["USD", "1".repeat(33)], ["EUR", "1 "], ["XYZ", "3"], ["JPY", "1.0"], ["HUF", "2.01"], ["TWD", "3.00"]]) {
  Object.assign(process.env, { PAYPAL_SANDBOX_AMOUNT: value, PAYPAL_SANDBOX_CURRENCY: currency });
  assert.equal(paypalConfig(), null);
}
Object.assign(process.env, { PAYPAL_SANDBOX_AMOUNT: "1", PAYPAL_SANDBOX_CURRENCY: "JPY" });
assert.deepEqual(paypalConfig(), { amount: "1", currency: "JPY" });
Object.assign(process.env, { NODE_ENV: "production" });
assert.equal(paypalConfig(), null);
Object.assign(process.env, configured);
assert.deepEqual(paypalConfig(), quote);
process.env.CARRYLINK_SANDBOX_PAYMENTS = "local";
const disabled = provider();
await assert.rejects(runPayPal(fresh, disabled.request), error);
assert.equal(disabled.calls.length, 0);
process.env.CARRYLINK_SANDBOX_PAYMENTS = "paypal";
for (const change of [{ amount: "5" }, { currency: "USD" }, { attemptId: "unknown" }, { externalId: "../other" },
  { returnOrigin: "https://www.paypal.com" }, { returnOrigin: "ftp://localhost" },
  { returnOrigin: "http://127.0.0.1@invalid.test" }, { returnOrigin: "http://localhost:3000/path" }]) {
  const fake = provider();
  await assert.rejects(runPayPal({ ...known, ...change }, fake.request), error);
  assert.equal(fake.calls.length, 0);
}
console.log("PASS missing, invalid, production and changed settings fail before network access.");

const api = "https://api-m.sandbox.paypal.com";
const orders = api + "/v2/checkout/orders";
const order = orders + "/" + externalId;
const first = provider(createResult, created);
assert.deepEqual(await runPayPal(fresh, first.request), { ...pending, approvalUrl });
assert.deepEqual(first.calls.map(c => [c.init.method, c.url]), [
  ["POST", api + "/v1/oauth2/token"], ["POST", orders], ["GET", order],
]);
assert.equal(first.calls[0].init.body, "grant_type=client_credentials");
assert.ok(new Headers(first.calls[0].init.headers).get("authorization")?.startsWith("Basic "));
assert.ok(new Headers(first.calls[1].init.headers).get("authorization")?.startsWith("Bearer "));
const payload = JSON.parse(String(first.calls[1].init.body));
assert.deepEqual(payload.purchase_units, [{ reference_id: fresh.attemptId,
  amount: { value: quote.amount, currency_code: quote.currency } }]);
assert.equal(payload.intent, "CAPTURE");
assert.equal(payload.payment_source.paypal.experience_context.return_url, fresh.returnOrigin + "/account");
const key = (init: RequestInit) => new Headers(init.headers).get("PayPal-Request-Id");
const createKey = key(first.calls[1].init);
assert.ok(createKey && createKey.length <= 38);
const replay = provider(createResult, approved);
assert.deepEqual(await runPayPal(fresh, replay.request), pending);
assert.equal(replay.calls.length, 3, "A retried create must never capture.");
assert.equal(key(replay.calls[1].init), createKey);
for (const href of [approvalUrl + "&next=evil", approvalUrl + "2", "https://www.paypal.com/checkoutnow?token=" + externalId,
  "https://www.sandbox.paypal.com@invalid.test/checkoutnow?token=" + externalId]) {
  await assert.rejects(runPayPal(known, provider({ ...created, links: [{ ...link, href }] }).request), error);
}
console.log("PASS exact sandbox-only requests, unchanged amount, safe approval links and replayed create.");

const success = provider(approved, receipt, captured(capture));
assert.deepEqual(await runPayPal(known, success.request), paid);
assert.deepEqual(success.calls.slice(1).map(c => [c.init.method, c.url]),
  [["GET", order], ["POST", order + "/capture"], ["GET", order]]);
const captureKey = key(success.calls[2].init);
assert.ok(captureKey && captureKey.length <= 38 && captureKey !== createKey);
for (const call of [...first.calls, ...success.calls]) {
  assert.equal(call.init.redirect, "error");
  assert.equal(call.init.cache, "no-store");
  assert.ok(call.init.signal);
}
const timeout = provider(approved, new Error("provider details must remain private"));
await assert.rejects(runPayPal(known, timeout.request), error);
assert.equal(key(timeout.calls[2].init), captureKey);
const recovered = provider(captured(capture));
assert.deepEqual(await runPayPal(known, recovered.request), paid);
assert.equal(recovered.calls.length, 2);
assert.deepEqual(await runPayPal(known, provider(captured({ ...capture, status: "PENDING" })).request), pending);
assert.deepEqual(await runPayPal(known, provider(captured({ ...capture, final_capture: false })).request), pending);
assert.deepEqual(await runPayPal(known, provider(captured()).request), pending);
assert.deepEqual(await runPayPal(known, provider({ ...approved, status: "VOIDED" }).request),
  { ...pending, status: "failed" });
console.log("PASS verify-before-capture, independent idempotency keys and timeout reconciliation.");

for (const invalid of [
  { ...approved, id: "OTHER" }, { ...approved, intent: "AUTHORIZE" }, { ...approved, purchase_units: [unit, unit] },
  { ...approved, purchase_units: [{ ...unit, reference_id: randomUUID() }] },
  { ...approved, purchase_units: [{ ...unit, amount: { ...amount, currency_code: "USD" } }] },
  { ...approved, purchase_units: [{ ...unit, amount: { ...amount, value: "2.51" } }] },
  captured(capture, capture), captured({ ...capture, amount: { ...amount, value: "2.49" } }),
  { ...captured(capture), purchase_units: [{ ...unit, payments: { captures: [capture], refunds: [{}] } }] },
  captured({ ...capture, amount: { ...amount, currency_code: "USD" } }),
  Response.json({ status: "COMPLETED" }, { status: 500 }),
]) {
  const fake = provider(invalid);
  await assert.rejects(runPayPal(known, fake.request), error);
  assert.equal(fake.calls.length, 2, "Invalid order details must not trigger capture.");
}
await assert.rejects(runPayPal(known, provider(approved, { ...receipt, id: "OTHER" }).request), error);
console.log("PASS mismatched orders, references, totals, currencies, captures and provider errors rejected.");
