import type { PoiFeed } from '../types/poi';

const feeds = [
  ['personalized', 'Dành cho bạn'],
  ['popular', 'Nổi bật'],
  ['nearby', 'Gần bạn'],
  ['favorites', 'Yêu thích'],
] as const;

interface Props {
  active: PoiFeed;
  /** Travelers get the feed; guests get it as an invitation to sign in. Other signed-in roles do not see it. */
  showPersonalized: boolean;
  onChange: (feed: PoiFeed) => void;
}

export function PoiDiscoveryBar({ active, showPersonalized, onChange }: Props) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#DCE2DD] sm:mt-4">
      <div
        role="group"
        aria-label="Danh sách khám phá"
        className="flex max-w-full flex-nowrap gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-7"
      >
        {feeds.map(([key, label]) => {
          if (key === 'personalized' && !showPersonalized) return null;
          const selected = active === key;
          return (
            <button
              type="button"
              key={key}
              aria-pressed={selected}
              onClick={() => onChange(key)}
              className={`min-h-11 shrink-0 cursor-pointer border-b-[3px] text-sm font-bold transition focus-visible:outline-offset-[-4px] sm:min-h-12 ${
                selected
                  ? 'border-[#006B5F] text-[#103B39]'
                  : 'border-transparent text-[#5B6E69] hover:text-[#006B5F]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
