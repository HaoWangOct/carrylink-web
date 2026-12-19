import "server-only";
import type { SandboxCommand, SandboxView } from "@/auth/order-sandbox";
import type { Prisma } from "@/generated/prisma/client";
import { AccountError, accountTag } from "@/server/drafts/repository";
import { getDraftDatabase } from "@/server/db/client";
import { serializable } from "@/server/db/transaction";
import { candidates, confirm, propose, proposals, publish } from "./matching";
import { act, orders, paymentMode, preparePayPal } from "./orders";
import { runPayPal } from "./paypal";

const draft = ["draftId", "version"];
const message = ["orderId", "commandId", "text"];
const actions: Record<SandboxCommand["action"], string[]> = {
  list: [], offer: draft, search: draft, propose: [...draft, "tripId", "tripVersion"], confirm: ["matchId"],
  startPayment: ["orderId", "commandId"], simulate: ["orderId", "attemptId", "result"],
  paypal: ["orderId", "attemptId"], issue: ["orderId", "commandId", "stage"],
  redeem: ["orderId", "stage", "code"], message, dispute: message, reply: message,
};
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

function parse(input: Record<string, unknown>) {
  const { action, account, ...params } = input;
  const invalid = () => new AccountError(422);
  if (typeof action !== "string" || !Object.hasOwn(actions, action) || typeof account !== "string") throw invalid();
  const keys = actions[action as keyof typeof actions];
  if (keys.length !== Object.keys(params).length) throw invalid();
  for (const key of keys) {
    const value = params[key];
    if (key === "version" || key === "tripVersion") {
      if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1 || value > 2147483647) throw invalid();
    } else if (typeof value !== "string") throw invalid();
    else if (key === "text") {
      if (!value.trim() || value.length > 500 || value.includes("\0")) throw invalid();
      params[key] = value.trim();
    } else if (key === "code") {
      if (!/^[a-f0-9]{12}$/i.test(value)) throw invalid();
      params[key] = value.toUpperCase();
    } else if (key === "stage") {
      if (value !== "pickup" && value !== "delivery") throw invalid();
    } else if (key === "result") {
      if (value !== "success" && value !== "failed") throw invalid();
    } else if (!uuid.test(value)) throw invalid();
  }
  return { account, cmd: { ...params, action } as SandboxCommand };
}

export async function sandbox(issuer: string, subject: string, origin: string,
  input: Record<string, unknown>): Promise<SandboxView> {
  const { account, cmd } = parse(input);
  if (!uuid.test(subject) || account !== accountTag(issuer, subject)) throw new AccountError(403);
  const db = getDraftDatabase();
  const authorized = <T>(work: (tx: Prisma.TransactionClient, actor: string) => Promise<T>) =>
    serializable(db, async tx => {
      const user = await tx.user.findFirst({ where: { authIssuer: issuer, authSubject: subject, status: "ACTIVE" },
        select: { id: true } });
      if (!user) throw new AccountError(403);
      return work(tx, user.id);
    });

  // An external request must never be replayed by a serialization retry.
  let receipt: Awaited<ReturnType<typeof runPayPal>> | undefined;
  if (cmd.action === "paypal") {
    const request = await authorized((tx, actor) => preparePayPal(tx, actor, cmd.orderId, cmd.attemptId));
    if (request) receipt = await runPayPal({ ...request, returnOrigin: origin });
  }

  return authorized(async (tx, actor) => {
    let extra: Partial<SandboxView> = {};
    if ("draftId" in cmd) {
      const row = await tx.listingDraft.findFirst({ where: { id: cmd.draftId, ownerId: actor } });
      if (!row) throw new AccountError(404);
      if (row.version !== cmd.version) throw new AccountError(409);
      if (cmd.action === "offer") await publish(tx, actor, row);
      if (cmd.action === "search") extra.candidates = await candidates(tx, actor, row);
      if (cmd.action === "propose") await propose(tx, actor, row, cmd);
    } else if (cmd.action === "confirm") await confirm(tx, actor, cmd.matchId);
    else if ("orderId" in cmd && (cmd.action !== "paypal" || receipt)) extra = await act(tx, actor, cmd, receipt);
    const offers = await tx.trip.findMany({ where: { travelerId: actor, status: "PUBLISHED" }, select: { id: true, version: true } });
    return { paymentMode: paymentMode(), offers: offers.map(o => ({ draftId: o.id, version: o.version })),
      proposals: await proposals(tx, actor), orders: await orders(tx, actor), ...extra };
  });
}
