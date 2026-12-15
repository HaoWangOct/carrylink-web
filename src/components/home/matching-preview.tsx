import { cities } from '@/content/geography';
import type { SearchValues } from '@/content/search-types';
import { useMock } from '@/mock/provider';
import { searchTrips, validSearch, type MockTrip } from '@/mock/marketplace';
import { flowCopy } from '@/content/flow-copy';
import { useLanguage } from '../language-provider';
import { SectionHeading } from '../ui/section-heading';
import { MatchReasons } from '../flows/match-reasons';
import { Button } from '../ui/button';
import { TravelerIdentity } from './trip-card';
export function MatchingPreview({ search, onRequest }: {
  search: SearchValues;
  onRequest: (trip: MockTrip) => void;
}) {
  const { lang, t } = useLanguage();
  const c = flowCopy(lang);
  const store = useMock();
  const matches = searchTrips(store.trips, search);
  return <section id="matching" aria-labelledby="matching-heading" className="section-space bg-surface">
    <div className="container-page">
      <SectionHeading id="matching-heading" eyebrow={t.home.matchingBadge} title={t.home.matchingTitle} className="mb-10" />
      <p className="mb-5 text-sm">{c.demo}</p>
      {!matches.length && <p role="status">{validSearch(search) ? c.empty : c.incomplete}</p>}
      <div className="space-y-3">{matches.slice(0, 3).map((trip, i) => <article key={trip.id} className="card flex flex-wrap items-center gap-5 p-5">
        <TravelerIdentity trip={trip} />
        <div className="flex-1">
          <p className="font-semibold">{cities[trip.from][lang]} → {cities[trip.to][lang]}</p>
          <p className="text-sm">{trip.date} · {trip.capacity} kg · {trip.volume} L</p>
          <MatchReasons trip={trip} criteria={search} />
        </div>
        {i === 0 && <span className="text-sm font-bold text-orange">{c.earliest}</span>}
        <Button onClick={() => onRequest(trip)}>{c.newRequest}</Button>
      </article>)}</div>
    </div>
  </section>;
}
