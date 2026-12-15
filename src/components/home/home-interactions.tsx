"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { SearchValues } from "@/content/search-types";
import { requestHref, searchQuery } from "@/mock/marketplace";
import { useMock } from "@/mock/provider";
import { Navigation } from "../navigation";
import { Footer } from "../footer";
import { PreviewDialog, type Preview } from "../preview-dialog";
import { Hero } from "./hero";
import { MarketplacePanels, SafetySection, ClosingCta } from "./story-sections";
import { UpcomingTrips } from "./upcoming-trips";
import { MatchingPreview } from "./matching-preview";

function useHomeState(initial: SearchValues) {
  const router = useRouter();
  const { emptyDraft } = useMock();
  const [draft, setDraft] = useState(() => ({ ...initial, date: initial.date || emptyDraft.date }));
  const [preview, setPreview] = useState<Preview | null>(null);
  return { router, draft, setDraft, preview, setPreview,
    traveler: () => router.push("/dashboard"),
    safety: () => setPreview({ kind: "safety" }),
  };
}
const HomeContext = createContext<ReturnType<typeof useHomeState> | null>(null);
function useHome() {
  const state = useContext(HomeContext);
  if (!state) throw new Error("Missing home interactions provider");
  return state;
}

// Only interactive state lives here; the server composes the page through children.
export function HomeInteractions({ initial, children }: { initial: SearchValues; children: ReactNode }) {
  const state = useHomeState(initial);
  return <HomeContext.Provider value={state}>{children}</HomeContext.Provider>;
}
export function HomeNavigation() {
  const { traveler } = useHome();
  return <Navigation onAccount={traveler} onTraveler={traveler} />;
}
export function HomeSearch() {
  const { draft, setDraft, router, traveler } = useHome();
  return <Hero values={draft} onChange={setDraft} onSearch={() => router.push(`/matches?${searchQuery(draft)}`)} onTraveler={traveler} />;
}
export function HomeMarketplace() {
  const { router } = useHome();
  return <MarketplacePanels onTraveler={() => router.push("/trips/new")} />;
}
export function HomeTrips() {
  const { draft, setPreview } = useHome();
  return <UpcomingTrips search={draft} onView={trip => setPreview({ kind: "trip", trip, href: requestHref(trip, draft) })} />;
}
export function HomeMatches() {
  const { draft, router } = useHome();
  return <MatchingPreview search={draft} onRequest={trip => router.push(requestHref(trip, draft))} />;
}
export function HomeSafety() {
  return <SafetySection onGuidelines={useHome().safety} />;
}
export function HomeClosing() {
  const { router } = useHome();
  return <ClosingCta onTraveler={() => router.push("/trips/new")} />;
}
export function HomeFooter() {
  const { traveler, safety, preview, setPreview } = useHome();
  return <>
    <Footer onInformation={title => setPreview({ kind: "information", title })} onTraveler={traveler} onSafety={safety} />
    <PreviewDialog preview={preview} onClose={() => setPreview(null)} />
  </>;
}
