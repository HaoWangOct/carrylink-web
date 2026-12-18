import "server-only";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { Activity, Role, SandboxCommand, SandboxOrder, SandboxView } from "@/auth/order-sandbox";
import type { Order, Prisma, SandboxPayment } from "@/generated/prisma/client";
import { AccountError } from "@/server/drafts/repository";
import { paypalConfig, runPayPal } from "./paypal";

type Tx = Prisma.TransactionClient;
type OrderAction = Extract<SandboxCommand, { orderId: string }>;
type PayPalResult = Awaited<ReturnType<typeof runPayPal>>;
const conflict = () => new AccountError(409);
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const proofHash = (orderId: string, stage: string, code: string) => digest([orderId, stage, code].join("/"));
const sandboxMatch = { sandboxRef: { not: null }, rankingVersion: "sandbox-v1" };

// Prevent an accidentally pasted handover code from becoming a permanent message.
async function checkText(tx: Tx, orderId: string, text: string) {
  const tokens = [...text.toUpperCase().matchAll(/(?=([0-9A-F]{12}))/g)];
  if (!tokens.length) return;
  const rows = await tx.orderEvent.findMany({
    where: { orderId, eventType: { in: ["pickupIssued", "deliveryIssued"] } }, select: { payload: true },
  });
  const hashes = new Set(rows.map(r => (r.payload as { hash: string }).hash));
  if (tokens.some(([, code]) => ["pickup", "delivery"].some(stage => hashes.has(proofHash(orderId, stage, code))))) {
    throw new AccountError(422);
  }
}

export function paymentMode(): SandboxView["paymentMode"] {
  const mode = process.env.CARRYLINK_SANDBOX_PAYMENTS ?? "local";
  if (mode === "local") return "local";
  return mode === "paypal" && paypalConfig() ? "paypal" : "unconfigured";
}

async function participant(tx: Tx, actor: string, orderId: string) {
  const order = await tx.order.findFirst({
    where: { id: orderId, match: sandboxMatch, OR: [{ senderId: actor }, { travelerId: actor }] },
  });
  if (!order) throw new AccountError(404);
  const role: Role = order.senderId === actor ? "sender" : "traveler";
  return { order, role };
}

function payment(tx: Tx, order: Order, attemptId: string, provider: string) {
  return tx.sandboxPayment.findFirst({ where: { id: attemptId, orderId: order.id, provider } });
}

export async function preparePayPal(tx: Tx, actor: string, orderId: string, attemptId: string) {
  const { order, role } = await participant(tx, actor, orderId);
  if (role !== "sender" || paymentMode() !== "paypal") throw conflict();
  const attempt = await payment(tx, order, attemptId, "paypal");
  if (!attempt || !attempt.amount || !attempt.currency) throw conflict();
  if (attempt.status !== "PAYMENT_PENDING") return null;
  if (order.financialStatus !== "PAYMENT_PENDING") throw conflict();
  return { attemptId, externalId: attempt.externalId, amount: attempt.amount, currency: attempt.currency };
}

async function settle(tx: Tx, order: Order, attempt: SandboxPayment,
  paid: boolean, paypal?: PayPalResult): Promise<Activity["type"] | undefined> {
  const status = paid ? "PAID" : "PAYMENT_FAILED";
  if (attempt.status === status) return;
  if (order.financialStatus !== "PAYMENT_PENDING" || attempt.status !== "PAYMENT_PENDING") throw conflict();
  if (paypal && paid && !paypal.captureId) throw conflict();
  await tx.sandboxPayment.update({ where: { id: attempt.id }, data: {
    status, externalId: paypal?.externalId, captureId: paypal?.captureId,
  } });
  await tx.order.update({ where: { id: order.id }, data: { financialStatus: status } });
  return paid ? "paymentSucceeded" : "paymentFailed";
}

