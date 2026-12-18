import { useCallback, useEffect, useRef, useState } from "react";
import type { Draft, Workspace } from "@/auth/drafts";
import type { Agreement, SandboxCommand, SandboxOrder, SandboxView } from "@/auth/order-sandbox";
import { cities, type City, type Language } from "@/content/geography";
import { orderSandboxCopy } from "@/content/order-sandbox-copy";
import { useLanguage } from "../language-provider";

type Run = (command: SandboxCommand) => Promise<boolean>;
type Copy = ReturnType<typeof orderSandboxCopy>;
type Screen = { view: SandboxView; requestId?: string; proofOrder?: string; approvalOrder?: string };
type Controls = { c: Copy; run: Run };

const button = "max-w-full rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-50";
const primary = button + " bg-orange text-ink hover:bg-orange-hover";
const secondary = button + " bg-ink text-white hover:bg-ink-hover";
const subtle = button + " border border-line bg-white hover:bg-surface";
const card = "card min-w-0 space-y-3 p-4 sm:p-5";
const meta = "text-sm text-body";

function itinerary(data: { origin: City; destination: City }, lang: Language) {
  return cities[data.origin][lang] + " → " + cities[data.destination][lang];
}

function timestamp(value: string, lang: Language) {
  return new Date(value).toLocaleString(lang, { dateStyle: "short", timeStyle: "short" });
}

function Terms({ data, lang, c }: { data: Agreement; lang: Language; c: Copy }) {
  return <div className="space-y-1">
    <h4 className="text-lg font-bold">{itinerary(data, lang)}</h4>
    <p className={meta}>{data.departure} → {data.arrival} · {c.deadline} {data.deadline}</p>
    <p>{data.item}</p>
    <p className={meta}>{data.grams / 1000} kg · {data.cm3 / 1000} L · {data.dimensionsMm.join(" × ")} mm</p>
  </div>;
}

function ListingActions({ workspace, screen, lang, c, run }: Controls & {
  workspace: Workspace; screen: Screen; lang: Language;
}) {
  const request = workspace.drafts.find(d => d.id === screen.requestId);
  const { candidates, offers } = screen.view;
  const draftFields = (d: Draft) => ({ draftId: d.id, version: d.version });
  return <>
    <div className="grid gap-4 md:grid-cols-2">
      {(["trip", "request"] as const).map(kind => {
        const trip = kind === "trip";
        const drafts = workspace.drafts.filter(d => d.kind === kind);
        return <section key={kind} className={card}>
          <h3 className="text-lg font-bold">{trip ? c.traveler : c.sender}</h3>
          <p className={meta}>{trip ? c.offerNote : c.searchNote}</p>
          {!drafts.length && <p className="bg-surface rounded-xl p-3 text-sm">{trip ? c.noTrip : c.noRequest}</p>}
          {drafts.map(d => {
            const offered = trip && offers.some(o => o.draftId === d.id && o.version === d.version);
            return <div key={d.id} className="space-y-2 border-t border-line pt-3">
              <h4 className="font-bold">{itinerary(d, lang)}</h4>
              <p className={meta}>{trip ? d.departure + " → " : c.deadline + " "}{d.arrival}</p>
              <p className="text-sm">{d.item && d.item + " · "}{d.weight} kg · {d.volume} L</p>
              <button type="button" className={trip ? secondary : primary} disabled={offered}
                data-testid={trip ? "sandbox-offer" : "sandbox-search"} data-draft-id={d.id}
                onClick={() => run({ action: trip ? "offer" : "search", ...draftFields(d) })}>
                {offered ? c.offered : trip ? c.offer : c.search}
              </button>
            </div>;
          })}
        </section>;
      })}
    </div>
    {request && candidates && <section className={card} data-testid="sandbox-results">
      <h3 className="text-lg font-bold"><span role="status">{c.results} · {candidates.length}</span></h3>
      <p>{request.item} · {request.weight} kg · {request.volume} L
        {" · "}{[request.length, request.width, request.height].join(" × ")} cm · {c.deadline} {request.arrival}</p>
      <p className={meta}>{candidates.length ? c.consent : c.empty}</p>
      {candidates.map(trip => <article key={trip.tripId} className="space-y-2 border-t border-line pt-3">
        <h4 className="font-bold">{itinerary(trip, lang)} · {trip.departure} → {trip.arrival}</h4>
        <p className={meta}>#{trip.tripId.slice(0, 8)} · {c.available} {trip.availableGrams / 1000} kg · {trip.availableCm3 / 1000} L</p>
        <button type="button" className={primary} data-testid="sandbox-propose" data-trip-id={trip.tripId}
          onClick={() => run({ action: "propose", ...draftFields(request), tripId: trip.tripId, tripVersion: trip.tripVersion })}>
          {c.propose}
        </button>
      </article>)}
    </section>}
  </>;
}

