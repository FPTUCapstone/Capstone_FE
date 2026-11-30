import React, { useMemo, useState } from 'react';
import type { WeatherSafetyReview, WeatherSafetyReviewStatus } from '../types';
import { WeatherSafetyReviewStatusBadge } from './WeatherSafetyReviewStatusBadge';
import { ReviewDeadline } from './ReviewDeadline';
import { departureStatusLabel } from '@/features/operator/tours/emergency/departureStatusLabel';
import { weatherEventTypeLabel } from '../weatherLabels';

interface WeatherSafetyReviewListProps {
  reviews: WeatherSafetyReview[];
  summaryReviews?: WeatherSafetyReview[];
  selectedFilter: 'ALL' | WeatherSafetyReviewStatus;
  onFilterChange: (filter: 'ALL' | WeatherSafetyReviewStatus) => void;
  onSelectReview: (reviewId: number) => void;
}

const FILTER_OPTIONS: Array<{ key: 'ALL' | WeatherSafetyReviewStatus; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PendingAcknowledgement', label: 'Chờ xác nhận' },
  { key: 'Escalated', label: 'Quá hạn xác nhận' },
  { key: 'Acknowledged', label: 'Đã xem' },
  { key: 'Closed', label: 'Đã đóng' },
];

function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getRiskBarClass(review: WeatherSafetyReview): string {
  if (review.status === 'Escalated') {
    return 'bg-[#C8233F]';
  }
  if (review.status === 'PendingAcknowledgement') {
    return (review.officialVietnamRiskLevel ?? 0) >= 4 ? 'bg-[#C2410C]' : 'bg-[#D97706]';
  }
  return 'bg-[#174B4A]';
}

