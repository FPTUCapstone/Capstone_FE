'use client';

import { CENTRAL_DESTINATIONS, type DestinationHighlight } from '@/data/landingData';

export interface EditorialJournalRailProps {
  activeCity: DestinationHighlight['id'];
  onSelectCity: (city: DestinationHighlight['id']) => void;
}

export function EditorialJournalRail({ activeCity, onSelectCity }: EditorialJournalRailProps) {
  function openGuide(city: DestinationHighlight['id']) {
    onSelectCity(city);
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('destinations')?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'start' });
  }

  return (
    <aside aria-label="Sổ tay điểm đến miền Trung" className="sticky top-20 hidden w-44 shrink-0 self-start pb-12 pt-16 2xl:block">
      <h2 className="mb-3 text-sm font-bold text-text-primary">Sổ tay điểm đến</h2>
      <div className="divide-y divide-border border-y border-border">
        {CENTRAL_DESTINATIONS.map((city) => (
          <button key={city.id} type="button" onClick={() => openGuide(city.id)} aria-label={`Xem sổ tay ${city.name}`}
            aria-pressed={activeCity === city.id}
            className="block w-full rounded-sm py-3 text-left text-text-secondary hover:text-primary focus-visible:outline-2 focus-visible:outline-primary aria-pressed:text-primary">
            <span className="block text-sm font-bold">{city.name}</span>
            <span className="mt-1 block text-xs leading-relaxed">{city.topPois.slice(0, 2).join(' · ')}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}
