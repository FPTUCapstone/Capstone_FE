'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getTourCategoryLabel } from '@/features/public/tours/utils/tourCategoryLabels';
import { getCancellationPolicyDisplay } from '../utils/cancellationPolicyLabels';
import type { ApiCategory, ApiDestination, ApiPoi, ApiPolicy } from '../services/operatorTourApi';
import type { TourTransportMode } from '../types/tourLifecycle';

const MAX_DESTINATIONS = 10;

interface DestinationCheckboxesProps {
  options: ApiDestination[];
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  disabled?: boolean;
  hasError?: boolean;
  /** Id of the visible label element that names this group. */
  labelId: string;
}

/** Destinations are chosen from the server catalogue; the order of selection is the display order. */
export function DestinationCheckboxes({
  options,
  selectedIds,
  onChange,
  disabled = false,
  hasError = false,
  labelId,
}: DestinationCheckboxesProps) {
  const [query, setQuery] = useState('');
  const visibleOptions = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('vi-VN');
    return normalized ? options.filter((option) => option.name.toLocaleLowerCase('vi-VN').includes(normalized)) : options;
  }, [options, query]);
  const toggle = (id: number) => {
    if (selectedIds.includes(id)) onChange(selectedIds.filter((value) => value !== id));
    else if (selectedIds.length < MAX_DESTINATIONS) onChange([...selectedIds, id]);
  };

  return (
    <fieldset
      id="field-destination"
      aria-labelledby={labelId}
      disabled={disabled}
      className={`mt-1.5 flex max-h-32 flex-wrap gap-2 overflow-y-auto rounded-xl border p-2 ${
        hasError ? 'border-rose-400' : 'border-slate-300'
      }`}
    >
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Nhập để tìm điểm đến"
        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
      />
      {options.length === 0 && <span className="p-1 text-xs text-slate-500">Chưa có danh mục điểm đến.</span>}
      {options.length > 0 && visibleOptions.length === 0 && <span className="p-1 text-xs text-slate-500">Không tìm thấy điểm đến phù hợp.</span>}
      {visibleOptions.map((option) => (
        <label
          key={option.destinationId}
          className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-50 px-2 py-1 text-xs text-slate-800"
        >
          <input
            type="checkbox"
            checked={selectedIds.includes(option.destinationId)}
            onChange={() => toggle(option.destinationId)}
          />
          {option.name}
        </label>
      ))}
    </fieldset>
  );
}

export const TOUR_TRANSPORT_OPTIONS: readonly { value: TourTransportMode; label: string }[] = [
  { value: 'Walking', label: 'Đi bộ' },
  { value: 'Motorbike', label: 'Xe máy' },
  { value: 'Car', label: 'Ô tô / Xe du lịch' },
  { value: 'PublicTransit', label: 'Phương tiện công cộng' },
];