export function WeatherSafetyReviewList({
  reviews,
  summaryReviews,
  selectedFilter,
  onFilterChange,
  onSelectReview,
}: WeatherSafetyReviewListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [renderNow] = useState(() => Date.now());
  const kpiSource = summaryReviews ?? reviews;

  const stats = useMemo(() => {
    const needAction = kpiSource.filter(
      (r) => r.status === 'PendingAcknowledgement' || r.status === 'Escalated'
    ).length;
    const escalated = kpiSource.filter((r) => r.status === 'Escalated').length;
    const activeTours = kpiSource.filter((r) => {
      if (r.status === 'Closed' || r.scheduleStatus !== 'Scheduled') return false;
      const start = Date.parse(r.scheduleStartAtUtc);
      const end = Date.parse(r.scheduleEndAtUtc);
      return Number.isFinite(start) && Number.isFinite(end) && start <= renderNow && renderNow < end;
    }).length;
    const reviewedOrClosed = kpiSource.filter(
      (r) => r.status === 'Acknowledged' || r.status === 'Closed'
    ).length;

    return { needAction, escalated, activeTours, reviewedOrClosed, total: kpiSource.length };
  }, [kpiSource, renderNow]);

  const displayedReviews = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return reviews.filter((r) => {
      if (selectedFilter !== 'ALL' && r.status !== selectedFilter) return false;
      if (query) {
        const haystack = [
          `HS-${r.id}`,
          String(r.id),
          r.tourTitle,
          r.affectedAreaSummary,
          r.description,
          weatherEventTypeLabel(r.eventType),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [reviews, selectedFilter, searchQuery]);

  return (
    <div className="space-y-5">
      {/* 3 Coastal Summary KPI Cards matching UC-39 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#DCE2DD] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
            Cần xác nhận tiếp nhận
          </p>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-black text-[#1C2928]">{stats.needAction}</p>
            <p className="text-[11px] font-medium text-[#C8233F]">
              {stats.escalated} quá hạn SLA
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#DCE2DD] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
            Tour đang diễn ra
          </p>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-black text-[#0E9F6E]">{stats.activeTours}</p>
            <p className="text-[11px] font-medium text-[#0E7A56]">
              {stats.activeTours > 0 ? 'Có khách trên hành trình' : 'Chưa có đoàn đang chạy'}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#DCE2DD] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
            Hồ sơ đã xem / đóng
          </p>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-black text-[#174B4A]">{stats.reviewedOrClosed}</p>
            <p className="text-[11px] text-[#5B6E69]">Tổng {stats.total} cảnh báo</p>
          </div>
        </div>
      </div>

      {/* Unified Coastal Table Card */}
      <div className="overflow-hidden rounded-2xl border border-[#DCE2DD] bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-[#ECEFE9] p-4 lg:flex-row lg:items-center lg:justify-between">
          <nav
            className="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Lọc theo trạng thái cảnh báo"
          >
            {FILTER_OPTIONS.map((option) => {
              const isSelected = selectedFilter === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  aria-label={option.label}
                  onClick={() => onFilterChange(option.key)}
                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    isSelected
                      ? 'bg-[#174B4A] text-white shadow-2xs'
                      : 'bg-[#F7F5EF] text-[#536560] hover:bg-[#E8F0EA] hover:text-[#174B4A]'
                  }`}
                >
                  <span>{option.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="relative w-full lg:w-64">
            <span
              className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#5B6E69]"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tour hoặc khu vực..."
              aria-label="Tìm cảnh báo theo tour hoặc khu vực"
              className="w-full rounded-xl border border-[#DCE2DD] bg-[#FAF9F5] py-2 pl-9 pr-3 text-xs text-[#1C2928] placeholder:text-[#7A8B86] focus:border-[#174B4A] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20"
            />
          </div>
        </div>

        {displayedReviews.length === 0 ? (
          <div className="py-12 px-4 text-center text-sm text-[#5B6E69]">
            Không có cảnh báo thời tiết nào trong mục này.
          </div>
        ) : (
          <>
            {/* Responsive Single-DOM Coastal Table matching OperatorCouponListView */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#ECEFE9] bg-[#FAF9F5] text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
                    <th className="py-3 px-4">Hồ sơ &amp; Tour</th>
                    <th className="py-3 px-4">Hiện tượng thời tiết</th>
                    <th className="py-3 px-4">Mức rủi ro &amp; Hạn SLA</th>
                    <th className="py-3 px-4">Khởi hành</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE9]">
                  {displayedReviews.map((review) => {
                    const risk = review.officialVietnamRiskLevel;
                    const progressPct = risk !== null ? Math.min(100, Math.max(20, risk * 20)) : 25;

                    return (
                      <tr
                        key={review.id}
                        onClick={() => onSelectReview(review.id)}
                        className="cursor-pointer transition hover:bg-[#FAF9F5]"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="inline-block shrink-0 whitespace-nowrap rounded-lg border border-[#DCE2DD] bg-[#E8F0EA]/60 px-2 py-0.5 font-mono text-[11px] font-bold text-[#174B4A]">
                              #{review.id}
                            </span>
                            <span className="font-bold text-[#1C2928] line-clamp-1">
                              {review.tourTitle}
                            </span>
                          </div>
                          {review.affectedAreaSummary && (
                            <div className="mt-1 text-[11px] text-[#5B6E69]">
                              {review.affectedAreaSummary}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[#1C2928] line-clamp-1">
                            {review.description || weatherEventTypeLabel(review.eventType)}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#5B6E69]">
                            {review.originalAuthority || weatherEventTypeLabel(review.eventType)}
                            {review.isWithdrawn && (
                              <span className="ml-1.5 inline-flex items-center gap-1 whitespace-nowrap rounded bg-[#F7F5EF] px-1.5 py-0.5 font-semibold text-[#92400E]">
                                Cảnh báo đã được nhà cung cấp rút lại
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 w-56">
                          <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-bold">
                            <span className="text-[#1C2928]">
                              {risk !== null ? `Cấp ${risk}` : 'Chưa phân cấp'}
                            </span>
                            <ReviewDeadline
                              deadlineUtc={review.acknowledgementDeadlineUtc}
                              status={review.status}
                              compact
                            />
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECEFE9]">
                            <div
                              className={`h-full rounded-full ${getRiskBarClass(review)}`}
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-semibold text-[#1C2928]">
                            {formatShortDate(review.scheduleStartAtUtc)}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#5B6E69]">
                            {departureStatusLabel(review.scheduleStatus)}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <WeatherSafetyReviewStatusBadge status={review.status} />
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectReview(review.id);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2DD] bg-white px-3 py-1.5 font-bold text-[#1C2928] transition hover:border-[#174B4A] hover:text-[#174B4A]"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              edit_square
                            </span>
                            <span>Xử lý</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-[#ECEFE9] px-4 py-3 text-[11px] text-[#5B6E69]">
              <span>Hiển thị {displayedReviews.length} cảnh báo an toàn</span>
              <span>Cập nhật thời gian thực</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
