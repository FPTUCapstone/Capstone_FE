'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import type { ItinerarySummaryDto } from '@/features/scheduling/services/schedulingApi';
import {
  ACCEPTED_EDIT_TITLE,
  ACCEPTED_EDIT_WARNING,
} from '@/features/scheduling/utils/itineraryAcceptedCopy';
import { ROUTES } from '@/lib/routes';
import type { QuickAddItineraryController } from './useQuickAddItinerary';

interface PoiItineraryBarProps {
  itinerary: QuickAddItineraryController;
  defaultCity?: string | null;
}

interface TripGroup {
  key: string;
  tripId: number | null;
  title: string;
  dateSpan: string | null;
  dayCount: number;
  totalStops: number;
  days: ItinerarySummaryDto[];
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd');
}

function formatShortDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

function isGenericTitle(title: string | null | undefined): boolean {
  if (!title) return true;
  return /^generated itinerary/i.test(title.trim());
}

function formatStopCluster(names: string[] | null | undefined, stopCount: number): string {
  const clean = (names ?? []).map((n) => n.trim()).filter(Boolean);
  if (clean.length === 0) {
    return stopCount > 0 ? `${stopCount} điểm dừng` : 'Chưa có điểm dừng';
  }
  const shown = clean.slice(0, 3).join(' → ');
  const rest = Math.max(0, stopCount - Math.min(clean.length, 3));
  return rest > 0 ? `${shown} (+${rest})` : shown;
}

function groupItineraries(items: ItinerarySummaryDto[]): TripGroup[] {
  const map = new Map<string, ItinerarySummaryDto[]>();
  for (const item of items) {
    const key = item.tripId != null ? `trip-${item.tripId}` : `single-${item.itineraryId}`;
    const existing = map.get(key);
    if (existing) existing.push(item);
    else map.set(key, [item]);
  }

  const groups: TripGroup[] = [];
  for (const [key, rawDays] of map.entries()) {
    const days = [...rawDays].sort((a, b) => (a.dayNo ?? 1) - (b.dayNo ?? 1));
    const first = days[0];
    const last = days[days.length - 1];
    const startShort = formatShortDate(first.validFrom);
    const endShort = formatShortDate(last.validFrom ?? last.validTo);
    const dateSpan = startShort && endShort && startShort !== endShort
      ? `${startShort} – ${endShort}`
      : startShort;
    const rawTitle = first.title?.trim();
    const displayTitle = !isGenericTitle(rawTitle)
      ? rawTitle!
      : first.tripId != null
        ? `Chuyến đi #${first.tripId}`
        : `Lịch trình #${first.itineraryId}`;

    groups.push({
      key,
      tripId: first.tripId ?? null,
      title: displayTitle,
      dateSpan,
      dayCount: first.dayCount ?? days.length,
      totalStops: days.reduce((sum, day) => sum + (day.stopCount ?? 0), 0),
      days,
    });
  }

  return groups;
}