function approvalLink(value?: string) {
  if (value && /^https:\/\/(?:www\.)?sandbox\.paypal\.com\/checkoutnow\?token=[A-Za-z0-9_-]+$/.test(value)) return value;
}

function Payment({ order, screen, c, run }: Controls & { order: SandboxOrder; screen: Screen }) {
  const { orderId, attemptId, financial, provider, role } = order;
  const { paymentMode, approvalUrl } = screen.view;
  const pending = financial === "PAYMENT_PENDING";
  const link = screen.approvalOrder === orderId ? approvalLink(approvalUrl) : undefined;
  return <section className="min-w-0 space-y-3 rounded-xl bg-surface p-4">
    <h5 className="font-bold">{c.payment}</h5>
    <p className={meta} role="status" data-testid="sandbox-financial">{c[financial]}</p>
    {financial !== "PAID" && (role === "traveler" ? <p className={meta}>{c.senderControls}</p>
      : paymentMode === "unconfigured" || (pending && paymentMode !== provider) ? <p className={meta}>{c.unconfigured}</p>
      : !pending ? <button type="button" className={secondary} data-testid="sandbox-start-payment"
        onClick={() => run({ action: "startPayment", orderId, commandId: crypto.randomUUID() })}>
        {paymentMode === "paypal" ? c.startPaypal : c.start}
      </button>
      : attemptId && provider === "local" ? <div className="flex flex-wrap gap-2">
        {(["success", "failed"] as const).map(result => <button key={result} type="button"
          className={result === "success" ? secondary : subtle} data-testid={"sandbox-" + result}
          onClick={() => run({ action: "simulate", orderId, attemptId, result })}>{c[result]}</button>)}
      </div>
      : attemptId && provider === "paypal" && <>
        <button type="button" className={secondary} data-testid="sandbox-paypal"
          onClick={() => run({ action: "paypal", orderId, attemptId })}>{c.paypal}</button>
        {link && <p className={meta}>
          <a className="block font-bold text-ink underline" href={link} data-testid="sandbox-approval"
            target="_blank" rel="noopener noreferrer">{c.approve}</a>
          {c.afterApproval}
        </p>}
      </>)}
  </section>;
}

function Handover({ order, proof, c, run }: Controls & { order: SandboxOrder; proof?: string }) {
  const { orderId, role, physical } = order;
  const stage = physical === "MATCHED" ? "pickup" : "delivery";
  const issuer = role === (stage === "pickup" ? "sender" : "traveler");
  return <section className="min-w-0 space-y-3 rounded-xl bg-surface p-4">
    <h5 className="font-bold">{c.handover}</h5>
    <p className={meta} role="status" data-testid="sandbox-physical">{c[physical]}</p>
    {physical !== "DELIVERED" && <>
      <p className={meta}>{c.codeNote}</p>
      {issuer ? <>
        <button type="button" className={secondary} data-testid="sandbox-issue" data-stage={stage}
          onClick={() => run({ action: "issue", orderId, stage, commandId: crypto.randomUUID() })}>
          {c[stage]}
        </button>
        {proof && <output className="block rounded-xl bg-white px-2 py-3 text-center font-mono font-bold tracking-wider"
          aria-label={c.code} data-testid="sandbox-proof">{proof}</output>}
      </> : <form key={stage} className="space-y-2" autoComplete="off" onSubmit={event => {
        event.preventDefault();
        const code = String(new FormData(event.currentTarget).get("code")).trim().toUpperCase();
        void run({ action: "redeem", orderId, stage, code });
      }}>
        <label className="block">
          <span className="mb-1 block text-sm">{c.code}</span>
          <input className="field border-line bg-white font-mono uppercase" name="code" autoComplete="off" required
            spellCheck={false} minLength={12} maxLength={12} pattern="[a-fA-F0-9]{12}" data-testid="sandbox-code" />
        </label>
        <button className={secondary} data-testid="sandbox-redeem" data-stage={stage}>
          {stage === "pickup" ? c.redeemPickup : c.redeemDelivery}
        </button>
      </form>}
    </>}
  </section>;
}