export async function act(tx: Tx, actor: string, cmd: OrderAction, paypal?: PayPalResult): Promise<Partial<SandboxView>> {
  const { order, role } = await participant(tx, actor, cmd.orderId);
  const orderId = order.id;
  const correlationId = "commandId" in cmd ? cmd.commandId : null;
  const payload: { n: number; text?: string; hash?: string; request?: string } = { n: order.version + 1 };
  if (correlationId) {
    payload.request = digest(JSON.stringify(Object.entries(cmd).sort(([a],[b]) => a.localeCompare(b))));
    const prior = await tx.orderEvent.findUnique({ where: { orderId_correlationId: { orderId, correlationId } } });
    if (prior) {
      if (prior.actorId !== actor || (prior.payload as typeof payload).request !== payload.request) throw conflict();
      return {}; // In particular, never disclose an earlier handover code again.
    }
  }
  let eventType: Activity["type"] | undefined;
  const extra: Partial<SandboxView> = {};
  switch (cmd.action) {
    case "message":
    case "reply":
    case "dispute":
      await checkText(tx, orderId, cmd.text);
      if (cmd.action === "reply" && order.caseStatus !== "DISPUTED") throw conflict();
      if (cmd.action === "dispute") {
        if (order.caseStatus !== "NONE") throw conflict();
        await tx.order.update({ where: { id: orderId }, data: { caseStatus: "DISPUTED" } });
      }
      payload.text = cmd.text;
      eventType = cmd.action;
      break;
    case "issue":
    case "redeem": {
      const pickup = cmd.stage === "pickup";
      const issuer = pickup ? "sender" : "traveler";
      if (order.physicalStatus !== (pickup ? "MATCHED" : "HANDED_OVER") ||
          (role === issuer) !== (cmd.action === "issue")) throw conflict();
      const issued = pickup ? "pickupIssued" : "deliveryIssued";
      const hash = (code: string) => proofHash(orderId, cmd.stage, code);
      if (cmd.action === "issue") {
        extra.proofCode = randomBytes(6).toString("hex").toUpperCase();
        payload.hash = hash(extra.proofCode);
        eventType = issued;
      } else {
        const [latest] = await tx.$queryRaw<{ hash: string }[]>`
          SELECT payload->>'hash' AS hash FROM order_events
          WHERE order_id = ${orderId}::uuid AND event_type = ${issued} AND actor_type = ${issuer}
          ORDER BY (payload->>'n')::integer DESC LIMIT 1`;
        if (!latest || !timingSafeEqual(Buffer.from(latest.hash), Buffer.from(hash(cmd.code)))) throw new AccountError(422);
        await tx.order.update({ where: { id: orderId }, data: { physicalStatus: pickup ? "HANDED_OVER" : "DELIVERED" } });
        eventType = pickup ? "pickedUp" : "delivered";
      }
      break;
    }
    case "startPayment": {
      if (role !== "sender" || !["NOT_QUOTED", "PAYMENT_FAILED"].includes(order.financialStatus)) throw conflict();
      const provider = paymentMode();
      if (provider === "unconfigured") throw new AccountError(503);
      const config = provider === "paypal" ? paypalConfig() : null;
      await tx.sandboxPayment.create({ data: { id: randomUUID(), orderId, provider,
        amount: config?.amount, currency: config?.currency } });
      await tx.order.update({ where: { id: orderId }, data: { financialStatus: "PAYMENT_PENDING" } });
      eventType = "paymentStarted";
      break;
    }
    case "simulate": {
      if (role !== "sender" || paymentMode() !== "local") throw conflict();
      const attempt = await payment(tx, order, cmd.attemptId, "local");
      if (!attempt) throw conflict();
      eventType = await settle(tx, order, attempt, cmd.result === "success");
      break;
    }
    case "paypal": {
      if (role !== "sender" || !paypal || paymentMode() !== "paypal") throw conflict();
      const attempt = await payment(tx, order, cmd.attemptId, "paypal");
      if (!attempt || (attempt.externalId && attempt.externalId !== paypal.externalId)) throw conflict();
      if (paypal.status === "pending") {
        if (attempt.status !== "PAYMENT_PENDING") throw conflict();
        await tx.sandboxPayment.update({ where: { id: attempt.id }, data: { externalId: paypal.externalId } });
        return { approvalUrl: paypal.approvalUrl };
      }
      if (!attempt.externalId) throw conflict();
      eventType = await settle(tx, order, attempt, paypal.status === "paid", paypal);
      break;
    }
  }
  if (eventType) {
    await tx.order.update({ where: { id: orderId }, data: { version: { increment: 1 } } });
    await tx.orderEvent.create({ data: { id: randomUUID(), orderId, actorId: actor,
      actorType: role, correlationId, eventType, payload } });
  }
  return extra;
}

export async function orders(tx: Tx, actor: string): Promise<SandboxOrder[]> {
  const rows = await tx.order.findMany({
    where: { match: sandboxMatch, OR: [{ senderId: actor }, { travelerId: actor }] },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    include: { events: true, sandboxPayments: { where: { status: "PAYMENT_PENDING" }, select: { id: true, provider: true } } },
  });
  return rows.map(order => {
    const attempt = order.sandboxPayments[0];
    const sequence = (value: Prisma.JsonValue) => (value as { n?: number }).n ?? 1;
    return {
      ...order.agreementSnapshot as SandboxOrder,
      orderId: order.id, role: order.senderId === actor ? "sender" : "traveler",
      createdAt: order.createdAt.toISOString(), financial: order.financialStatus as SandboxOrder["financial"],
      physical: order.physicalStatus as SandboxOrder["physical"], disputed: order.caseStatus === "DISPUTED",
      attemptId: attempt?.id, provider: attempt?.provider as SandboxOrder["provider"],
      events: order.events.sort((a,b) => sequence(a.payload) - sequence(b.payload)).map(e => ({
        id: e.id, type: e.eventType as Activity["type"], role: e.actorType as Role,
        createdAt: e.createdAt.toISOString(), text: (e.payload as { text?: string }).text,
      })),
    };
  });
}
