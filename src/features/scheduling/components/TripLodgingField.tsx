'use client';

import type { PickedPlace } from './PlacePickerDialog';

interface TripLodgingFieldProps {
  lodging: PickedPlace | null;
  returnToStart: boolean;
  disabled: boolean;
  error?: string;
  onOpenPicker: () => void;
  onClear: () => void;
}

export function TripLodgingField({
  lodging,
  returnToStart,
  disabled,
  error,
  onOpenPicker,
  onClear,
}: TripLodgingFieldProps) {
  const finalStopLabel = returnToStart ? 'Điểm xuất phát' : 'Điểm kết thúc';

  return (
    <div className="rounded-xl border border-[#DCE2DD] bg-[#FAF9F5] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="text-xs font-bold text-[#1C2928] sm:text-sm">Nơi ở (không bắt buộc)</p>
        </div>
        {lodging && (
          <button
            type="button"
            disabled={disabled}
            onClick={onClear}
            className="text-xs font-semibold text-[#5B6E69] underline-offset-2 transition hover:text-[#1C2928] hover:underline disabled:opacity-50"
          >
            Bỏ chọn
          </button>
        )}
      </div>

      <button
        id="trip-lodging-picker"
        type="button"
        disabled={disabled}
        onClick={onOpenPicker}
        className={`mt-2 flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition hover:border-[#174B4A] disabled:cursor-not-allowed disabled:opacity-60 ${
          lodging
            ? 'border-[#B96D4C] bg-[#FDF2EC]'
            : 'border-[#DCE2DD] bg-white'
        }`}
      >
        <span
          data-testid="trip-lodging-label"
          className={`truncate ${lodging ? 'font-semibold text-[#1C2928]' : 'text-[#5B6E69]'}`}
        >
          {lodging ? lodging.label : 'Chưa chọn nơi ở (khách sạn / homestay)'}
        </span>
        <span className="shrink-0 text-xs font-bold text-[#174B4A]">
          {lodging ? 'Đổi' : 'Chọn nơi ở'}
        </span>
      </button>

      <p className="mt-2 text-[11px] leading-relaxed text-[#5B6E69]">
        {lodging
          ? `Ngày 1: Xuất phát → Nơi ở · Ngày giữa: Nơi ở ↔ Nơi ở · Ngày cuối: Nơi ở → ${finalStopLabel}.`
          : returnToStart
            ? 'Mọi ngày đi và về điểm xuất phát.'
            : 'Mọi ngày đi và về điểm xuất phát (ngày cuối về điểm kết thúc nếu có).'}
      </p>

      {error && <p className="mt-1.5 text-xs text-[#E02D4D]">{error}</p>}
    </div>
  );
}
