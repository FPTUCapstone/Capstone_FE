'use client';

/* eslint-disable @next/next/no-img-element */
import { useId, useState } from 'react';
import Link from 'next/link';

import type { TourRecommendationDto } from '../types/tour';
import { formatDateDisplay, formatVndPrice } from '../utils/tourQuery';

const MATCHING_REASON_VI: Record<string, string> = {
  'Interest tags': 'Khớp sở thích trải nghiệm',
  Destination: 'Đúng điểm đến',
  Date: 'Phù hợp ngày khởi hành',
  Budget: 'Phù hợp ngân sách',
  'Trip history': 'Phù hợp lịch sử chuyến đi',
  Pace: 'Phù hợp nhịp độ tham quan',
  Transport: 'Phù hợp phương tiện di chuyển',
  Diet: 'Phù hợp chế độ ăn uống',
};

function formatMatchingReason(reason: string): string {
  return MATCHING_REASON_VI[reason] ?? reason;
}

interface TourRecommendationsSectionProps {
  recommendations: TourRecommendationDto[];
  isDemo: boolean;
  isLoading?: boolean;
  errorCode?: string | null;
  totalCount?: number;
  page?: number;
  totalPages?: number;
  onRefresh?: () => void;
  onPageChange?: (page: number) => void;
  isRefreshing?: boolean;
}

