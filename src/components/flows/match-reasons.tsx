import type { SearchValues } from '@/content/search-types';
import { flowCopy } from '@/content/flow-copy';
import type { MockRequest, MockTrip } from '@/mock/marketplace';
import { useLanguage } from '../language-provider';

export function MatchReasons({ trip, criteria }: {
  trip: MockTrip;
  criteria: SearchValues | MockRequest;
}) {
  const { lang } = useLanguage();
  const c = flowCopy(lang);
  return (
    <details className="my-3 text-sm text-body">
      <summary className="text-link">{c.why}</summary>
      <p className="mt-2">{c.reason}</p>
      <ul className="my-2 space-y-1">
        <li>{'deadline' in criteria
          ? `${c.arrival}: ${trip.arrival} ≤ ${criteria.deadline}`
          : `${c.departure}: ${trip.date} ≥ ${criteria.date}`}</li>
        <li>{c.weight}: {trip.capacity} ≥ {criteria.weight}</li>
        <li>{c.volume}: {trip.volume} ≥ {criteria.volume}</li>
      </ul>
      <p>{c.fit}</p>
    </details>
  );
}
