import type { City } from "@/content/geography";

export type Candidate = {
  tripId: string; tripVersion: number; origin: City; destination: City;
  departure: string; arrival: string; availableGrams: number; availableCm3: number;
};
export type Role = "sender" | "traveler";
export type Agreement = {
  origin: City; destination: City; departure: string; arrival: string; deadline: string;
  grams: number; cm3: number; item: string; dimensionsMm: number[];
};
export type Proposal = Agreement & {
  matchId: string; role: Role; proposedAt: string; stale: boolean;
};
export type Activity = {
  id: string; role: Role; createdAt: string; text?: string;
  type: "confirmed" | "paymentStarted" | "paymentSucceeded" | "paymentFailed" |
    "pickupIssued" | "deliveryIssued" | "pickedUp" | "delivered" | "message" | "dispute" | "reply";
};
export type SandboxOrder = Agreement & {
  orderId: string; role: Role; createdAt: string;
  financial: "NOT_QUOTED" | "PAYMENT_PENDING" | "PAYMENT_FAILED" | "PAID";
  physical: "MATCHED" | "HANDED_OVER" | "DELIVERED";
  disputed: boolean; attemptId?: string; events: Activity[];
  provider?: "local" | "paypal";
};
export type SandboxView = {
  offers: { draftId: string; version: number }[];
  proposals: Proposal[]; orders: SandboxOrder[];
  candidates?: Candidate[]; proofCode?: string;
  paymentMode: "local" | "paypal" | "unconfigured";
  approvalUrl?: string;
};
export type SandboxCommand =
  | { action: "list" }
  | { action: "offer" | "search"; draftId: string; version: number }
  | { action: "propose"; draftId: string; version: number; tripId: string; tripVersion: number }
  | { action: "confirm"; matchId: string }
  | { action: "message" | "dispute" | "reply"; orderId: string; commandId: string; text: string }
  | { action: "startPayment"; orderId: string; commandId: string }
  | { action: "paypal"; orderId: string; attemptId: string }
  | { action: "simulate"; orderId: string; attemptId: string; result: "success" | "failed" }
  | { action: "issue"; orderId: string; stage: "pickup" | "delivery"; commandId: string }
  | { action: "redeem"; orderId: string; stage: "pickup" | "delivery"; code: string };
