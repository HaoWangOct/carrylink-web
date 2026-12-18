import "server-only";
import { isLocalHost } from "../auth/mode";

const api = "https://api-m.sandbox.paypal.com";
const orders = "/v2/checkout/orders";
const providerId = /^[A-Z0-9]{1,36}$/;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
// PayPal REST currency codes. No conversion, default amount or rounding.
const currencies = new Set("AUD BRL CAD CNY CZK DKK EUR HKD HUF ILS JPY MYR MXN TWD NZD NOK PHP PLN GBP RUB SGD SEK CHF THB USD".split(" "));
const wholeOnly = new Set(["HUF", "JPY", "TWD"]);

type Quote = { amount: string; currency: string };
type Attempt = Quote & { attemptId: string; externalId: string | null; returnOrigin: string };
type Receipt = {
  externalId: string; status: "pending" | "paid" | "failed"; approvalUrl?: string; captureId?: string;
};
type Transport = (url: string, init: RequestInit) => Promise<Response>;
type Json = Record<string, unknown>;

function validAmount(amount: string, currency: string) {
  return currencies.has(currency) && amount.length <= 32 && /[1-9]/.test(amount) &&
    /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(amount) &&
    !(wholeOnly.has(currency) && amount.includes("."));
}

export function paypalConfig(): Quote | null {
  const { PAYPAL_SANDBOX_CLIENT_ID: id, PAYPAL_SANDBOX_CLIENT_SECRET: secret,
    PAYPAL_SANDBOX_AMOUNT: amount, PAYPAL_SANDBOX_CURRENCY: currency } = process.env;
  if (process.env.NODE_ENV !== "development" || !id || !secret || !amount || !currency ||
      /[:\s]/.test(id) || /\s/.test(secret) || !validAmount(amount, currency)) return null;
  return { amount, currency };
}

function check(valid: unknown): asserts valid {
  if (!valid) throw new Error("Invalid PayPal Sandbox response");
}

function object(value: unknown): Json {
  check(value && typeof value === "object" && !Array.isArray(value));
  return value as Json;
}

function identifier(value: unknown) {
  check(typeof value === "string" && providerId.test(value));
  return value;
}

function checkAmount(raw: unknown, quote: Quote) {
  const { value, currency_code: currency } = object(raw);
  check(currency === quote.currency && typeof value === "string" && validAmount(value, currency));
  // PayPal may pad a whole or single-decimal input with zeroes. Compare
  // exact decimal digits without using floating-point arithmetic.
  const digits = (s: string) => {
    const [whole, fraction = ""] = s.split(".");
    return whole + fraction.padEnd(2, "0");
  };
  check(digits(value) === digits(quote.amount));
}

function approval(links: unknown, id: string) {
  check(Array.isArray(links));
  const link = links.map(object).find(l => l.rel === "payer-action" || l.rel === "approve");
  check(link && link.method === "GET" && typeof link.href === "string");
  const suffix = "/checkoutnow?token=" + id;
  check(link.href === "https://www.sandbox.paypal.com" + suffix ||
    link.href === "https://sandbox.paypal.com" + suffix);
  return link.href;
}

function inspect(order: Json, externalId: string, attempt: Attempt) {
  check(order.id === externalId && order.intent === "CAPTURE");
  check(Array.isArray(order.purchase_units) && order.purchase_units.length === 1);
  const unit = object(order.purchase_units[0]);
  check(unit.reference_id === attempt.attemptId);
  checkAmount(unit.amount, attempt);
  const payments = unit.payments === undefined ? {} : object(unit.payments);
  check(payments.refunds === undefined || (Array.isArray(payments.refunds) && !payments.refunds.length));
  const captures = payments.captures === undefined ? [] : payments.captures;
  check(Array.isArray(captures) && captures.length <= 1);
  if (!captures.length) return null;
  const capture = object(captures[0]);
  checkAmount(capture.amount, attempt);
  return { id: identifier(capture.id), status: capture.status, final: capture.final_capture === true };
}

// The caller loads an authorized attempt from the database, outside of any
// retryable transaction. Browser redirect parameters never enter this adapter.
export async function runPayPal(attempt: Attempt, request: Transport = fetch): Promise<Receipt> {
  try {
    check(process.env.CARRYLINK_SANDBOX_PAYMENTS === "paypal");
    const config = paypalConfig();
    const { attemptId, amount, currency, returnOrigin } = attempt;
    check(config && amount === config.amount && currency === config.currency && uuid.test(attemptId));
    const origin = new URL(returnOrigin);
    check((origin.protocol === "http:" || origin.protocol === "https:") &&
      origin.origin === returnOrigin && isLocalHost(origin.host));
    if (attempt.externalId !== null) identifier(attempt.externalId);

    async function send(path: string, init: RequestInit) {
      const response = await request(api + path, { ...init, redirect: "error", cache: "no-store",
        signal: AbortSignal.timeout(10000) });
      check(response.ok && !response.redirected);
      return object(await response.json());
    }

    const credentials = process.env.PAYPAL_SANDBOX_CLIENT_ID + ":" + process.env.PAYPAL_SANDBOX_CLIENT_SECRET;
    const token = await send("/v1/oauth2/token", {
      method: "POST", body: "grant_type=client_credentials", headers: {
        Authorization: "Basic " + Buffer.from(credentials).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
    });
    check(token.token_type === "Bearer" && typeof token.access_token === "string" && /^\S+$/.test(token.access_token));
    const headers = { Authorization: "Bearer " + token.access_token, "Content-Type": "application/json" };
    const post = (path: string, action: "c" | "p", body: Json) => send(path, {
      method: "POST", body: JSON.stringify(body),
      headers: { ...headers, "PayPal-Request-Id": action + "-" + attemptId, Prefer: "return=representation" },
    });
    const back = returnOrigin + "/account";
    const created = attempt.externalId === null ? await post(orders, "c", {
      intent: "CAPTURE",
      purchase_units: [{ reference_id: attemptId, amount: { value: amount, currency_code: currency } }],
      payment_source: { paypal: { experience_context: {
        shipping_preference: "NO_SHIPPING", return_url: back, cancel_url: back, user_action: "CONTINUE",
      } } },
    }) : undefined;
    const externalId = identifier(created ? created.id : attempt.externalId);
    const path = orders + "/" + externalId;
    // Both create and capture may return a minimal representation. Read back
    // the canonical order, including its amount and any existing capture.
    let order = await send(path, { method: "GET", headers });
    let capture = inspect(order, externalId, attempt);
    const pending = { status: "pending" as const, externalId };
    if (!capture && (order.status === "PAYER_ACTION_REQUIRED" || order.status === "CREATED")) {
      return { ...pending, approvalUrl: approval(created?.links ?? order.links, externalId) };
    }
    if (created) return pending;
    if (!capture && order.status === "APPROVED") {
      const receipt = await post(path + "/capture", "p", {});
      check(receipt.id === externalId);
      order = await send(path, { method: "GET", headers });
      capture = inspect(order, externalId, attempt);
    }
    if (order.status === "COMPLETED" && capture?.status === "COMPLETED" && capture.final) {
      return { externalId, status: "paid", captureId: capture.id };
    }
    if ((!capture && order.status === "VOIDED") || capture?.status === "DECLINED" || capture?.status === "FAILED") {
      return { externalId, status: "failed" };
    }
    return pending;
  } catch {
    // In particular a timeout during capture is not proof of failure. Keep
    // the attempt pending so the next check reconciles it using the same ID.
    throw new Error("PayPal Sandbox verification unavailable");
  }
}