export function TourRecommendationsSection({
  recommendations,
  isDemo,
  isLoading = false,
  errorCode = null,
  totalCount = recommendations.length,
  page = 1,
  totalPages = 1,
  onRefresh,
  onPageChange,
  isRefreshing,
}: TourRecommendationsSectionProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const listId = useId();
  const canCollapse = recommendations.length > 0;
  const effectiveCollapsed = canCollapse && isCollapsed;

  return (
    <section
      aria-label="Gợi ý tour cá nhân hóa"
      className={
        effectiveCollapsed
          ? 'mb-6 rounded-3xl border border-teal-200/80 bg-gradient-to-br from-teal-50/60 via-white to-teal-50/30 px-5 py-4 sm:px-7 sm:py-4 shadow-xs transition-all'
          : 'mb-10 rounded-3xl border border-teal-200/80 bg-gradient-to-br from-teal-50/60 via-white to-teal-50/30 p-5 sm:p-7 shadow-xs transition-all'
      }
    >
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          effectiveCollapsed ? 'mb-0' : 'mb-4'
        }`}
      >
        <div className="min-w-0">
          {!effectiveCollapsed && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-100/70 px-3 py-1 text-[11px] font-bold text-[#103B39] mb-2">
              <span className="material-symbols-outlined text-sm" aria-hidden="true">auto_awesome</span>
              <span>Hệ Thống Gợi Ý Thông Minh TripMate</span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {effectiveCollapsed && (
              <span
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-teal-200 bg-teal-100/70 text-[#103B39]"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-sm">auto_awesome</span>
              </span>
            )}
            <h2
              className={
                effectiveCollapsed
                  ? 'text-lg sm:text-xl font-black text-[#1C2928] tracking-tight'
                  : 'text-xl sm:text-2xl font-black text-[#1C2928] tracking-tight'
              }
            >
              Tour Dành Riêng Cho Bạn
            </h2>
            {effectiveCollapsed && (
              <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-100/70 px-2.5 py-0.5 text-xs font-bold text-[#103B39]">
                {totalCount} tour phù hợp
              </span>
            )}
          </div>
          {!effectiveCollapsed && (
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Dựa trên hồ sơ sở thích du lịch, phong cách di chuyển và độ tương thích &gt;80%.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/account/preferences"
            className="inline-flex min-h-10 sm:min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-xs transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1"
          >
            <span className="material-symbols-outlined text-sm text-teal-600" aria-hidden="true">tune</span>
            <span>Sở thích du lịch</span>
          </Link>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex min-h-10 sm:min-h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1"
            >
              <span
                className={`material-symbols-outlined text-sm ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              >
                refresh
              </span>
              <span>Làm mới</span>
            </button>
          )}

          {canCollapse && (
            <button
              type="button"
              aria-expanded={!effectiveCollapsed}
              aria-controls={listId}
              onClick={() => setIsCollapsed((collapsed) => !collapsed)}
              className="inline-flex min-h-10 sm:min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-teal-200 bg-white px-3 py-1.5 text-xs font-bold text-[#103B39] shadow-xs transition hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1"
            >
              <span className="material-symbols-outlined text-sm text-teal-600" aria-hidden="true">
                {effectiveCollapsed ? 'expand_more' : 'expand_less'}
              </span>
              <span>{effectiveCollapsed ? 'Mở rộng' : 'Thu gọn'}</span>
            </button>
          )}
        </div>
      </div>

      {isLoading && recommendations.length === 0 && (
        <div className="rounded-2xl border border-teal-100 bg-white/90 p-5 sm:p-6 text-center shadow-xs">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-700">
            <span className="material-symbols-outlined text-2xl">insights</span>
          </div>
          <h3 className="mb-1 text-sm font-bold text-slate-900">Đang tải gợi ý phù hợp…</h3>
        </div>
      )}

      {errorCode === 'tour_recommendation.interest_tags_required' && (
        <div role="alert" data-message-code="MSG183" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
          Bạn cần thiết lập ít nhất một thẻ sở thích để nhận gợi ý tour.{' '}
          <Link href="/account/preferences" className="font-bold underline">Mở Sở thích du lịch</Link>
        </div>
      )}

      {errorCode === 'MSG127' && (
        <div
          role="alert"
          className={`${effectiveCollapsed ? 'mt-3' : 'mb-4'} rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900`}
        >
          Không thể cập nhật gợi ý tour. Danh sách gần nhất vẫn được giữ lại.
        </div>
      )}

      {!isLoading && !errorCode && recommendations.length === 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-sm text-slate-700">
          Không tìm thấy tour phù hợp.{' '}
          <Link href="/tours" className="font-bold text-teal-700 underline">Tìm kiếm tour</Link>
        </div>
      )}

      {canCollapse && (
        <div id={listId} hidden={effectiveCollapsed}>
          {!effectiveCollapsed && (
            <>
              {isDemo && <div className="mb-4 inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">
                <span className="material-symbols-outlined text-sm" aria-hidden="true">science</span>
                <span>CHẾ ĐỘ MÔ PHỎNG (DEMO ONLY) — Minh họa thuật toán đối sánh độ tương thích &gt;80%</span>
              </div>}

              <p className="mb-3 text-xs text-slate-600">{totalCount} tour phù hợp · trang {page}/{Math.max(totalPages, 1)}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {recommendations.map((rec) => (
                  <div
                    key={rec.tour.tourId}
                    className="flex flex-col sm:flex-row gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:shadow-md"
                  >
                    <div className="relative aspect-16/10 sm:w-48 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                      {rec.tour.thumbnailUrl ? (
                        <img
                          src={rec.tour.thumbnailUrl}
                          alt={rec.tour.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-teal-50 text-teal-600">
                          <span className="material-symbols-outlined text-3xl">auto_awesome</span>
                        </div>
                      )}
                      <span className="absolute top-2 left-2 rounded-md bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                        Phù hợp {rec.matchingScore.toFixed(2).replace(/\.00$/, '')}%
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between">
                      <div>
                        <h4 className="line-clamp-2 text-sm font-bold text-slate-900 mb-1">
                          <Link
                            href={`/tours/${encodeURIComponent(rec.tour.tourId)}${isDemo ? '?demo=1' : ''}`}
                            className="hover:text-teal-700 transition"
                          >
                            {rec.tour.title}
                          </Link>
                        </h4>
                        <p className="text-[11px] text-slate-500 mb-2">
                          {rec.tour.destinations.join(', ')} • {rec.tour.durationDays} ngày • Khởi hành:{' '}
                          {formatDateDisplay(rec.tour.departureAtUtc)}
                        </p>
                        <p className="mb-2 text-[11px] font-semibold text-slate-600">
                          Còn {rec.tour.remainingSlots ?? 0} chỗ
                        </p>
                        {rec.matchingReasons.length > 0 && <ul className="mb-2 space-y-1">
                          {rec.matchingReasons.map((reason, i) => (
                            <li key={i} className="flex items-start gap-1 text-[11px] text-teal-800">
                              <span className="material-symbols-outlined text-xs text-teal-600 mt-0.5">
                                verified
                              </span>
                              <span>{formatMatchingReason(reason)}</span>
                            </li>
                          ))}
                        </ul>}
                      </div>

                      <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                        <span className="text-sm font-black text-teal-700">
                          {formatVndPrice(rec.tour.basePrice)}
                        </span>
                        <Link
                          href={`/tours/${encodeURIComponent(rec.tour.tourId)}${isDemo ? '?demo=1' : ''}`}
                          className="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-700 hover:bg-teal-600 hover:text-white transition"
                        >
                          Xem chi tiết
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {onPageChange && totalPages > 1 && (
                <div className="mt-5 flex items-center justify-center gap-3">
                  <button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)} className="rounded-lg border px-3 py-1 text-xs font-bold disabled:opacity-40">Trang trước</button>
                  <button type="button" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)} className="rounded-lg border px-3 py-1 text-xs font-bold disabled:opacity-40">Trang sau</button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
