'use client';

import type { RefObject } from 'react';

import { completeTime, formatTimeTyping } from '../utils/timeInput';

export const QUICK_DEPARTURE_TIMES = [
  '06:00',
  '07:00',
  '07:30',
  '08:00',
  '08:30',
  '09:00',
  '10:00',
  '13:30',
  '15:00',
  '17:00',
  '19:00',
  '20:00',
] as const;
export const QUICK_END_TIMES = [
  '11:30',
  '12:00',
  '15:00',
  '16:00',
  '17:00',
  '17:30',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '21:30',
  '22:00',
] as const;

const TIME_24H_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const HOURS_24 = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'));
const MINUTE_STEPS = ['00', '15', '30', '45'] as const;

interface TimeInputFieldProps {
  containerRef?: RefObject<HTMLDivElement | null>;
  id: string;
  label: string;
  placeholder: string;
  popoverLabel: string;
  value: string;
  isOpen: boolean;
  quickTimes: readonly string[];
  error?: string;
  disabled?: boolean;
  /** Name of the clock button; it must not repeat the field label, or a label lookup finds two controls. */
  clockLabel?: string;
  /** Smaller label for the day rows of a multi-day trip. */
  compact?: boolean;
  /** Which edge of the field the picker lines up with; the right field of a pair opens towards the left. */
  align?: 'left' | 'right';
  onOpen: () => void;
  onClose: () => void;
  onChange: (nextTime: string) => void;
}

export function TimeInputField({
  containerRef,
  id,
  label,
  placeholder,
  popoverLabel,
  value,
  isOpen,
  quickTimes,
  error,
  disabled = false,
  clockLabel = 'Mở bảng chọn thời gian',
  compact = false,
  align = 'right',
  onOpen,
  onClose,
  onChange,
}: TimeInputFieldProps) {
  const isValid = TIME_24H_PATTERN.test(value);
  const [selectedHour, selectedMinute] = isValid ? value.split(':') : placeholder.split(':');
  const minuteOptions = MINUTE_STEPS.includes(selectedMinute as (typeof MINUTE_STEPS)[number])
    ? MINUTE_STEPS
    : ([...MINUTE_STEPS, selectedMinute].sort() as string[]);

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={id}
        className={
          compact
            ? 'mb-1 block text-[11px] font-semibold text-[#5B6E69]'
            : 'mb-1.5 block text-xs font-bold text-[#1C2928]'
        }
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          maxLength={5}
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          disabled={disabled}
          onClick={onOpen}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onChange(formatTimeTyping(e.target.value))}
          onBlur={() => {
            const completed = completeTime(value);
            if (completed !== value) onChange(completed);
          }}
          className={`w-full rounded-xl border pr-10 text-sm text-[#1C2928] transition focus:outline-hidden focus:ring-2 disabled:opacity-60 ${
            compact ? 'px-3 py-1.5' : 'px-3.5 py-2.5'
          } ${
            error
              ? 'border-[#E02D4D] bg-[#FDECEF]/40 focus:border-[#E02D4D] focus:ring-[#E02D4D]/20'
              : isOpen
                ? 'border-[#174B4A] bg-white ring-2 ring-[#174B4A]/20'
                : 'border-[#DCE2DD] bg-white focus:border-[#174B4A] focus:ring-[#174B4A]/20'
          }`}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={clockLabel}
          aria-expanded={isOpen}
          onClick={isOpen ? onClose : onOpen}
          className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-[#174B4A] transition hover:bg-[#E8F0EA] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
        </button>
      </div>

      {isOpen && (
        <div
          role="region"
          aria-label={popoverLabel}
          className={`absolute z-30 mt-2 w-full min-w-[272px] rounded-2xl border border-[#DCE2DD] bg-white p-3.5 shadow-xl ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-bold text-[#1C2928]">Chọn giờ &amp; phút (24h)</span>
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-semibold text-[#5B6E69] hover:text-[#1C2928]"
            >
              Đóng
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="mb-1 block text-[11px] font-medium text-[#5B6E69]">Giờ</span>
              <select
                aria-label="Chọn giờ"
                value={selectedHour}
                onChange={(e) => onChange(`${e.target.value}:${selectedMinute}`)}
                className="w-full rounded-xl border border-[#DCE2DD] bg-white px-2.5 py-2 text-sm font-semibold text-[#1C2928] focus:border-[#174B4A] focus:outline-none"
              >
                {HOURS_24.map((hour) => (
                  <option key={hour} value={hour}>
                    {hour} giờ
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="mb-1 block text-[11px] font-medium text-[#5B6E69]">Phút</span>
              <select
                aria-label="Chọn phút"
                value={selectedMinute}
                onChange={(e) => onChange(`${selectedHour}:${e.target.value}`)}
                className="w-full rounded-xl border border-[#DCE2DD] bg-white px-2.5 py-2 text-sm font-semibold text-[#1C2928] focus:border-[#174B4A] focus:outline-none"
              >
                {minuteOptions.map((minute) => (
                  <option key={minute} value={minute}>
                    {minute} phút
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 border-t border-[#DCE2DD]/60 pt-2.5">
            <span className="mb-1.5 block text-[11px] font-medium text-[#5B6E69]">
              Khung giờ phổ biến
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {quickTimes.map((presetTime) => {
                const active = value === presetTime;
                return (
                  <button
                    key={presetTime}
                    type="button"
                    onClick={() => {
                      onChange(presetTime);
                      onClose();
                    }}
                    className={`rounded-lg border py-1.5 text-center text-xs font-semibold transition ${
                      active
                        ? 'border-[#174B4A] bg-[#174B4A] text-white'
                        : 'border-[#DCE2DD] bg-[#F7F5EF]/60 text-[#1C2928] hover:border-[#174B4A]'
                    }`}
                  >
                    {presetTime}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {error && <p className="mt-1 text-xs text-[#E02D4D]">{error}</p>}
    </div>
  );
}
