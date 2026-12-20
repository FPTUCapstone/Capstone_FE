'use client';

import { MAX_COMPARE, MIN_COMPARE } from './compareHelpers';

interface PriceCompareTrayProps {
  count: number;
  max?: number;
  /** "tours" / "báo giá": what is being compared, for the label. */
  noun: string;
  onOpen: () => void;
  onClear: () => void;
}

/** Sticky bar that shows how many items are chosen for comparison; hidden while none is chosen. */
export function PriceCompareTray({ count, max = MAX_COMPARE, noun, onOpen, onClear }: PriceCompareTrayProps) {
  if (count === 0) return null;
  const ready = count >= MIN_COMPARE;

  return (
    <div
      data-compare-tray=""
      role="region"
      aria-label="So sánh giá"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#DCE2DD] bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(16,59,57,.10)] backdrop-blur-sm"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm font-bold text-[#1C2928]">
          Đã chọn {count}/{max} {noun} để so sánh
          {ready ? '' : ` · chọn ít nhất ${MIN_COMPARE}`}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClear}
            className="min-h-10 cursor-pointer rounded-xl border border-[#DCE2DD] bg-white px-3.5 text-sm font-bold text-[#4A5D58] transition hover:bg-[#F7F5EF]"
          >
            Bỏ chọn
          </button>
          <button
            type="button"
            onClick={onOpen}
            disabled={!ready}
            className="min-h-10 cursor-pointer rounded-xl bg-[#174B4A] px-4 text-sm font-bold text-white transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-50"
          >
            So sánh
          </button>
        </div>
      </div>
    </div>
  );
}
