'use client';

import {
  addDaysToVietnamDate,
  formatTripDateSpanFromStart,
  formatTripDurationVi,
  validateTripDayWindow,
} from '../types/schedulingTypes';

export interface TripDayHoursEntry {
  startTime: string;
  endTime: string;
}

interface TripDayHoursEditorProps {
  startDate: string;
  dayCount: number;
  dayHours: TripDayHoursEntry[];
  dayErrors?: Record<number, string>;
  disabled?: boolean;
  onChangeDay: (dayIndex: number, next: TripDayHoursEntry) => void;
  onApplyDay1ToAll: () => void;
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : isoDate;
}

export function TripDayHoursEditor({
  startDate,
  dayCount,
  dayHours,
  dayErrors = {},
  disabled = false,
  onChangeDay,
  onApplyDay1ToAll,
}: TripDayHoursEditorProps) {
  const dateSpan = formatTripDateSpanFromStart(startDate, dayCount);
  const rows = Array.from({ length: dayCount }, (_, index) => {
    const entry = dayHours[index] ?? { startTime: '08:00', endTime: '20:00' };
    const dateStr = addDaysToVietnamDate(startDate, index);
    const validation = validateTripDayWindow(entry.startTime, entry.endTime);
    return { index, dayNo: index + 1, dateStr, entry, validation };
  });

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-[#1C2928]">Khung giờ từng ngày</p>
          {dateSpan && (
            <p className="text-[11px] font-medium text-[#5B6E69]">
              Ngày 1 – Ngày {dayCount}: {dateSpan}
            </p>
          )}
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={onApplyDay1ToAll}
          className="rounded-full border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-1 text-[11px] font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Áp dụng giờ Ngày 1 cho tất cả các ngày
        </button>
      </div>

      <div className="space-y-2.5">
        {rows.map(({ index, dayNo, dateStr, entry, validation }) => {
          const errorMessage = dayErrors[index] || validation.error;
          return (
            <div
              key={dayNo}
              className={`rounded-xl border p-3 ${
                errorMessage
                  ? 'border-[#E02D4D]/60 bg-[#FDECEF]/30'
                  : 'border-[#DCE2DD] bg-[#FAF9F5]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1C2928]">
                  Ngày {dayNo}
                  {dateStr && (
                    <span className="ml-1.5 font-medium text-[#5B6E69]">
                      ({formatShortDate(dateStr)})
                    </span>
                  )}
                </span>
                {validation.minutes !== null ? (
                  <span className="rounded-full bg-[#E8F0EA] px-2.5 py-0.5 text-[11px] font-bold text-[#174B4A]">
                    {formatTripDurationVi(validation.minutes)}
                  </span>
                ) : (
                  <span className="rounded-full bg-[#FDECEF] px-2.5 py-0.5 text-[11px] font-semibold text-[#E02D4D]">
                    Chưa hợp lệ
                  </span>
                )}
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor={`trip-day-${dayNo}-start`}
                    className="mb-1 block text-[11px] font-semibold text-[#5B6E69]"
                  >
                    Giờ bắt đầu Ngày {dayNo}
                  </label>
                  <input
                    id={`trip-day-${dayNo}-start`}
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    placeholder="08:00"
                    disabled={disabled}
                    value={entry.startTime}
                    onChange={(e) =>
                      onChangeDay(index, { ...entry, startTime: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#DCE2DD] bg-white px-3 py-1.5 text-sm text-[#1C2928] focus:border-[#174B4A] focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`trip-day-${dayNo}-end`}
                    className="mb-1 block text-[11px] font-semibold text-[#5B6E69]"
                  >
                    Giờ kết thúc Ngày {dayNo}
                  </label>
                  <input
                    id={`trip-day-${dayNo}-end`}
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    placeholder="20:00"
                    disabled={disabled}
                    value={entry.endTime}
                    onChange={(e) =>
                      onChangeDay(index, { ...entry, endTime: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#DCE2DD] bg-white px-3 py-1.5 text-sm text-[#1C2928] focus:border-[#174B4A] focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20 disabled:opacity-60"
                  />
                </div>
              </div>

              {errorMessage && (
                <p className="mt-1.5 text-xs text-[#E02D4D]">{errorMessage}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
