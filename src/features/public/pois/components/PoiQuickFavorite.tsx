'use client';

import type { PoiFavorites } from './usePoiFavorites';

interface PoiQuickFavoriteProps {
  id: number;
  favorites: PoiFavorites;
  variant?: 'overlay' | 'surface';
}

export function PoiQuickFavorite({ id, favorites, variant = 'overlay' }: PoiQuickFavoriteProps) {
  const active = favorites.isFavorite(id);
  const style = variant === 'surface'
    ? active
      ? 'border border-rose-200 bg-rose-50 text-rose-500 hover:bg-rose-100/70'
      : 'border border-[#DCE2DD] bg-white text-[#5B6E69] hover:border-rose-200 hover:bg-rose-50/60 hover:text-rose-500'
    : active
      ? 'bg-white/95 text-rose-500 shadow-xs ring-1 ring-black/5 hover:bg-white'
      : 'bg-[#103B39]/35 text-white ring-1 ring-white/30 backdrop-blur-xs hover:bg-[#103B39]/55';

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? 'Bỏ yêu thích' : 'Yêu thích'}
      onClick={(event) => {
        event.stopPropagation();
        favorites.toggleFavorite(id);
      }}
      className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-all duration-200 active:scale-90 focus-visible:ring-2 focus-visible:ring-brand-teal ${style}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-[18px] w-[18px]"
        fill={active ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 20.3c-.3 0-.6-.1-.8-.3C6.8 16.4 3.5 13.4 3.5 9.5 3.5 6.8 5.6 4.8 8.2 4.8c1.5 0 2.9.7 3.8 1.9.9-1.2 2.3-1.9 3.8-1.9 2.6 0 4.7 2 4.7 4.7 0 3.9-3.3 6.9-7.7 10.5-.2.2-.5.3-.8.3Z" />
      </svg>
    </button>
  );
}
