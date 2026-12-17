"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { authCopy } from "@/content/auth-copy";
import { privateCopy } from "@/content/private-copy";
import { useLanguage } from "../language-provider";

// Exchange via a same-origin POST so the HttpOnly verifier stays scoped to
// /api/account with SameSite=Strict, even when the link came from webmail.
export function ConfirmEmail() {
  const { lang } = useLanguage();
  const started = useRef(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(location.search);
    const code = params.get("code");
    const flowId = params.get("sb_flow_id") ?? undefined;
    window.history.replaceState(null, "", "/account/confirm");
    async function confirm() {
      if (code && !params.has("error")) {
        try {
          const result = await fetch("/api/account", {
            method: "POST", cache: "no-store", referrerPolicy: "origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "exchange", code, flowId }),
          });
          if (result.ok && (await result.json()).confirmed) {
            try {
              const channel = new BroadcastChannel("carrylink-account");
              channel.postMessage("refresh");
              channel.close();
            } catch { /* Optional tab synchronization must not block login. */ }
            location.replace("/account");
            return;
          }
        } catch { /* Do not surface callback parameters or provider errors. */ }
      }
      setFailed(true);
    }
    void confirm();
  }, []);

  const a = authCopy(lang);
  return <main className="container-page py-12">
    <div className="card mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-xl font-bold">{a.emailVerify}</h1>
      {failed ? <>
        <p role="alert">{privateCopy(lang).linkFailed}</p>
        <Link className="text-link" href="/login">{a.login}</Link>
      </> : <p role="status">{a.loading}</p>}
    </div>
  </main>;
}
