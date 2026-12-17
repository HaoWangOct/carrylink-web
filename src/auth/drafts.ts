import type { City } from "@/content/geography";

export type DraftKind = "trip" | "request";
export type Draft = {
  id: string;
  version: number;
  kind: DraftKind;
  origin: City;
  destination: City;
  departure?: string;
  arrival: string;
  weight: string;
  volume: string;
  item?: string;
  area?: string;
  length?: string;
  width?: string;
  height?: string;
};

export type Workspace = { account: string; drafts: Draft[] };