export function TourTransportModeSelect({
  id,
  value,
  onChange,
  placeholderLabel = 'Chưa chọn phương tiện',
  ariaLabel = 'Phương tiện di chuyển',
  disabled = false,
}: {
  id?: string;
  value: TourTransportMode | null | undefined;
  onChange: (value: TourTransportMode | null) => void;
  placeholderLabel?: string;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    <select
      id={id}
      aria-label={ariaLabel}
      disabled={disabled}
      value={value ?? ''}
      onChange={(event) => {
        const next = event.target.value as TourTransportMode | '';
        onChange(next === '' ? null : next);
      }}
      className="h-10 min-w-36 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 disabled:bg-slate-50"
    >
      <option value="">{placeholderLabel}</option>
      {TOUR_TRANSPORT_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export const TRANSPORT_OPTIONS = [
  'Đi bộ', 'Xe đạp', 'Xe máy', 'Ô tô', 'Taxi', 'Xe du lịch', 'Xe buýt',
  'Tàu hỏa', 'Tàu điện', 'Thuyền / ca nô', 'Cáp treo', 'Máy bay', 'Khác',
] as const;

export function TransportSelect({ value, onChange, disabled = false }: { value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const values = TRANSPORT_OPTIONS.includes(value as typeof TRANSPORT_OPTIONS[number]) ? TRANSPORT_OPTIONS : [value, ...TRANSPORT_OPTIONS];
  return (
    <select aria-label="Phương tiện di chuyển" disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)} className="h-10 min-w-32 w-full rounded-lg border border-slate-300 px-2.5 text-xs">
      {values.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  );
}

interface PoiSelectProps {
  options: ApiPoi[];
  value: number | string | undefined;
  currentName?: string;
  onChange: (poi: { id: number; name: string } | null) => void;
  onSearch?: (query: string) => Promise<ApiPoi[]>;
  disabled?: boolean;
}

export function PoiSelect({ options, value, currentName, onChange, onSearch, disabled = false }: PoiSelectProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = React.useId();
  const [open, setOpen] = useState(false);
  const [draftQuery, setDraftQuery] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [remoteOptions, setRemoteOptions] = useState<ApiPoi[]>([]);
  const [settledQuery, setSettledQuery] = useState('');

  const allOptions = useMemo(() => {
    if (remoteOptions.length === 0) return options;
    const seen = new Set(options.map((poi) => poi.id));
    const merged = [...options];
    for (const poi of remoteOptions) {
      if (!seen.has(poi.id)) {
        seen.add(poi.id);
        merged.push(poi);
      }
    }
    return merged;
  }, [options, remoteOptions]);

  const current = value === undefined || value === '' ? undefined : Number(value);
  const selectedPoi = current !== undefined ? allOptions.find((poi) => poi.id === current) : undefined;
  const selectedLabel = selectedPoi
    ? `${selectedPoi.name}${selectedPoi.address ? ` — ${selectedPoi.address}` : ''}`
    : current !== undefined
      ? currentName || `POI #${current}`
      : '';

  const trimmedDraft = (draftQuery ?? '').trim();
  const searchText = trimmedDraft.toLocaleLowerCase('vi-VN');
  const searching = Boolean(open && onSearch && trimmedDraft.length > 0 && settledQuery !== trimmedDraft);

  useEffect(() => {
    if (!open || !onSearch || trimmedDraft.length === 0) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void onSearch(trimmedDraft)
        .then((items) => {
          if (!cancelled && Array.isArray(items)) {
            setRemoteOptions(items);
          }
        })
        .catch(() => {
          /* Keep local matches if remote search fails */
        })
        .finally(() => {
          if (!cancelled) setSettledQuery(trimmedDraft);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, onSearch, trimmedDraft]);

  const filtered = useMemo(() => {
    if (!searchText) return allOptions;
    return allOptions.filter(
      (poi) =>
        poi.name.toLocaleLowerCase('vi-VN').includes(searchText) ||
        (poi.address ?? '').toLocaleLowerCase('vi-VN').includes(searchText) ||
        poi.categoryName.toLocaleLowerCase('vi-VN').includes(searchText),
    );
  }, [allOptions, searchText]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setDraftQuery(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const selectPoi = (poi: ApiPoi | null) => {
    onChange(poi ? { id: poi.id, name: poi.name } : null);
    setDraftQuery(null);
    setOpen(false);
  };

  if (disabled) {
    return (
      <input
        type="text"
        aria-label="Điểm tham quan"
        disabled
        value={selectedLabel || 'Chưa chọn địa điểm'}
        className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-600"
      />
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <span
          className="material-symbols-outlined pointer-events-none absolute left-2.5 text-[16px] text-slate-400"
          aria-hidden="true"
        >
          search
        </span>
        <input
          type="text"
          role="combobox"
          aria-label="Điểm tham quan"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          value={draftQuery !== null ? draftQuery : selectedLabel}
          onFocus={() => {
            setOpen(true);
            setActiveIndex(0);
          }}
          onChange={(event) => {
            const next = event.target.value;
            const trimmed = next.trim();
            // Preserve direct numeric id assignment in automated tests / programmatic updates.
            if (/^\d+$/.test(trimmed)) {
              const matchedById = options.find((poi) => String(poi.id) === trimmed);
              if (matchedById) {
                selectPoi(matchedById);
                return;
              }
            }
            if (next === '' && current !== undefined && draftQuery === null) {
              selectPoi(null);
              return;
            }
            setDraftQuery(next);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={(event) => {
            if (!open && (event.key === 'ArrowDown' || event.key === 'Enter')) {
              setOpen(true);
              return;
            }
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActiveIndex((idx) => (filtered.length > 0 ? Math.min(idx + 1, filtered.length - 1) : 0));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActiveIndex((idx) => Math.max(idx - 1, 0));
            } else if (event.key === 'Enter' && open && filtered[activeIndex]) {
              event.preventDefault();
              selectPoi(filtered[activeIndex]);
            } else if (event.key === 'Escape') {
              setOpen(false);
              setDraftQuery(null);
            }
          }}
          placeholder="Gõ tên điểm tham quan hoặc địa chỉ để chọn..."
          className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-14 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#174B4A] focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/15"
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {(current !== undefined || (draftQuery !== null && draftQuery.length > 0)) && (
            <button
              type="button"
              aria-label="Xóa điểm tham quan đã chọn"
              onMouseDown={(event) => {
                event.preventDefault();
                selectPoi(null);
              }}
              className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              ×
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Mở danh sách điểm tham quan"
            onMouseDown={(event) => {
              event.preventDefault();
              setOpen((prev) => !prev);
            }}
            className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {open ? 'expand_less' : 'expand_more'}
            </span>
          </button>
        </div>
      </div>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
        >
          {searching && filtered.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-slate-500">Đang tìm điểm tham quan…</li>
          ) : filtered.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-slate-500">Không tìm thấy điểm tham quan phù hợp.</li>
          ) : (
            filtered.map((poi, idx) => {
              const isSelected = poi.id === current;
              const isHighlighted = idx === activeIndex;
              return (
                <li
                  key={poi.id}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    selectPoi(poi);
                  }}
                  className={`flex cursor-pointer items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition ${
                    isSelected
                      ? 'bg-[#E8F0EA] font-semibold text-[#103B39]'
                      : isHighlighted
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{poi.name}</p>
                    {poi.address && <p className="truncate text-[11px] text-slate-500">{poi.address}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1 text-[10px]">
                    {poi.averageVisitDurationMinutes > 0 && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-600">
                        ~{poi.averageVisitDurationMinutes}p
                      </span>
                    )}
                    {isSelected && (
                      <span className="material-symbols-outlined text-[15px] text-[#174B4A]" aria-hidden="true">
                        check
                      </span>
                    )}
                  </div>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}

interface CancellationPolicySelectProps {
  options: ApiPolicy[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  hasError?: boolean;
}

function PolicyRulesList({ rules }: { rules: ApiPolicy['rules'] }) {
  if (!rules || rules.length === 0) return null;
  const sorted = [...rules].sort((a, b) => b.daysBeforeDeparture - a.daysBeforeDeparture);
  return (
    <ul className="mt-2 space-y-1 text-xs text-slate-700">
      {sorted.map((rule, idx) => (
        <li key={`${rule.daysBeforeDeparture}-${idx}`} className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#174B4A]" aria-hidden="true" />
          <span>
            Hủy trước ≥ {rule.daysBeforeDeparture} ngày:{' '}
            <strong className="text-[#103B39]">
              {rule.cancellationFeePercent === 0
                ? 'Miễn phí (hoàn 100%)'
                : `Phí ${rule.cancellationFeePercent}% (hoàn ${100 - rule.cancellationFeePercent}%)`}
            </strong>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function CancellationPolicySelect({
  options,
  value,
  onChange,
  disabled = false,
  hasError = false,
}: CancellationPolicySelectProps) {
  if (options.length === 1) {
    const single = options[0];
    const display = getCancellationPolicyDisplay(single);
    return (
      <div className="mt-1.5 rounded-xl border border-teal-200 bg-teal-50/50 p-3.5">
        <input
          id="field-cancellation"
          type="text"
          aria-label="Chính sách hủy tour"
          value={value || String(single.id)}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          className="sr-only"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#174B4A]" aria-hidden="true">
              verified_user
            </span>
            <span className="text-xs font-extrabold text-[#103B39] sm:text-sm">{display.name}</span>
          </div>
          <span className="rounded-full bg-[#174B4A]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#174B4A]">
            Mặc định hệ thống
          </span>
        </div>
        {display.description && (
          <p className="mt-1 text-xs text-slate-600">{display.description}</p>
        )}
        <PolicyRulesList rules={single.rules} />
        {!value && (
          <p className="mt-2 text-[11px] font-medium text-amber-800">
            Chính sách mặc định này sẽ được áp dụng sau khi bạn bấm Lưu.
          </p>
        )}
      </div>
    );
  }

  const selectedPolicy = options.find((policy) => String(policy.id) === value);
  return (
    <div>
      <select
        id="field-cancellation"
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`mt-1.5 w-full rounded-xl border p-3 text-xs text-slate-900 sm:text-sm ${
          hasError ? 'border-rose-400' : 'border-slate-300'
        }`}
      >
        <option value="">Chọn chính sách hủy đã phát hành</option>
        {options.map((policy) => {
          const display = getCancellationPolicyDisplay(policy);
          return (
            <option key={policy.id} value={policy.id}>
              {display.name}
              {display.description ? ` — ${display.description}` : ''}
            </option>
          );
        })}
      </select>
      {selectedPolicy && selectedPolicy.rules.length > 0 && (
        <div className="mt-2 rounded-xl border border-teal-100 bg-teal-50/50 p-3">
          <p className="text-xs font-bold text-[#103B39]">Mức hoàn hủy áp dụng:</p>
          <PolicyRulesList rules={selectedPolicy.rules} />
        </div>
      )}
    </div>
  );
}

interface CategorySelectProps {
  options: ApiCategory[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/** Server categories; the value is the category id as a string ('' = none, the backend allows it). */
export function CategorySelect({ options, value, onChange, disabled = false }: CategorySelectProps) {
  return (
    <select
      id="field-category"
      disabled={disabled}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-900 focus:border-[#174B4A] focus:outline-hidden disabled:bg-slate-50 sm:text-sm"
    >
      <option value="">Chưa phân loại</option>
      {options.map((category) => (
        <option key={category.categoryId} value={category.categoryId}>
          {getTourCategoryLabel(category)}
        </option>
      ))}
    </select>
  );
}
