'use client';

import { roleLabel } from '@/lib/displayLabels';
import { auditActionLabel, auditEntityLabel } from '../labels';
import React, { useEffect, useRef, useState } from 'react';
import { GetAuditLogsParams, UserRole } from '../types/auditLogAdmin';

const ACTION_TYPES = [
  'POI_CREATE',
  'ApproveOperatorApplication',
  'RejectOperatorApplication',
  'TOUR_MEDIA_UPLOAD',
  'TOUR_MEDIA_METADATA_UPDATED',
  'TOUR_MEDIA_REORDERED',
  'TOUR_MEDIA_DELETED',
  'AUTH_SIGN_OUT',
] as const;

const AFFECTED_ENTITIES = ['POI', 'OperatorProfile', 'TourMedia', 'RefreshToken'] as const;

interface AuditLogFilterBarProps {
  filters: GetAuditLogsParams;
  onChange: (updatedFilters: Partial<GetAuditLogsParams>) => void;
  onReset: () => void;
}

const VIETNAM_UTC_OFFSET_MILLISECONDS = 7 * 60 * 60 * 1_000;
const KEYWORD_DEBOUNCE_MILLISECONDS = 400;

function formatVietnamDateInputValue(date: Date): string {
  const vietnamTime = new Date(date.getTime() + VIETNAM_UTC_OFFSET_MILLISECONDS);
  const year = vietnamTime.getUTCFullYear();
  const month = String(vietnamTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(vietnamTime.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getVietnamTodayDateInputValue(now = new Date()): string {
  return formatVietnamDateInputValue(now);
}

export function toVietnamDayBoundaryUtc(
  dateInputValue: string,
  boundary: 'start' | 'end',
): string | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateInputValue);
  if (!match) return undefined;

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const calendarDate = new Date(Date.UTC(year, monthIndex, day));
  if (
    calendarDate.getUTCFullYear() !== year
    || calendarDate.getUTCMonth() !== monthIndex
    || calendarDate.getUTCDate() !== day
  ) return undefined;

  const localHour = boundary === 'start' ? 0 : 23;
  const minute = boundary === 'start' ? 0 : 59;
  const second = boundary === 'start' ? 0 : 59;
  const millisecond = boundary === 'start' ? 0 : 999;
  return new Date(
    Date.UTC(year, monthIndex, day, localHour, minute, second, millisecond)
      - VIETNAM_UTC_OFFSET_MILLISECONDS,
  ).toISOString();
}

export function AuditLogFilterBar({ filters, onChange, onReset }: AuditLogFilterBarProps) {
  const fromDateRef = useRef<HTMLInputElement>(null);
  const toDateRef = useRef<HTMLInputElement>(null);
  const keywordTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [keywordInput, setKeywordInput] = useState(filters.keyword ?? '');

  useEffect(() => () => {
    if (keywordTimeoutRef.current) clearTimeout(keywordTimeoutRef.current);
  }, []);

  const handleContainerClick = (inputRef: React.RefObject<HTMLInputElement | null>) => {
    if (inputRef.current) {
      if (typeof inputRef.current.showPicker === 'function') {
        inputRef.current.showPicker();
      } else {
        inputRef.current.focus();
      }
    }
  };

  const todayStr = getVietnamTodayDateInputValue();

  // Convert UTC instants to the fixed Vietnam business calendar date.
  const getVietnamDateInputVal = (isoStr?: string): string => {
    if (!isoStr) return '';
    const date = new Date(isoStr);
    return Number.isNaN(date.getTime()) ? '' : formatVietnamDateInputValue(date);
  };

  const handleFromDateChange = (val: string) => {
    if (!val) {
      onChange({ fromDateUtc: undefined });
      return;
    }
    const utcBoundary = toVietnamDayBoundaryUtc(val, 'start');
    if (utcBoundary) onChange({ fromDateUtc: utcBoundary });
  };

  const handleToDateChange = (val: string) => {
    if (!val) {
      onChange({ toDateUtc: undefined });
      return;
    }
    const utcBoundary = toVietnamDayBoundaryUtc(val, 'end');
    if (utcBoundary) onChange({ toDateUtc: utcBoundary });
  };

  const handleKeywordChange = (value: string) => {
    setKeywordInput(value);
    if (keywordTimeoutRef.current) clearTimeout(keywordTimeoutRef.current);
    keywordTimeoutRef.current = setTimeout(() => {
      onChange({ keyword: value || undefined });
      keywordTimeoutRef.current = null;
    }, KEYWORD_DEBOUNCE_MILLISECONDS);
  };

  const handleReset = () => {
    if (keywordTimeoutRef.current) clearTimeout(keywordTimeoutRef.current);
    keywordTimeoutRef.current = null;
    setKeywordInput('');
    onReset();
  };

  const fromDateValue = getVietnamDateInputVal(filters.fromDateUtc);
  const toDateValue = getVietnamDateInputVal(filters.toDateUtc);
  const fromDateMax = toDateValue && toDateValue < todayStr ? toDateValue : todayStr;

  return (
    <div className="rounded-2xl border border-[#DCE2DD] bg-white p-4 text-[#1C2928] shadow-xs sm:p-5">
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {/* Từ khóa tìm kiếm */}
        <div>
          <label htmlFor="audit-search-keyword" className="mb-1 block text-xs font-bold text-[#5B6E69]">
            Từ khóa tìm kiếm
          </label>
          <div className="relative">
            <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-base text-[#5B6E69]">
              search
            </span>
            <input
              id="audit-search-keyword"
              type="text"
              value={keywordInput}
              onChange={(e) => handleKeywordChange(e.target.value)}
              placeholder="Từ khóa, email hoặc mã đối tượng…"
              className="w-full rounded-xl border border-[#DCE2DD] bg-[#F7F5EF]/60 py-2 pl-9 pr-3 text-xs font-medium text-[#1C2928] placeholder-[#8A9C96] transition focus:border-[#174B4A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174B4A]/15"
            />
          </div>
        </div>

        {/* Loại thao tác */}
        <div>
          <label htmlFor="audit-filter-action-type" className="mb-1 block text-xs font-bold text-[#5B6E69]">
            Loại thao tác
          </label>
          <select
            id="audit-filter-action-type"
            value={filters.actionType || ''}
            onChange={(e) => onChange({ actionType: e.target.value || undefined })}
            className="w-full rounded-xl border border-[#DCE2DD] bg-[#F7F5EF]/60 px-3 py-2 text-xs font-medium text-[#1C2928] transition focus:border-[#174B4A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174B4A]/15"
          >
            <option value="">Tất cả loại thao tác</option>
            {ACTION_TYPES.map((actionType) => (
              <option key={actionType} value={actionType}>{auditActionLabel(actionType)}</option>
            ))}
          </select>
        </div>

        {/* Vai trò người thực hiện */}
        <div>
          <label htmlFor="audit-filter-actor-role" className="mb-1 block text-xs font-bold text-[#5B6E69]">
            Vai trò người thực hiện
          </label>
          <select
            id="audit-filter-actor-role"
            value={filters.actorRole || ''}
            onChange={(e) => onChange({ actorRole: (e.target.value as UserRole) || undefined })}
            className="w-full rounded-xl border border-[#DCE2DD] bg-[#F7F5EF]/60 px-3 py-2 text-xs font-medium text-[#1C2928] transition focus:border-[#174B4A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174B4A]/15"
          >
            <option value="">Tất cả vai trò</option>
            <option value="Administrator">{roleLabel('Administrator')}</option>
            <option value="Staff">{roleLabel('Staff')}</option>
            <option value="TourOperator">{roleLabel('TourOperator')}</option>
            <option value="ServiceProvider">{roleLabel('ServiceProvider')}</option>
            <option value="Traveler">{roleLabel('Traveler')}</option>
          </select>
        </div>

        {/* Đối tượng liên quan */}
        <div>
          <label htmlFor="audit-filter-affected-entity" className="mb-1 block text-xs font-bold text-[#5B6E69]">
            Đối tượng liên quan
          </label>
          <select
            id="audit-filter-affected-entity"
            value={filters.affectedEntity || ''}
            onChange={(e) => onChange({ affectedEntity: e.target.value || undefined })}
            className="w-full rounded-xl border border-[#DCE2DD] bg-[#F7F5EF]/60 px-3 py-2 text-xs font-medium text-[#1C2928] transition focus:border-[#174B4A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174B4A]/15"
          >
            <option value="">Tất cả đối tượng</option>
            {AFFECTED_ENTITIES.map((entity) => (
              <option key={entity} value={entity}>{auditEntityLabel(entity)}</option>
            ))}
          </select>
        </div>

        {/* Date From */}
        <div>
          <label htmlFor="audit-filter-from-date" className="mb-1 block text-xs font-bold text-[#5B6E69]">
            Từ ngày
          </label>
          <div
            onClick={() => handleContainerClick(fromDateRef)}
            className="group relative flex cursor-pointer items-center rounded-xl border border-[#DCE2DD] bg-[#F7F5EF]/60 px-3 py-2 text-xs text-[#1C2928] transition focus-within:border-[#174B4A] focus-within:bg-white"
          >
            <span className="material-symbols-outlined mr-2 text-base text-[#5B6E69] group-hover:text-[#174B4A]">
              calendar_month
            </span>
            <input
              ref={fromDateRef}
              id="audit-filter-from-date"
              type="date"
              max={fromDateMax}
              value={fromDateValue}
              onChange={(e) => handleFromDateChange(e.target.value)}
              className="w-full cursor-pointer bg-transparent text-xs font-medium text-[#1C2928] focus:outline-none"
            />
            {filters.fromDateUtc && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange({ fromDateUtc: undefined });
                }}
                className="ml-1 rounded-full p-0.5 text-[#5B6E69] hover:bg-[#E8F0EA] hover:text-[#1C2928]"
                title="Xóa ngày bắt đầu"
                aria-label="Xóa ngày bắt đầu"
              >
                <span className="material-symbols-outlined text-xs">close</span>
              </button>
            )}
          </div>
        </div>

        {/* Date To */}
        <div>
          <label htmlFor="audit-filter-to-date" className="mb-1 block text-xs font-bold text-[#5B6E69]">
            Đến ngày
          </label>
          <div
            onClick={() => handleContainerClick(toDateRef)}
            className="group relative flex cursor-pointer items-center rounded-xl border border-[#DCE2DD] bg-[#F7F5EF]/60 px-3 py-2 text-xs text-[#1C2928] transition focus-within:border-[#174B4A] focus-within:bg-white"
          >
            <span className="material-symbols-outlined mr-2 text-base text-[#5B6E69] group-hover:text-[#174B4A]">
              event
            </span>
            <input
              ref={toDateRef}
              id="audit-filter-to-date"
              type="date"
              min={fromDateValue || undefined}
              max={todayStr}
              value={toDateValue}
              onChange={(e) => handleToDateChange(e.target.value)}
              className="w-full cursor-pointer bg-transparent text-xs font-medium text-[#1C2928] focus:outline-none"
            />
            {filters.toDateUtc && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange({ toDateUtc: undefined });
                }}
                className="ml-1 rounded-full p-0.5 text-[#5B6E69] hover:bg-[#E8F0EA] hover:text-[#1C2928]"
                title="Xóa ngày kết thúc"
                aria-label="Xóa ngày kết thúc"
              >
                <span className="material-symbols-outlined text-xs">close</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Reset Button Action Bar */}
      <div className="mt-3.5 flex items-center justify-end border-t border-[#ECEEEB] pt-3">
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE2DD] bg-white px-3 py-1.5 text-xs font-bold text-[#5B6E69] transition hover:bg-[#F7F5EF] hover:text-[#1C2928]"
        >
          <span className="material-symbols-outlined text-sm">restart_alt</span>
          Đặt lại bộ lọc
        </button>
      </div>
    </div>
  );
}
