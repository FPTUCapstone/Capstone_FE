'use client';

import { useId, useRef, useState } from 'react';

interface PoiPaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

type RailSlot = number | 'ellipsis' | 'editable';

function buildRailSlots(page: number, totalPages: number): {
  slots: RailSlot[];
  defaultSlotPage: number;
  isActiveSlot: boolean;
} {
  if (totalPages <= 6) {
    return {
      slots: Array.from({ length: totalPages }, (_, index) => index + 1),
      defaultSlotPage: page,
      isActiveSlot: false,
    };
  }

  if (page <= 2) {
    return {
      slots: [1, 2, 'ellipsis', 'editable', 'ellipsis', totalPages],
      defaultSlotPage: Math.min(4, totalPages - 1),
      isActiveSlot: false,
    };
  }

  if (page >= totalPages - 1) {
    return {
      slots: [1, 'ellipsis', 'editable', 'ellipsis', totalPages - 1, totalPages],
      defaultSlotPage: Math.max(2, totalPages - 3),
      isActiveSlot: false,
    };
  }

  const slots: RailSlot[] = [1];
  if (page > 3) slots.push('ellipsis');
  slots.push(page - 1);
  slots.push('editable');
  slots.push(page + 1);
  if (page < totalPages - 2) slots.push('ellipsis');
  slots.push(totalPages);

  return {
    slots,
    defaultSlotPage: page,
    isActiveSlot: true,
  };
}

export function PoiPagination({ page, totalPages, onPageChange }: PoiPaginationProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  if (totalPages <= 1) return null;

  const { slots, defaultSlotPage, isActiveSlot } = buildRailSlots(page, totalPages);
  const inputValue = draft ?? String(defaultSlotPage);

  return (
    <nav aria-label="Phân trang địa điểm" className="w-full">
      <div className="flex items-center justify-center gap-1 sm:gap-1.5">
        <button
          type="button"
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#DCE2DD] bg-white text-[#174B4A] transition hover:border-[#174B4A]/45 hover:bg-[#E8F0EA] disabled:cursor-not-allowed disabled:opacity-35"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="m12 5-5 5 5 5" />
          </svg>
          <span className="sr-only">Trước</span>
        </button>

        {slots.map((slot, index) => {
          if (slot === 'ellipsis') {
            return (
              <span
                key={`ellipsis-${index}`}
                className="select-none px-1 text-xs font-semibold text-[#94A59F]"
                aria-hidden="true"
              >
                …
              </span>
            );
          }

          if (slot === 'editable') {
            return (
              <form
                key="editable-page"
                className="inline-flex shrink-0"
                onSubmit={(event) => {
                  event.preventDefault();
                  const raw = inputValue.trim();
                  const target = Number(raw);
                  if (!/^\d+$/.test(raw) || !Number.isInteger(target) || target < 1 || target > totalPages) {
                    setInvalid(true);
                    return;
                  }
                  setInvalid(false);
                  setDraft(null);
                  inputRef.current?.blur();
                  if (target !== page) onPageChange(target);
                }}
              >
                <input
                  ref={inputRef}
                  id={inputId}
                  type="text"
                  inputMode="numeric"
                  aria-label="Đến trang"
                  aria-current={isActiveSlot ? 'page' : undefined}
                  aria-invalid={invalid}
                  aria-describedby={invalid ? `${inputId}-error` : undefined}
                  title={`Nhấn để xóa và nhập số trang (1–${totalPages}), rồi nhấn Enter`}
                  value={inputValue}
                  onFocus={(event) => {
                    setDraft(String(defaultSlotPage));
                    event.currentTarget.select();
                  }}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    setInvalid(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      setDraft(null);
                      setInvalid(false);
                      event.currentTarget.blur();
                    }
                  }}
                  onBlur={() => {
                    if (!invalid) setDraft(null);
                  }}
                  className={
                    isActiveSlot
                      ? 'h-9 w-11 rounded-full border border-[#103B39] bg-[#103B39] text-center text-xs font-bold text-white tabular-nums shadow-xs outline-none transition focus:w-12 focus:bg-white focus:text-[#103B39] focus:ring-2 focus:ring-[#174B4A]/25'
                      : 'h-9 w-11 rounded-full border border-dashed border-[#B7C7BF] bg-[#F7F5EF] text-center text-xs font-bold text-[#174B4A] tabular-nums outline-none transition hover:border-[#174B4A] hover:bg-white focus:w-12 focus:border-solid focus:border-[#174B4A] focus:bg-white focus:ring-2 focus:ring-[#174B4A]/20'
                  }
                />
              </form>
            );
          }

          return (
            <button
              key={slot}
              type="button"
              aria-current={slot === page ? 'page' : undefined}
              className={`inline-flex h-9 min-w-9 shrink-0 cursor-pointer items-center justify-center rounded-full px-2 text-xs tabular-nums transition ${
                slot === page
                  ? 'bg-[#103B39] font-bold text-white shadow-xs'
                  : 'font-semibold text-[#4A5D58] hover:bg-[#E8F0EA] hover:text-[#103B39]'
              }`}
              onClick={() => onPageChange(slot)}
            >
              {slot}
            </button>
          );
        })}

        <button
          type="button"
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#DCE2DD] bg-white text-[#174B4A] transition hover:border-[#174B4A]/45 hover:bg-[#E8F0EA] disabled:cursor-not-allowed disabled:opacity-35"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          <span className="sr-only">Sau</span>
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="m8 5 5 5-5 5" />
          </svg>
        </button>
      </div>

      {invalid ? (
        <p id={`${inputId}-error`} role="alert" className="mt-2 text-center text-xs font-medium text-rose-700">
          Nhập số từ 1 đến {totalPages}.
        </p>
      ) : null}
    </nav>
  );
}
