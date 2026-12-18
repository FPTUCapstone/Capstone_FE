'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

export interface CompareColumn {
  id: string;
  title: string;
  subtitle?: string;
}

export interface CompareRow {
  label: string;
  /** One cell per column, in column order. */
  values: ReactNode[];
  /** Columns whose value is the lowest of the row; they get the "Rẻ nhất" mark. */
  bestIndexes?: number[];
}

interface PriceCompareDialogProps {
  title: string;
  columns: CompareColumn[];
  rows: CompareRow[];
  /** What the comparison is based on, shown under the table. */
  note?: string;
  onClose: () => void;
}

/** Side-by-side comparison of the chosen items. Compares inside TripMate only, never against outside prices. */
export function PriceCompareDialog({ title, columns, rows, note, onClose }: PriceCompareDialogProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="text-xl font-black text-[#1C2928]">{title}</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng so sánh"
            className="min-h-10 min-w-10 cursor-pointer rounded-xl border border-[#DCE2DD] text-lg font-bold text-[#4A5D58] hover:bg-[#F7F5EF]"
          >
            ×
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-left text-sm">
            <thead>
              <tr>
                <th scope="col" className="w-36 p-2 align-bottom text-xs font-bold uppercase tracking-wide text-[#5B6E69]">
                  <span className="sr-only">Tiêu chí</span>
                </th>
                {columns.map((column) => (
                  <th key={column.id} scope="col" className="p-2 align-bottom">
                    <span className="block text-sm font-black text-[#1C2928]">{column.title}</span>
                    {column.subtitle ? (
                      <span className="block text-xs font-semibold text-[#5B6E69]">{column.subtitle}</span>
                    ) : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-t border-[#ECEEEB]">
                  <th scope="row" className="p-2 text-xs font-bold text-[#5B6E69]">{row.label}</th>
                  {row.values.map((value, index) => {
                    const best = row.bestIndexes?.includes(index) ?? false;
                    return (
                      <td
                        key={columns[index]?.id ?? index}
                        data-best={best ? 'true' : undefined}
                        className={`p-2 align-top font-semibold ${best ? 'bg-[#E8F0EA] text-[#103B39]' : 'text-[#1C2928]'}`}
                      >
                        {value}
                        {best ? (
                          <span className="ml-1.5 inline-block rounded-md bg-[#174B4A] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                            Rẻ nhất
                          </span>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {note ? <p className="mt-3 text-xs text-[#5B6E69]">{note}</p> : null}
      </div>
    </div>
  );
}