function Compose({ action, orderId, c, run }: Controls & { action: "message" | "dispute" | "reply"; orderId: string }) {
  const [text, setText] = useState("");
  const commandId = useRef("");
  const message = action === "message";
  return <form className="min-w-0 space-y-2" autoComplete="off" onSubmit={async event => {
    event.preventDefault();
    if (!text.trim()) return;
    // Keep an identical command id when retrying after an uncertain network response.
    commandId.current ||= crypto.randomUUID();
    if (await run({ action, orderId, commandId: commandId.current, text: text.trim() })) {
      commandId.current = "";
      setText("");
    }
  }}>
    <label className="block">
      <span className="mb-2 block text-sm font-bold">{message ? c.write : action === "dispute" ? c.report : c.caseReply}</span>
      <textarea className="field block resize-y" required maxLength={500} rows={3} value={text}
        data-testid={"sandbox-" + action + "-text"} onChange={event => { commandId.current = ""; setText(event.target.value); }} />
    </label>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button className={message ? secondary : subtle} disabled={!text.trim()} data-testid={"sandbox-" + action}>
        {message ? c.send : action === "dispute" ? c.openCase : c.addReply}
      </button>
      <span className={meta}>{text.length}/500</span>
    </div>
    {!message && <p className={meta}>{c.caseNote}</p>}
  </form>;
}

function OrderCard({ order, screen, lang, c, run }: Controls & { order: SandboxOrder; screen: Screen; lang: Language }) {
  return <article className={card} data-testid="sandbox-order" data-order-id={order.orderId}>
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="rounded-full bg-ink px-3 py-1 font-bold text-white">{c.yourRole} · {c[order.role]}</span>
      <span className={meta}>#{order.orderId.slice(0, 8)} · {timestamp(order.createdAt, lang)}</span>
      {order.disputed && <span className="rounded-full bg-peach px-3 py-1 font-bold">{c.caseOpen}</span>}
    </div>
    <Terms data={order} c={c} lang={lang} />
    <div className="grid gap-3 md:grid-cols-2">
      <Payment order={order} screen={screen} c={c} run={run} />
      <Handover order={order} proof={screen.proofOrder === order.orderId ? screen.view.proofCode : undefined} c={c} run={run} />
    </div>
    <h5 className="pt-2 font-bold">{c.conversation}</h5>
    <ol className="max-h-72 overflow-auto border-y border-line text-sm" data-testid="sandbox-history">
      {order.events.toReversed().map(event => <li className="border-b border-soft-line py-3 last:border-0" key={event.id}>
        <div className="flex flex-wrap justify-between gap-1">
          <strong>{c[event.role]} · {c[event.type]}</strong>
          <time className={meta} dateTime={event.createdAt}>{timestamp(event.createdAt, lang)}</time>
        </div>
        {event.text && <p className="mt-1 whitespace-pre-wrap">{event.text}</p>}
      </li>)}
    </ol>
    <div className="grid gap-4 md:grid-cols-2">
      <Compose action="message" orderId={order.orderId} c={c} run={run} />
      <Compose key={String(order.disputed)} action={order.disputed ? "reply" : "dispute"} orderId={order.orderId} c={c} run={run} />
    </div>
  </article>;
}

type SandboxProps = { workspace: Workspace; clearSession: () => void };
export function OrderSandbox({ workspace, clearSession }: SandboxProps) {
  // A new session or edited draft invalidates previous search results and transient codes.
  const key = [workspace.account, ...workspace.drafts.map(d => d.id + "-" + d.version)].join("/");
  return <SandboxBody key={key} workspace={workspace} clearSession={clearSession} />;
}

type Result = { screen: Screen } | { error: number };