export function PoiItineraryBar({ itinerary, defaultCity }: PoiItineraryBarProps) {
  const {
    itineraries,
    loadingList,
    listLoaded,
    hasMore,
    listError,
    activeItineraryId,
    activeItineraryTitle,
    activeStopsCount,
    pickerOpen,
    pickerPoi,
    feedback,
    pendingActiveAdd,
    confirmActiveAdd,
    cancelActiveAdd,
    selectItineraryAndAdd,
    openSwitcher,
    closePicker,
    loadMore,
    retryList,
    clearActiveItinerary,
    dismissFeedback,
  } = itinerary;

  const [search, setSearch] = useState('');
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!pickerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePicker();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickerOpen, closePicker]);

  const handleClosePicker = () => {
    setSearch('');
    closePicker();
  };

  const groups = useMemo(() => groupItineraries(itineraries), [itineraries]);

  const filteredGroups = useMemo(() => {
    const term = normalizeText(search.trim());
    if (!term) return groups;
    return groups
      .map((group) => {
        const groupHaystack = normalizeText(`${group.title} #${group.tripId ?? ''} ${group.dateSpan ?? ''}`);
        if (groupHaystack.includes(term)) return group;
        const matchingDays = group.days.filter((day) => {
          const dayHaystack = normalizeText(
            `${day.title ?? ''} #${day.itineraryId} ngay ${day.dayNo ?? 1} ${formatShortDate(day.validFrom) ?? ''} ${(day.previewStopNames ?? []).join(' ')}`,
          );
          return dayHaystack.includes(term);
        });
        return matchingDays.length > 0 ? { ...group, days: matchingDays } : null;
      })
      .filter((group): group is TripGroup => group !== null);
  }, [groups, search]);

  const planCity = pickerPoi?.city ?? defaultCity;
  const planParams = new URLSearchParams();
  if (pickerPoi?.id) planParams.set('poiId', String(pickerPoi.id));
  if (planCity) planParams.set('city', planCity);
  const planHref = planParams.toString() ? `${ROUTES.plan}?${planParams.toString()}` : ROUTES.plan;

  const isSearching = search.trim().length > 0;

  return (
    <>
      {pickerOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#103B39]/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={handleClosePicker}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chọn lịch trình"
            className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-[#DCE2DD] bg-white shadow-[0_20px_50px_rgba(16,59,57,.22)] sm:rounded-2xl sm:border"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-[#CBD5D0]" />
            </div>
            <div className="flex items-start justify-between gap-3 border-b border-[#ECEEEB] px-4 py-3.5 sm:px-5 sm:py-4">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#1C2928]">
                  {pickerPoi ? 'Thêm vào lịch trình' : 'Chọn lịch trình đang dùng'}
                </h2>
                {pickerPoi ? (
                  <p className="mt-0.5 truncate text-xs text-[#5B6E69]">{pickerPoi.name}</p>
                ) : (
                  <p className="mt-0.5 text-xs text-[#5B6E69]">Các lần bấm tiếp theo sẽ thêm nhanh 1 chạm vào ngày đã chọn.</p>
                )}
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={handleClosePicker}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-sm font-bold text-[#5B6E69] transition hover:bg-[#F3F7F4] hover:text-[#1C2928]"
              >
                ×
              </button>
            </div>

            {itineraries.length > 0 ? (
              <div className="border-b border-[#ECEEEB] bg-[#FAF9F5] px-5 py-2.5">
                <div className="relative">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7D77]"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                  <input
                    type="search"
                    aria-label="Tìm lịch trình"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Tìm theo tên chuyến, ngày (vd 18/12) hoặc địa điểm…"
                    className="h-9 w-full rounded-xl border border-[#DCE2DD] bg-white pl-8 pr-3 text-xs font-medium text-[#1C2928] placeholder:text-[#7B8B86] outline-none transition focus:border-[#174B4A] focus:ring-2 focus:ring-[#8DD7CE]/40"
                  />
                </div>
              </div>
            ) : null}

            <div className="flex-1 overflow-y-auto px-5 py-3.5">
              {loadingList && itineraries.length === 0 ? (
                <div className="space-y-2" role="status">
                  <span className="sr-only">Đang tải lịch trình…</span>
                  {[0, 1, 2].map((index) => (
                    <div key={index} className="h-14 animate-pulse rounded-xl bg-[#F3F5F2]" />
                  ))}
                </div>
              ) : null}

              {listError ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-800" role="alert">
                  <p>{listError}</p>
                  <button
                    type="button"
                    onClick={() => void retryList()}
                    className="mt-2 font-bold underline"
                  >
                    Thử lại
                  </button>
                </div>
              ) : null}

              {listLoaded && !loadingList && !listError && itineraries.length === 0 ? (
                <div className="rounded-xl border border-[#E5EAE6] bg-[#F7F5EF] p-4 text-center">
                  <p className="text-sm font-semibold text-[#1C2928]">Bạn chưa có lịch trình đang mở</p>
                  <p className="mt-1 text-xs text-[#5B6E69]">
                    Tạo lịch trình mới để AI sắp xếp điểm dừng và thời gian hợp lý cho chuyến đi của bạn.
                  </p>
                  <Link
                    href={planHref}
                    className="mt-3 inline-flex h-9 items-center justify-center rounded-lg bg-[#103B39] px-4 text-xs font-bold text-white transition hover:bg-[#174B4A]"
                  >
                    Tạo lịch trình mới <span aria-hidden="true" className="ml-1">→</span>
                  </Link>
                </div>
              ) : null}

              {isSearching && filteredGroups.length === 0 && itineraries.length > 0 ? (
                <div className="rounded-xl border border-[#E5EAE6] bg-[#F7F5EF] p-4 text-center text-xs text-[#5B6E69]">
                  <p>Không tìm thấy lịch trình khớp “{search.trim()}”.</p>
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="mt-2 cursor-pointer font-bold text-[#006B5F] underline"
                  >
                    Xóa từ khóa
                  </button>
                </div>
              ) : null}

              {filteredGroups.length > 0 ? (
                <div className="space-y-3">
                  {filteredGroups.map((group, groupIndex) => {
                    const isExpanded = isSearching
                      ? true
                      : expandedKeys[group.key] ?? groupIndex < 2;
                    return (
                      <section
                        key={group.key}
                        className="overflow-hidden rounded-xl border border-[#E5EAE6] bg-white"
                      >
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedKeys((prev) => ({
                              ...prev,
                              [group.key]: !isExpanded,
                            }))
                          }
                          className="flex w-full cursor-pointer items-center justify-between gap-2 bg-[#F7F5EF]/75 px-3.5 py-2.5 text-left transition hover:bg-[#EDF3EE]"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-bold text-[#103B39]">{group.title}</span>
                              {group.dayCount > 1 ? (
                                <span className="rounded bg-[#E8F0EA] px-1.5 py-0.5 text-[10px] font-bold text-[#174B4A]">
                                  {group.dayCount} ngày
                                </span>
                              ) : null}
                              {group.dateSpan ? (
                                <span className="text-[11px] font-medium text-[#5B6E69] tabular-nums">
                                  · {group.dateSpan}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2 text-[11px] font-semibold text-[#5B6E69]">
                            <span className="tabular-nums">{group.totalStops} điểm</span>
                            <span aria-hidden="true">{isExpanded ? '▴' : '▾'}</span>
                          </div>
                        </button>

                        {isExpanded ? (
                          <ul className="divide-y divide-[#ECEEEB]">
                            {group.days.map((day) => {
                              const isCurrent = day.itineraryId === activeItineraryId;
                              const dayLabel = day.dayNo != null && (day.dayCount ?? 1) > 1
                                ? `Ngày ${day.dayNo}`
                                : 'Trong ngày';
                              const dayDate = formatShortDate(day.validFrom);
                              const cluster = formatStopCluster(day.previewStopNames, day.stopCount);
                              return (
                                <li key={day.itineraryId}>
                                  <button
                                    type="button"
                                    onClick={() => void selectItineraryAndAdd(day.itineraryId)}
                                    className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition ${
                                      isCurrent
                                        ? 'bg-[#E8F0EA]/65 text-[#103B39]'
                                        : 'bg-white text-[#1C2928] hover:bg-[#F7F9F7]'
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                        <span className="rounded bg-[#F1F5F2] px-1.5 py-0.5 font-bold text-[#174B4A]">
                                          {dayLabel}
                                        </span>
                                        {dayDate ? (
                                          <span className="font-medium text-[#5B6E69] tabular-nums">{dayDate}</span>
                                        ) : null}
                                        <span aria-hidden="true" className="text-[#CBD5D0]">·</span>
                                        <span className="text-[#5B6E69] tabular-nums">{day.stopCount}/20 điểm</span>
                                      </div>
                                      <p className="mt-1 truncate text-[11px] text-[#5B6E69]">{cluster}</p>
                                    </div>
                                    <span className="shrink-0 rounded-lg border border-[#DCE2DD] bg-white px-2.5 py-1 text-xs font-bold text-[#006B5F]">
                                      {pickerPoi ? '+ Thêm' : isCurrent ? 'Đang dùng' : 'Chọn'}
                                    </span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        ) : null}
                      </section>
                    );
                  })}
                </div>
              ) : null}

              {hasMore ? (
                <button
                  type="button"
                  disabled={loadingList}
                  onClick={() => void loadMore()}
                  className="mt-3 w-full cursor-pointer rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] py-2 text-xs font-semibold text-[#174B4A] transition hover:bg-[#E8F0EA] disabled:opacity-60"
                >
                  {loadingList ? 'Đang tải thêm…' : 'Tải thêm lịch trình'}
                </button>
              ) : null}
            </div>

            {itineraries.length > 0 ? (
              <div className="flex items-center justify-between gap-2 border-t border-[#ECEEEB] bg-[#FAF9F5] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
                <Link
                  href={planHref}
                  className="truncate text-xs font-bold text-[#006B5F] transition hover:text-[#103B39] hover:underline"
                >
                  {pickerPoi ? `+ Tạo lịch trình mới với “${pickerPoi.name}”` : '+ Tạo lịch trình mới'}
                </Link>
                <button
                  type="button"
                  onClick={handleClosePicker}
                  className="shrink-0 cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-[#5B6E69] hover:bg-[#ECEEEB]"
                >
                  Hủy
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {pendingActiveAdd ? (
        <ConfirmationDialog
          title={ACCEPTED_EDIT_TITLE}
          cancelLabel="Hủy"
          confirmLabel="Lưu thay đổi"
          pending={false}
          onCancel={cancelActiveAdd}
          onConfirm={() => void confirmActiveAdd()}
        >
          <p className="font-semibold text-amber-900">{ACCEPTED_EDIT_WARNING}</p>
        </ConfirmationDialog>
      ) : null}

      {activeItineraryId !== null || feedback ? (
        <div className="pointer-events-none fixed inset-x-3 bottom-3 z-40 flex justify-center sm:inset-x-4 sm:bottom-4">
          <div className="pointer-events-auto flex w-full max-w-2xl flex-col gap-1.5 rounded-2xl border border-[#DCE2DD] bg-white/95 px-3.5 py-2.5 shadow-[0_12px_36px_rgba(16,59,57,.16)] backdrop-blur-md sm:px-4">
            {activeItineraryId !== null ? (
              <div className="flex flex-col gap-2 text-xs sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-2">
                  <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                  <span className="shrink-0 text-[#5B6E69]">Đang thêm vào:</span>
                  <strong className="truncate text-[#103B39]">{activeItineraryTitle}</strong>
                  <span className="shrink-0 text-[#5B6E69] tabular-nums">({activeStopsCount}/20 điểm)</span>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={openSwitcher}
                    className="inline-flex min-h-9 cursor-pointer items-center rounded-lg px-2.5 font-semibold text-[#174B4A] transition hover:bg-[#E8F0EA] sm:min-h-7 sm:px-2"
                  >
                    Đổi
                  </button>
                  <Link
                    href={ROUTES.itinerary(activeItineraryId)}
                    className="inline-flex min-h-9 items-center rounded-lg bg-[#103B39] px-3 font-bold text-white transition hover:bg-[#174B4A] sm:min-h-7 sm:px-2.5"
                  >
                    Xem lịch trình →
                  </Link>
                  <button
                    type="button"
                    aria-label="Đóng thanh lịch trình"
                    onClick={clearActiveItinerary}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg font-bold text-[#5B6E69] hover:bg-[#F3F7F4] sm:h-6 sm:w-6"
                  >
                    ×
                  </button>
                </div>
              </div>
            ) : null}

            {feedback ? (
              <div
                role={feedback.kind === 'error' ? 'alert' : 'status'}
                className={`flex flex-wrap items-center justify-between gap-2 text-xs ${
                  activeItineraryId !== null ? 'border-t border-[#ECEEEB] pt-1.5' : ''
                } ${feedback.kind === 'error' ? 'font-medium text-rose-700' : 'font-medium text-[#006B5F]'}`}
              >
                <span>{feedback.message}</span>
                <div className="flex items-center gap-2">
                  {feedback.undo ? (
                    <button
                      type="button"
                      onClick={feedback.undo}
                      className="cursor-pointer font-bold text-[#103B39] underline"
                    >
                      Hoàn tác
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-label="Ẩn thông báo"
                    onClick={dismissFeedback}
                    className="cursor-pointer font-bold text-[#5B6E69] hover:text-[#1C2928]"
                  >
                    ×
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
