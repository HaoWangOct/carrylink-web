'use client';

import { createContext, useContext, type ReactNode } from 'react';

// Only controls the UI. The route handler still checks every request.
const AccountMode = createContext(false);

export function LocalAccountDemo({ value, children }: { value: boolean; children: ReactNode }) {
  return <AccountMode value={value}>{children}</AccountMode>;
}

export function useLocalAccounts() {
  return useContext(AccountMode);
}
