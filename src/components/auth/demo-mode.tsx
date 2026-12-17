'use client';

import { createContext, useContext, type ReactNode } from 'react';

// Only controls the UI. The route handler still checks every request.
type Mode = "demo" | "supabase" | "disabled";
const AccountMode = createContext<Mode>("disabled");

export function LocalAccountDemo({ value, children }: { value: Mode; children: ReactNode }) {
  return <AccountMode value={value}>{children}</AccountMode>;
}

export function useLocalAccounts() {
  return useContext(AccountMode) === "demo";
}

export function usePrivateAccounts() {
  return useContext(AccountMode) === "supabase";
}
