import type { PoiCityOption } from '../types/poi';

const countFormatter = new Intl.NumberFormat('vi-VN');

interface PoiCityTabsProps {
  cities: PoiCityOption[];
  /** The selected city name; null selects every city. */
  selected: string | null;
  onSelect: (city: string | null) => void;
}

const tabClass = (active: boolean) =>
  `inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition ${
    active
      ? 'border-[#174B4A] bg-[#174B4A] text-white shadow-xs'
      : 'border-[#E2E7E3] bg-[#F7F5EF] text-[#4A5D58] hover:border-[#174B4A]/40 hover:bg-[#E8F0EA] hover:text-[#103B39]'
  }`;

/** City filter for Explore (UC-12 "Selected area"): "Tất cả" plus one tab per city that has places. */
export function PoiCityTabs({ cities, selected, onSelect }: PoiCityTabsProps) {
  return (
    <div role="group" aria-label="Thành phố" className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => onSelect(null)}
        aria-pressed={selected === null}
        className={tabClass(selected === null)}
      >
        Tất cả
      </button>
      {cities.length > 4 && (
        <label className="min-w-0">
          <span className="sr-only">Tìm thành phố</span>
          <input type="search" list="poi-destinations" placeholder={selected ?? 'Tìm thành phố…'}
            className="min-h-10 w-44 rounded-lg border border-[#DCE2DD] px-3 text-sm"
            onChange={event => {
              const city = cities.find(item => item.city.toLowerCase() === event.target.value.trim().toLowerCase());
              if (city) { onSelect(city.city); event.target.value = ''; }
            }} />
          <datalist id="poi-destinations">
            {cities.map(item => <option value={item.city} key={item.city}>{countFormatter.format(item.poiCount)}</option>)}
          </datalist>
        </label>
      )}
      {cities.slice(0, cities.length > 4 ? 3 : 4).map((option) => {
        const active = selected === option.city;
        return (
          <button
            key={option.city}
            type="button"
            onClick={() => onSelect(option.city)}
            aria-pressed={active}
            className={tabClass(active)}
          >
            <span>{option.city}</span>
            <span
              aria-hidden="true"
              className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${
                active ? 'bg-white/20 text-white' : 'bg-white text-[#5B6E69]'
              }`}
            >
              {countFormatter.format(option.poiCount)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
