import type { City, Language } from "./geography";
import type { SearchValues } from "./search-types";

// Illustrative card data, not a production Trip entity.
export interface Trip {
  id: string;
  name: string;
  initials: string;
  rating: number;
  from: City;
  to: City;
  date: string;
  capacity: number;
  color: string;
}

// Illustrative marketplace records; no live inventory or matching service.
const samples: (Omit<Trip, "date"> & { daysAfterFirst: number })[] = [
  {
    id: "alex",
    name: "Alex M.",
    initials: "AM",
    rating: 4.9,
    from: "munich",
    to: "shanghai",
    daysAfterFirst: 0,
    capacity: 8,
    color: "#fc5000",
  },
  {
    id: "emma",
    name: "Emma W.",
    initials: "EW",
    rating: 4.8,
    from: "frankfurt",
    to: "beijing",
    daysAfterFirst: 1,
    capacity: 5,
    color: "#070607",
  },
  {
    id: "daniel",
    name: "Daniel K.",
    initials: "DK",
    rating: 5,
    from: "munich",
    to: "shanghai",
    daysAfterFirst: 2,
    capacity: 10,
    color: "#a0a0a0",
  },
  {
    id: "li",
    name: "Li Wei",
    initials: "LW",
    rating: 4.7,
    from: "berlin",
    to: "chengdu",
    daysAfterFirst: 3,
    capacity: 6,
    color: "#5a5a5a",
  },
];

// Calendar offsets are illustrative. No live travel cutoff is inferred.
export function addDemoDays(isoDate: string, days: number) {
  const date = new Date(isoDate + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function sampleTrips(firstDate: string): Trip[] {
  return samples.map(({ daysAfterFirst, ...trip }) => ({
    ...trip, date: addDemoDays(firstDate, daysAfterFirst),
  }));
}

export const initialSearch: SearchValues = {
  fromCountry: "DE",
  fromCity: "munich",
  toCountry: "CN",
  toCity: "shanghai",
  date: "", // Use the session's first departure if the URL omits a date.
  weight: "2",
  volume: "5",
};

export function formatDate(value: string, lang: Language) {
  return new Intl.DateTimeFormat(
    lang === "en" ? "en-GB" : lang === "zh" ? "zh-CN" : "de-DE",
    { month: "short", day: "numeric", timeZone: "UTC" },
  ).format(new Date(`${value}T12:00:00Z`));
}
