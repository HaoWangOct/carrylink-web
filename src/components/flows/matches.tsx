'use client';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useMock } from '@/mock/provider';
import {
  compatible, readSearch, requestHref, searchTrips, searchQuery,
  type MockRequest, type MockTrip,
} from '@/mock/marketplace';
import { flowCopy } from '@/content/flow-copy';
import { useLanguage } from '../language-provider';
import { FlowShell, Missing } from './shell';
import { Summary } from './summary';
import { ExistingRequestOrder } from './order';
import { MatchReasons } from './match-reasons';

export function Matches() {
  const store = useMock(), p = useSearchParams(), router = useRouter();
  const c = flowCopy(useLanguage().lang);
  const request = store.requests.find(r => r.id === p.get('request'));
  const trip = store.trips.find(t => t.id === p.get('trip'));
  if ((p.has('request') && !request) || (p.has('trip') && !trip) || (request && trip)) return <Missing />;

  const existingOrder = request && store.orders.find(o => o.request.id === request.id);
  if (existingOrder) return <ExistingRequestOrder order={existingOrder} />;

  const search = readSearch(p, store.emptyDraft.date);
  const browse = !trip && !request && p.get('view') === 'all';
  const byCapacity = p.get('sort') === 'capacity';
  const candidates: { trip: MockTrip; request?: MockRequest }[] = [];
  if (trip) {
    for (const candidate of store.requests) {
      if (compatible(trip, candidate) && !store.orders.some(o => o.request.id === candidate.id)) {
        candidates.push({ trip, request: candidate });
      }
    }
    candidates.sort((a, b) => a.request!.id.localeCompare(b.request!.id));
  } else {
    const trips = request ? store.trips.filter(t => compatible(t, request))
      : browse ? store.trips.filter(t => t.status === 'published')
      : searchTrips(store.trips, search);
    trips.sort((a, b) => (byCapacity ? b.capacity - a.capacity : a.date.localeCompare(b.date))
      || a.id.localeCompare(b.id));
    for (const candidate of trips) candidates.push({ trip: candidate, request });
  }

  return (
    <FlowShell title={browse ? c.allTrips : c.matches}>
      {request && p.has('submitted') && <p role="status" className="mb-5 rounded-xl bg-peach p-4">{c.submitted}</p>}
      {(request || trip) && <Summary request={request} trip={trip} />}
      <div className="my-6 flex flex-wrap items-center gap-4">
        <Link href={request || trip ? '/dashboard' : `/?${searchQuery(search)}#route-search`} className="text-link">
          {request || trip ? c.back : c.search}
        </Link>
        {request?.userId === 'you' && <Link className="text-link" href={`/requests/new?edit=${request.id}`}>{c.editRequest}</Link>}
        {!trip && <>
          <label htmlFor="sort">{c.sort}</label>
          <select id="sort" className="field w-auto max-w-full" value={byCapacity ? 'capacity' : 'date'} onChange={e => {
            const next = new URLSearchParams(p);
            next.set('sort', e.target.value);
            router.replace(`/matches?${next}`, { scroll: false });
          }}>
            <option value="date">{c.earliest}</option>
            <option value="capacity">{c.capacity}</option>
          </select>
        </>}
      </div>
      <p className="mb-5 text-sm text-body">{c.fit}</p>
      {!candidates.length && <p role="status" className="card p-8">{browse ? c.noRecords : c.empty}</p>}
      <div className="space-y-5">
        {candidates.map((candidate, i) => {
          const { trip: listed, request: parcel } = candidate;
          const href = parcel ? `/orders/review?trip=${listed.id}&request=${parcel.id}` : requestHref(listed, search);
          const action = parcel ? c.select : listed.userId === 'you' ? c.dashboard : c.newRequest;
          return (
            <article key={`${listed.id}:${parcel?.id || ''}`} className="card space-y-4 p-5">
              {!trip && !browse && i === 0 && <p className="eyebrow">{byCapacity ? c.capacity : c.earliest}</p>}
              <Summary trip={trip ? undefined : listed} request={trip ? parcel : undefined} />
              {!browse && <MatchReasons trip={listed} criteria={parcel || search} />}
              <Link className="inline-block rounded-xl bg-orange px-5 py-3 text-sm font-bold text-white" href={href}>{action}</Link>
            </article>
          );
        })}
      </div>
    </FlowShell>
  );
}
