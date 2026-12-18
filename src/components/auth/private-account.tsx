"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Workspace } from "@/auth/drafts";
import { authCopy } from "@/content/auth-copy";
import { cities } from "@/content/geography";
import { privateCopy } from "@/content/private-copy";
import { flowCopy } from "@/content/flow-copy";
import { OrderSandbox } from "./order-sandbox";
import { BrandLogo } from "../brand-logo";
import { useLanguage } from "../language-provider";
import { DraftEditor, type Editor } from "./draft-editor";

const endpoint = "/api/account";
const primary = "rounded-xl bg-orange px-5 py-3 text-sm font-bold text-white hover:bg-orange-hover";

export function PrivateAccount({ sandbox = false }: { sandbox?: boolean }) {
  const path = usePathname();
  return <AccountScreen key={path} sandbox={sandbox} signup={path === "/signup"} />;
}

function AccountScreen({ signup, sandbox }: { signup: boolean; sandbox: boolean }) {
  const { lang, setLang } = useLanguage();
  const a = authCopy(lang), c = flowCopy(lang), p = privateCopy(lang);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [emailLink, setEmailLink] = useState(false);
  const [useCode, setUseCode] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState(0);
  const [busy, setBusy] = useState(true);
  const channel = useRef<BroadcastChannel | null>(null);
  const requestId = useRef(0);
  const [logoutPending, setLogoutPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const clearSession = useCallback(() => {
    requestId.current++;
    setWorkspace(null);
    setEditor(null);
    setConfirmation("");
    setSaved(false);
    setBusy(false);
    setError(403);
    channel.current?.postMessage("clear");
  }, []);

  useEffect(() => {
    // The payment adapter reads the provider order on the server. Ignore redirect claims.
    if (sandbox && window.location.pathname === "/account" && window.location.search) {
      window.history.replaceState(null, "", "/account");
    }
    const controller = new AbortController();
    async function read() {
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        if (response.ok) {
          const data = await response.json();
          if (!controller.signal.aborted) setWorkspace(data);
        } else if (response.status !== 401 && !controller.signal.aborted) setError(response.status);
      } catch {
        if (!controller.signal.aborted) setError(503);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void read();
    // Discard cached personal content on a session change in another tab.
    let events: BroadcastChannel | null = null;
    try { events = new BroadcastChannel("carrylink-account"); }
    catch { /* Some browsers disable cross-tab communication. */ }
    channel.current = events;
    if (events) events.onmessage = event => {
      if (event.data === "refresh") {
        window.location.reload();
        return;
      }
      controller.abort();
      requestId.current++;
      setWorkspace(null);
      setConfirmation("");
      setEditor(null);
      setBusy(false);
      setSaved(false);
      setError(0);
      setLogoutPending(event.data === "hide");
    };
    const onShow = (event: PageTransitionEvent) => { if (event.persisted) window.location.reload(); };
    window.addEventListener("pageshow", onShow);
    return () => {
      controller.abort();
      events?.close();
      channel.current = null;
      window.removeEventListener("pageshow", onShow);
    };
  }, [sandbox]);

  function edit(value: Editor | null) {
    setError(0);
    setSaved(false);
    setEditor(value);
  }

  async function submit(action: string, values: Record<string, unknown> = {}) {
    if (busy) return;
    const current = ++requestId.current;
    if (action === "logout") {
      setWorkspace(null);
      setEditor(null);
      setLogoutPending(true);
      channel.current?.postMessage("hide");
    }
    setBusy(true);
    setSaved(false);
    setError(0);
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...values }),
      });
      if (current !== requestId.current) return;
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          setWorkspace(null);
          setEditor(null);
          if (workspace) channel.current?.postMessage("clear");
        }
        setError(response.status);
        return;
      }
      const result = await response.json();
      if (current !== requestId.current) return;
      if (result.confirmation) {
        setUseCode(result.method !== "link");
        setConfirmation(String(values.email));
        return;
      }
      setLogoutPending(false);
      setWorkspace(result.signedOut ? null : result);
      setConfirmation("");
      setEditor(null);
      setSaved(action === "save");
      if (action !== "save") channel.current?.postMessage(result.signedOut ? "clear" : "refresh");
    } catch { if (current === requestId.current) setError(503); }
    finally { if (current === requestId.current) setBusy(false); }
  }

  const message = error === 409 ? p.conflict : error === 422 && editor ? p.invalid :
    error === 503 ? p.offline : error === 403 ? p.changed : error === 429 ? a.wait : a.failed;
  return <>
    <header className="border-b border-line">
      <div className="container-page flex min-h-16 flex-wrap items-center justify-between gap-3 py-3">
        <Link href="/" aria-label="CarryLink"><BrandLogo /></Link>
        <div className="flex items-center gap-4">
          {workspace && <button className="text-link shrink-0" disabled={busy} onClick={() => submit("logout")}>{p.logout}</button>}
          <select aria-label="Language / 语言 / Sprache" className="field w-auto" value={lang} onChange={e => setLang(e.target.value as typeof lang)}>
            <option value="en">English</option><option value="zh">中文</option><option value="de">Deutsch</option>
          </select>
        </div>
      </div>
    </header>
    <main id="main" className="container-page py-8 sm:py-12">
      <div className={workspace ? "mx-auto max-w-4xl" : "mx-auto max-w-md"}>
        <h1 className="heading mb-5">{workspace ? p.title : confirmation ? a.emailVerify : signup ? a.signup : a.login}</h1>
        <p role="note" className="mb-6 rounded-xl bg-peach p-4 text-sm">{p.note}</p>
        {saved && <p role="status" className="mb-5 text-sm font-semibold text-ink">✓ {p.saved}</p>}
        {busy && <p role="status" className="mb-4 text-sm">{a.loading}</p>}
        {logoutPending && !busy && <div role="alert" className="mb-5 space-y-3">
          <p>{p.logoutRetry}</p>
          <button className={primary} onClick={() => submit("logout")}>{p.logout}</button>
        </div>}
        {!logoutPending && error > 0 && <div role="alert" className="mb-5 rounded-xl border border-red-300 p-4 text-sm text-red-800">
          {message} {[403, 409, 503].includes(error) && <button className="text-link" onClick={() => window.location.reload()}>{workspace ? p.reload : a.retry}</button>}
        </div>}
        {workspace ? editor ? (
          <DraftEditor editor={editor} busy={busy} onCancel={() => edit(null)}
            onSave={draft => submit("save", { account: workspace.account, draft })} />
        ) : <div className="grid gap-6 md:grid-cols-2">
          {(["trip", "request"] as const).map(kind => {
            const drafts = workspace.drafts.filter(draft => draft.kind === kind);
            const trip = kind === "trip";
            return <section key={kind} className="card min-w-0 p-5 sm:p-6">
              <h2 className="mb-5 text-xl font-bold">{trip ? c.trips : c.requests} · {drafts.length}</h2>
              <button disabled={busy} className={trip ? primary : "rounded-xl bg-ink px-5 py-3 text-sm font-bold text-white hover:bg-ink-hover"}
                onClick={() => edit({ kind })}>{trip ? c.newTrip : c.newRequest}</button>
              {!drafts.length && <p className="mt-6 text-sm text-muted">{c.noRecords}</p>}
              {drafts.map(d => <article key={d.id} className="mt-5 space-y-2 border-t border-line pt-5 [overflow-wrap:anywhere]">
                <h3 className="font-bold">{cities[d.origin][lang]} → {cities[d.destination][lang]}</h3>
                {d.item && <p>{d.item}</p>}
                <p className="text-sm text-body">{d.departure ? d.departure + " → " : c.deadline + " "}{d.arrival}</p>
                <p className="text-sm text-muted">{d.weight} kg · {d.volume} L</p>
                <button disabled={busy} className="text-link" onClick={() => edit({ kind, draft: d })}>{c.edit}</button>
              </article>)}
            </section>;
          })}
        </div> : !busy && !logoutPending && error !== 503 && <form className="card space-y-5 p-5 sm:p-7" onSubmit={event => {
          event.preventDefault();
          const fields = Object.fromEntries(new FormData(event.currentTarget));
          if (confirmation && !useCode) return;
          if (confirmation) void submit("confirm", { email: confirmation, code: fields.code });
          else if (emailLink) void submit(signup ? "signupLink" : "loginLink", { email: fields.email });
          else void submit(signup ? "signup" : "login", fields);
        }}>
          {confirmation && !useCode ? <>
            <p role="status" className="text-sm">{p.link}</p>
            <button type="button" className="text-link" onClick={() => setUseCode(true)}>{p.useCode}</button>
          </> : confirmation ? <>
            <p className="text-sm">{p.verify}</p>
            <label className="block"><span className="field-label">{a.codeLabel}</span>
              <input className="field" name="code" autoComplete="one-time-code" inputMode="numeric" required /></label>
          </> : <>
            <label className="block"><span className="field-label">{a.email}</span>
              <input className="field" type="email" name="email" autoComplete="email" required /></label>
            {!emailLink && <label className="block"><span className="field-label">{a.password}</span>
              <input className="field" type="password" name="password" autoComplete={signup ? "new-password" : "current-password"} required /></label>}
          </>}
          {(!confirmation || useCode) && <button type="submit" className={primary + " w-full"}>{confirmation ? a.next : emailLink ? p.sendLink : signup ? a.signupLink : a.login}</button>}
          {!confirmation && <button className="text-link w-full" type="button" onClick={() => setEmailLink(v => !v)}>
            {emailLink ? p.usePassword : p.useLink}
          </button>}
          <Link className="text-link block text-center" href={signup ? "/login" : "/signup"}>{signup ? a.login : a.signupLink}</Link>
        </form>}
        {workspace && sandbox && !editor &&
          <OrderSandbox key={workspace.account} workspace={workspace} clearSession={clearSession} />}
      </div>
    </main>
  </>;
}
