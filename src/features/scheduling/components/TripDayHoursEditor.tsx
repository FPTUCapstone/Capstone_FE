'use client';

import { useEffect, useRef, useState } from 'react';

import {
  addDaysToVietnamDate,
  formatTripDateSpanFromStart,
  formatTripDurationVi,
  validateTripDayWindow,
} from '../types/schedulingTypes';
import { QUICK_DEPARTURE_TIMES, QUICK_END_TIMES, TimeInputField } from './TimeInputField';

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
  const [openField, setOpenField] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openField) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpenField(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenField(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openField]);

  const dateSpan = formatTripDateSpanFromStart(startDate, dayCount);
  const rows = Array.from({ length: dayCount }, (_, index) => {
    const entry = dayHours[index] ?? { startTime: '08:00', endTime: '20:00' };
    const dateStr = addDaysToVietnamDate(startDate, index);
    const validation = validateTripDayWindow(entry.startTime, entry.endTime);
    return { index, dayNo: index + 1, dateStr, entry, validation };
  });

  return (
    <div ref={rootRef} className="mt-4 space-y-3">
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
                <TimeInputField
                  id={`trip-day-${dayNo}-start`}
                  label={`Giờ bắt đầu Ngày ${dayNo}`}
                  clockLabel={`Mở bảng chọn thời gian bắt đầu Ngày ${dayNo}`}
                  popoverLabel={`Bảng chọn giờ bắt đầu Ngày ${dayNo}`}
                  placeholder="08:00"
                  value={entry.startTime}
                  quickTimes={QUICK_DEPARTURE_TIMES}
                  disabled={disabled}
                  compact
                  align="left"
                  isOpen={openField === `${index}-start`}
                  onOpen={() => setOpenField(`${index}-start`)}
                  onClose={() => setOpenField(null)}
                  onChange={(next) => onChangeDay(index, { ...entry, startTime: next })}
                />
                <TimeInputField
                  id={`trip-day-${dayNo}-end`}
                  label={`Giờ kết thúc Ngày ${dayNo}`}
                  clockLabel={`Mở bảng chọn thời gian kết thúc Ngày ${dayNo}`}
                  popoverLabel={`Bảng chọn giờ kết thúc Ngày ${dayNo}`}
                  placeholder="20:00"
                  value={entry.endTime}
                  quickTimes={QUICK_END_TIMES}
                  disabled={disabled}
                  compact
                  isOpen={openField === `${index}-end`}
                  onOpen={() => setOpenField(`${index}-end`)}
                  onClose={() => setOpenField(null)}
                  onChange={(next) => onChangeDay(index, { ...entry, endTime: next })}
                />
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
