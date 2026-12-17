"use client";
import { useState } from "react";
import type { Draft, DraftKind } from "@/auth/drafts";
import { flowCopy } from "@/content/flow-copy";
import { privateCopy } from "@/content/private-copy";
import { RouteFields } from "../flows/route-fields";
import { useLanguage } from "../language-provider";

export type Editor = { kind: DraftKind; draft?: Draft };
export function DraftEditor({ editor, onSave, onCancel, busy }: {
  editor: Editor;
  onSave: (draft: unknown) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const { lang } = useLanguage();
  const c = flowCopy(lang), p = privateCopy(lang);
  const { kind, draft } = editor;
  const [createId] = useState(() => crypto.randomUUID());
  const [route, setRoute] = useState({ from: draft?.origin ?? "munich", to: draft?.destination ?? "shanghai" });
  const trip = kind === "trip";

  function field(name: Exclude<keyof Draft, "version" | "kind" | "id" | "origin" | "destination">,
    type: "date" | "text" | "number" = "number") {
    const step = type === "number" ? (name === "weight" || name === "volume" ? "0.001" : "0.1") : undefined;
    return <label className="block min-w-0">
      <span className="field-label">{name === "arrival" && !trip ? c.deadline : c[name]}</span>
      <input className="field mt-2 min-w-0" name={name} type={type} required defaultValue={draft?.[name]}
        min={step} step={step} maxLength={type === "text" ? 300 : undefined} />
    </label>;
  }
  return <form className="card mx-auto max-w-2xl p-5 sm:p-8" onSubmit={event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    onSave({ kind, origin: route.from, destination: route.to, ...values,
      ...(draft ? { id: draft.id, version: draft.version } : { createId }) });
  }}>
    <fieldset disabled={busy} className="min-w-0 space-y-5">
      <legend className="mb-5 text-xl font-bold">{draft ? c.edit : trip ? c.newTrip : c.newRequest}</legend>
      <RouteFields {...route} onChange={change => setRoute({ ...route, ...change })} />
      <div className="grid gap-4 sm:grid-cols-2">
        {trip && field("departure", "date")}{field("arrival", "date")}
        {!trip && <>{field("item", "text")}{field("area", "text")}</>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{field("weight")}{field("volume")}</div>
      {!trip && <div className="grid gap-4 sm:grid-cols-3">{field("length")}{field("width")}{field("height")}</div>}
      <div className="flex flex-wrap items-center gap-5 pt-2">
        <button className="rounded-xl bg-orange px-5 py-3 font-semibold text-white hover:bg-orange-hover" type="submit">{p.save}</button>
        <button className="text-link" type="button" onClick={onCancel}>{p.cancel}</button>
      </div>
    </fieldset>
  </form>;
}
