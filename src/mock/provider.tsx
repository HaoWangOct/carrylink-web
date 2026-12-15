'use client';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { createDemoData, type MockTrip, type MockOrder } from './marketplace';
export interface Draft {
  from: MockTrip['from'];
  to: MockTrip['to'];
  date: string;
  arrival: string;
  weight: string;
  volume: string;
  item: string;
  area: string;
  length: string;
  width: string;
  height: string;
}
function useStore(today: string) {
  // Keep the same fixtures through client navigation, even across UTC midnight.
  const [initial] = useState(() => createDemoData(today));
  const emptyDraft: Draft = {
    from: 'munich', to: 'shanghai', date: initial.firstDate, arrival: initial.deadline,
    weight: '', volume: '', item: '', area: '', length: '', width: '', height: '',
  };
  const [trips, setTrips] = useState(initial.trips), [requests, setRequests] = useState(initial.requests), [orders, setOrders] = useState<MockOrder[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  return { emptyDraft, trips, setTrips, requests, setRequests, orders, setOrders, drafts, setDrafts };
}
const Context = createContext<ReturnType<typeof useStore> | null>(null);
export function MockProvider({ today, children }: {
  today: string;
  children: ReactNode;
}) { const store = useStore(today); return <Context.Provider value={store}>{children}</Context.Provider>; }
export function useMock() {
  const store = useContext(Context); if (!store)
    throw new Error('Missing mock provider'); return store;
}