async function request(account: string, command: SandboxCommand, signal: AbortSignal): Promise<Result> {
  try {
    const response = await fetch("/api/account/sandbox", {
      method: "POST", cache: "no-store", signal, redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...command, account }),
    });
    if (!response.ok) return { error: response.status };
    return { screen: {
      view: await response.json(),
      requestId: command.action === "search" ? command.draftId : undefined,
      proofOrder: command.action === "issue" ? command.orderId : undefined,
      approvalOrder: command.action === "paypal" ? command.orderId : undefined,
    } };
  } catch {
    return { error: 503 };
  }
}

function SandboxBody({ workspace, clearSession }: SandboxProps) {
  const { lang } = useLanguage();
  const c = orderSandboxCopy(lang);
  const [screen, setScreen] = useState<Screen | null>(null);
  const [error, setError] = useState<keyof Copy | null>(null);
  const [busy, setBusy] = useState(true);
  const current = useRef<AbortController | null>(null);
  const { account } = workspace;

  const post = useCallback((command: SandboxCommand) => {
    if (current.current) return Promise.resolve(false);
    const controller = new AbortController();
    current.current = controller;
    return request(account, command, controller.signal).then(result => {
      if (controller.signal.aborted) return false;
      current.current = null;
      setBusy(false);
      if ("screen" in result) {
        setScreen(result.screen);
        return true;
      }
      const status = result.error;
      if ([401, 403, 404].includes(status)) setScreen(null);
      if (status === 401 || status === 403) {
        setError("session");
        clearSession();
      } else {
        setError(status === 409 ? "conflict" : status === 422 ?
          command.action === "redeem" ? "invalidCode" : "invalid" : "unavailable");
      }
      return false;
    });
  }, [account, clearSession]);

  useEffect(() => {
    void post({ action: "list" });
    return () => {
      current.current?.abort();
      current.current = null;
    };
  }, [post]);

  const run: Run = command => {
    setError(null);
    setBusy(true);
    // Never leave an obsolete code, approval link or search result on screen after a failed refresh.
    setScreen(previous => previous && {
      view: { ...previous.view, proofCode: undefined, approvalUrl: undefined, candidates: undefined },
    });
    return post(command);
  };

  return <section className="mt-10 min-w-0 space-y-4 border-t border-line pt-8 [overflow-wrap:anywhere]"
    aria-labelledby="sandbox-title" data-testid="sandbox" aria-busy={busy}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl font-black tracking-tight" id="sandbox-title">{c.title}</h2>
      <button type="button" className={subtle} data-testid="sandbox-refresh" disabled={busy}
        onClick={() => run({ action: "list" })}>{busy ? c.loading : c.refresh}</button>
    </div>
    <p className="rounded-xl bg-peach p-4 text-sm">{c.note}</p>
    {error && <p role="alert" className="text-sm text-red-800">{c[error]}</p>}
    {screen && <fieldset disabled={busy} className="min-w-0 space-y-4 disabled:opacity-70">
      <ListingActions workspace={workspace} screen={screen} lang={lang} c={c} run={run} />
      {screen.view.proposals.length > 0 && <section className="space-y-3">
        <h3 className="text-xl font-bold">{c.pending} · {screen.view.proposals.length}</h3>
        {screen.view.proposals.map(proposal => <article key={proposal.matchId} className={card}
          data-testid="sandbox-proposal" data-match-id={proposal.matchId}>
          <div className={meta}>{c.yourRole} · {c[proposal.role]} · {timestamp(proposal.proposedAt, lang)}</div>
          <Terms data={proposal} lang={lang} c={c} />
          {proposal.stale ? <p className={meta}>{c.stale}</p> : proposal.role === "sender"
            ? <p className="font-semibold">{c.waiting}</p>
            : <button type="button" className={primary} data-testid="sandbox-confirm"
              onClick={() => run({ action: "confirm", matchId: proposal.matchId })}>{c.confirm}</button>}
        </article>)}
      </section>}
      <h3 className="text-xl font-bold">{c.orders} · {screen.view.orders.length}</h3>
      {!screen.view.orders.length && <p className={meta}>{c.noOrders}</p>}
      {screen.view.orders.map(order => <OrderCard key={order.orderId} order={order} screen={screen} lang={lang} c={c} run={run} />)}
    </fieldset>}
  </section>;
}
