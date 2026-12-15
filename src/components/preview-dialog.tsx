"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { flowCopy } from "@/content/flow-copy";
import type { MockTrip } from "@/mock/marketplace";
import { Summary } from "./flows/summary";
import { useLanguage } from "./language-provider";
import { Button } from "./ui/button";

export type Preview =
  | { kind: "safety" }
  | { kind: "trip"; trip: MockTrip; href: string }
  | { kind: "information"; title: string };

export function PreviewDialog({
  preview,
  onClose,
}: {
  preview: Preview | null;
  onClose: () => void;
}) {
  const { lang, ui } = useLanguage();
  const c = flowCopy(lang);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!preview) return;
    const dialog = ref.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = overflow;
      previousFocus?.focus();
    };
  }, [preview]);
  if (!preview) return null;
  const title = preview.kind === "trip" ? c.tripDetails : preview.kind === "safety" ? ui.safetyTitle : preview.title;
  const body = preview.kind === "trip" ? c.demo : preview.kind === "safety" ? ui.safetyBody : ui.unavailable;
  return (
    <dialog
      ref={ref}
      aria-labelledby="preview-title"
      aria-describedby="preview-description"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) {
          const box = ref.current.getBoundingClientRect();
          if (
            event.clientX < box.left ||
            event.clientX > box.right ||
            event.clientY < box.top ||
            event.clientY > box.bottom
          )
            onClose();
        }
      }}
      className="max-h-[85dvh] w-[calc(100%-32px)] max-w-lg overflow-y-auto rounded-3xl border border-line bg-white p-6 text-ink shadow-xl sm:p-8"
    >
      <div className="mb-5 flex items-center justify-between gap-4">
        <p className="eyebrow mb-0">{ui.preview}</p>
        <button
          onClick={onClose}
          aria-label={ui.close}
          className="flex size-11 items-center justify-center rounded-xl bg-surface text-2xl"
        >
          ×
        </button>
      </div>
      <h2
        id="preview-title"
        className="mb-4 text-3xl leading-tight font-black tracking-[-1px]"
      >
        {title}
      </h2>
      <p
        id="preview-description"
        className="mb-6 text-sm leading-relaxed text-body"
      >
        {body}
      </p>
      {preview.kind === "trip" && (
        <div className="mb-3 space-y-4">
          <Summary trip={preview.trip} />
          <p className="text-sm text-body">{c.undecided}</p>
          <Link
            className="block rounded-xl bg-orange px-5 py-3 text-center text-sm font-bold text-white hover:bg-orange-hover"
            href={preview.href}
            onClick={onClose}
          >
            {preview.trip.userId === "you" ? c.dashboard : c.newRequest}
          </Link>
        </div>
      )}
      <Button variant={preview.kind === "trip" ? "ink" : "orange"} className="w-full" onClick={onClose}>
        {ui.close}
      </Button>
    </dialog>
  );
}
