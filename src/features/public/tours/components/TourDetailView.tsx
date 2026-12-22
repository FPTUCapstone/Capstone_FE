/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import type { TourMarketComparisonDto } from '../types/marketPrice';
import type { TourDetailDto, TourScheduleDto } from '../types/tour';
import { getTourMarketPrices } from '../services/tourMarketPriceApi';
import { describeCancellationRules } from '../services/tourDetailResponse';
import { TourMarketComparisonPanel } from './TourMarketComparisonPanel';
import {
  APPLIED_CANCELLATION_POLICY_LINES,
  APPLIED_CANCELLATION_SUMMARY,
} from '@/features/bookings/utils/refundTierNotice';
import { formatDateDisplay, formatDateTimeVietnam, formatVndPrice, localizeTourCategory } from '../utils/tourQuery';
import { summarizeTourCancellation } from '../utils/tourRouteMap';
import { summarizeTourItinerary, TourItinerarySection } from './TourItinerarySection';
import { ROUTES } from '@/lib/routes';
import { isBookableSchedule, scheduleAvailabilityText, scheduleBookingBlockLabel } from '../utils/scheduleAvailability';
import {
  canAccessTravelerActions,
  getRoleDisplayLabel,
  getWorkspaceActionMeta,
  type RoleNavigationContext,
} from '@/features/auth/routing/roleNavigation';

interface TourDetailViewProps {
  tour: TourDetailDto;
  onBackToResults?: () => void;
  isAuthenticated?: boolean;
  userContext?: RoleNavigationContext | null;
}

/**
 * A departure can be chosen when the server says it is bookable (real data). Demo fixtures carry no such flag, so
 * they fall back to the old rule. Unknown capacity and closed registration are never selectable.
 */
const isSelectable = isBookableSchedule;

/** Whether enough travellers have paid for the operator to run the departure. */
function departureGuaranteeLabel(schedule: TourScheduleDto): { text: string; guaranteed: boolean } | null {
  if (schedule.isDepartureGuaranteed === undefined || (schedule.minimumCapacity ?? 1) <= 1) return null;
  if (schedule.isDepartureGuaranteed) return { text: 'Đã đủ khách khởi hành', guaranteed: true };
  const needed = schedule.participantsNeededForGuarantee ?? 0;
  return { text: `Cần thêm ${needed} khách để chắc chắn khởi hành`, guaranteed: false };
}

function scheduleAvailabilityLabel(schedule: TourScheduleDto): { text: string; warning: boolean } {
  return { text: scheduleAvailabilityText(schedule), warning: !isSelectable(schedule) };
}

export function TourDetailView({ tour, onBackToResults, isAuthenticated, userContext }: TourDetailViewProps) {
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>(() => {
    const available = tour.schedules.find(isSelectable);
    return available ? available.scheduleId : tour.schedules[0]?.scheduleId ?? '';
  });

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [marketAttempt, setMarketAttempt] = useState(0);
  const [marketState, setMarketState] = useState<
    | { key: string; status: 'success'; data: TourMarketComparisonDto }
    | { key: string; status: 'error'; error: string }
    | null
  >(null);
  const selectedSchedule: TourScheduleDto | undefined = tour.schedules.find(
    (s) => s.scheduleId === selectedScheduleId,
  );

  const hasAvailableSchedules = tour.hasBookableSchedule ?? tour.schedules.some(isSelectable);
  const isCurrentScheduleAvailable = selectedSchedule !== undefined && isSelectable(selectedSchedule);
  const bookableScheduleCount = tour.schedules.filter(isSelectable).length;

  // Real data carries the meeting point per departure: never borrow another departure's. Demo data has a
  // single tour-level meeting point.
  const meetingPoint =
    selectedSchedule?.bookable !== undefined ? selectedSchedule.meetingPoint : tour.meetingPoint;
  // Real bookings always follow the BR-135 policy (see APPLIED_CANCELLATION_POLICY_LINES); the
  // operator's template is only shown for demo fixtures, which have no Backend booking behind them.
  const isRealTour = tour.schedules.some((schedule) => schedule.bookable !== undefined);
  const isNumericTourId = /^\d{1,19}$/.test(tour.tourId);
  const shouldFetchMarket = isRealTour && isNumericTourId;
  const marketCycleKey = shouldFetchMarket ? `${tour.tourId}:${marketAttempt}` : '';

  useEffect(() => {
    if (!marketCycleKey) return;

    const controller = new AbortController();

    getTourMarketPrices(tour.tourId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setMarketState({ key: marketCycleKey, status: 'success', data });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setMarketState({
          key: marketCycleKey,
          status: 'error',
          error:
            err instanceof Error && err.message
              ? err.message
              : 'Không thể tải dữ liệu so sánh giá với các nơi bán tour khác.',
        });
      });

    return () => controller.abort();
  }, [tour.tourId, marketCycleKey]);

  const activeMarketState = marketCycleKey && marketState?.key === marketCycleKey ? marketState : null;
  const marketComparison = activeMarketState?.status === 'success' ? activeMarketState.data : null;
  const marketError = activeMarketState?.status === 'error' ? activeMarketState.error : null;
  const marketLoading = Boolean(marketCycleKey) && activeMarketState === null;
  const cancellationLines = isRealTour
    ? [...APPLIED_CANCELLATION_POLICY_LINES]
    : tour.cancellationRules ? describeCancellationRules(tour.cancellationRules) : [];
  const cancellationSummary = isRealTour
    ? APPLIED_CANCELLATION_SUMMARY
    : summarizeTourCancellation(tour.cancellationRules);

  const { totalStops, formattedVisitDuration } = summarizeTourItinerary(tour.itinerary);

  const showSelfGuidedLink = canAccessTravelerActions(
    userContext ? 'authenticated' : 'unauthenticated',
    userContext,
  );

  // Images for asymmetric gallery & lightbox
  const images = tour.images && tour.images.length > 0 ? tour.images : [];
  const safeImageIndex = images.length > 0 ? ((activeImageIndex % images.length) + images.length) % images.length : 0;
  const mainImage = images[safeImageIndex] || images[0] || null;
  const sideImage1 = images.length > 1 ? images[(safeImageIndex + 1) % images.length] : null;
  const sideImage2 = images.length > 2 ? images[(safeImageIndex + 2) % images.length] : null;

  const parseBulletLines = (text?: string | null) =>
    text
      ? text
          .split(/\r?\n/)
          .map((line) => line.trim().replace(/^[-•*]\s*/, '').trim())
          .filter((line) => line.length > 0)
      : [];
  const highlightLines = parseBulletLines(tour.highlights);
  const travellerNoticeLines = parseBulletLines(tour.travellerRequirements);

  const handlePrevImage = () => {
    if (images.length <= 1) return;
    setActiveImageIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const handleNextImage = () => {
    if (images.length <= 1) return;
    setActiveImageIndex((prev) => (prev + 1) % images.length);
  };

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxOpen(false);
      } else if (event.key === 'ArrowLeft' && images.length > 1) {
        setActiveImageIndex((prev) => (prev - 1 + images.length) % images.length);
      } else if (event.key === 'ArrowRight' && images.length > 1) {
        setActiveImageIndex((prev) => (prev + 1) % images.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, images.length]);

  return (
    <article aria-labelledby="tour-detail-title" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Top Breadcrumb & Back action (aligned with Itinerary Detail) */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Đường dẫn điều hướng" className="flex flex-wrap items-center gap-2 text-xs text-[#5B6E69]">
          <Link href={ROUTES.home} className="transition hover:text-[#174B4A]">
            Trang chủ
          </Link>
          <span aria-hidden="true" className="text-[#DCE2DD]">/</span>
          <Link href="/tours" className="transition hover:text-[#174B4A]">
            Khám phá tour
          </Link>
          <span aria-hidden="true" className="text-[#DCE2DD]">/</span>
          {tour.destinations.length > 0 && (
            <>
              <span>{tour.destinations[0]}</span>
              <span aria-hidden="true" className="text-[#DCE2DD]">/</span>
            </>
          )}
          <span className="font-semibold text-[#1C2928] line-clamp-1 max-w-[200px] sm:max-w-xs">
            {tour.title}
          </span>
        </nav>

        {onBackToResults ? (
          <button
            type="button"
            onClick={onBackToResults}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1C2928] shadow-2xs transition hover:border-[#174B4A]/40 hover:bg-[#E8F0EA]/40 hover:text-[#174B4A]"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">arrow_back</span>
            <span>Quay lại kết quả tìm kiếm</span>
          </button>
        ) : (
          <Link
            href="/tours"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1C2928] shadow-2xs transition hover:border-[#174B4A]/40 hover:bg-[#E8F0EA]/40 hover:text-[#174B4A]"
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">arrow_back</span>
            <span>Quay lại kết quả tìm kiếm</span>
          </Link>
        )}
      </div>

      {/* Demo Mode Notice */}
      {tour.isDemo && (
        <div className="mb-5 flex items-center gap-2.5 rounded-2xl border border-amber-300/80 bg-[#FEF3E2] p-4 text-xs font-semibold text-amber-950 shadow-2xs">
          <span className="material-symbols-outlined text-lg text-[#D97706]" aria-hidden="true">info</span>
          <span>
            CHẾ ĐỘ MÔ PHỎNG (DEMO ONLY) — Đang hiển thị giao diện mẫu chi tiết tour trong thời gian hoàn tất kết nối.
          </span>
        </div>
      )}

      {/* Journey Identity Header Card (aligned with ViewSuggestedItineraryPage) */}
      <header className="mb-6 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-2xs sm:p-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F0EA] px-2.5 py-0.5 text-xs font-bold text-[#174B4A]">
            <span className="material-symbols-outlined text-xs" aria-hidden="true">tour</span>
            <span>Tour trọn gói có hướng dẫn</span>
          </span>

          {tour.destinations.map((dest) => (
            <span
              key={dest}
              className="inline-flex items-center gap-1 rounded-full border border-[#DCE2DD] bg-[#FBF9F4] px-2.5 py-0.5 text-xs font-semibold text-[#174B4A]"
            >
              <span className="material-symbols-outlined text-xs" aria-hidden="true">location_on</span>
              <span>{dest}</span>
            </span>
          ))}

          <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F5EF] px-2.5 py-0.5 text-xs font-semibold text-[#5B6E69]">
            <span className="material-symbols-outlined text-xs" aria-hidden="true">schedule</span>
            <span>Thời lượng: {tour.durationDays} ngày</span>
          </span>

          {tour.category && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F5EF] px-2.5 py-0.5 text-xs font-semibold text-[#5B6E69]">
              <span className="material-symbols-outlined text-xs" aria-hidden="true">category</span>
              <span>{localizeTourCategory(tour.category)}</span>
            </span>
          )}

          {tour.aggregateRating !== null && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3E2] px-2.5 py-0.5 text-xs font-bold text-[#995436]">
              <span className="material-symbols-outlined text-xs text-[#D97706]" aria-hidden="true">star</span>
              <span>
                {tour.aggregateRating.toFixed(1)} ({tour.reviewCount} đánh giá)
              </span>
            </span>
          )}
        </div>

        <h1
          id="tour-detail-title"
          className="mb-3 text-2xl font-black tracking-tight text-[#1C2928] sm:text-3xl lg:text-4xl"
        >
          {tour.title}
        </h1>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#5B6E69] sm:text-sm">
          <span className="flex items-center gap-1.5 font-medium">
            <span className="material-symbols-outlined text-base text-[#174B4A]" aria-hidden="true">verified</span>
            <span>
              Đơn vị tổ chức tour: <strong className="text-[#1C2928]">{tour.operatorName}</strong>
            </span>
          </span>
          {tour.operatorContact && (
            <span>| Liên hệ: {tour.operatorContact}</span>
          )}
          <span aria-hidden="true" className="hidden text-[#DCE2DD] sm:inline">•</span>
          <span className="text-xs text-[#5B6E69]">Giờ khởi hành theo giờ Việt Nam (UTC+7)</span>
        </div>
      </header>

      {/* Adaptive Photo Gallery: 1 photo full-width, 2 photos 7/5 split, 3+ photos 8/4 asymmetric */}
      <div className="mb-6 overflow-hidden rounded-3xl border border-[#DCE2DD] bg-white shadow-2xs">
        {images.length > 0 ? (
          <div className="grid grid-cols-1 gap-2 bg-[#EFECE4]/50 p-2 md:grid-cols-12">
            {/* Main Featured Photo */}
            <div
              className={`relative aspect-16/10 overflow-hidden rounded-2xl bg-[#E8EDE9] md:aspect-auto md:h-[420px] ${
                images.length === 1
                  ? 'md:col-span-12'
                  : images.length === 2
                    ? 'md:col-span-7'
                    : 'md:col-span-8'
              }`}
            >
              <img
                src={mainImage || ''}
                alt={tour.imageDetails?.[safeImageIndex]?.altText || `${tour.title} - Ảnh tiêu biểu`}
                onClick={() => setLightboxOpen(true)}
                className="h-full w-full cursor-pointer object-cover transition-transform duration-500 hover:scale-102"
              />
              <div className="absolute top-3 left-3 rounded-lg bg-[#0C2423]/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                {tour.imageDetails?.[safeImageIndex]?.caption || 'Ảnh tiêu biểu'}
              </div>
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevImage}
                    aria-label="Ảnh trước"
                    className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#0C2423]/65 text-white backdrop-blur-xs transition hover:bg-[#0C2423]/85"
                  >
                    <span className="material-symbols-outlined text-xl" aria-hidden="true">chevron_left</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNextImage}
                    aria-label="Ảnh tiếp theo"
                    className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#0C2423]/65 text-white backdrop-blur-xs transition hover:bg-[#0C2423]/85"
                  >
                    <span className="material-symbols-outlined text-xl" aria-hidden="true">chevron_right</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label="Mở thư viện ảnh"
                    className="absolute right-3 bottom-3 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#0C2423]/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs transition hover:bg-[#0C2423]/90"
                  >
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">photo_library</span>
                    <span>{safeImageIndex + 1} / {images.length}</span>
                  </button>
                </>
              )}
            </div>

            {/* Supporting Images Column — only rendered when there are 2+ photos */}
            {images.length === 2 && sideImage1 ? (
              <div className="hidden h-[420px] md:col-span-5 md:flex">
                <button
                  type="button"
                  onClick={() => setActiveImageIndex((safeImageIndex + 1) % images.length)}
                  className="group relative h-full w-full cursor-pointer overflow-hidden rounded-2xl bg-[#E8EDE9]"
                  aria-label="Xem ảnh phụ 1"
                >
                  <img
                    src={sideImage1}
                    alt=""
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-[#0C2423]/10 transition-colors group-hover:bg-transparent" />
                </button>
              </div>
            ) : images.length >= 3 ? (
              <div className="hidden h-[420px] flex-col gap-2 md:col-span-4 md:flex">
                {sideImage1 && (
                  <button
                    type="button"
                    onClick={() => setActiveImageIndex((safeImageIndex + 1) % images.length)}
                    className="group relative flex-1 cursor-pointer overflow-hidden rounded-2xl bg-[#E8EDE9]"
                    aria-label="Xem ảnh phụ 1"
                  >
                    <img
                      src={sideImage1}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-[#0C2423]/10 transition-colors group-hover:bg-transparent" />
                  </button>
                )}

                {sideImage2 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (images.length > 3) {
                        setLightboxOpen(true);
                      } else {
                        setActiveImageIndex((safeImageIndex + 2) % images.length);
                      }
                    }}
                    className="group relative flex-1 cursor-pointer overflow-hidden rounded-2xl bg-[#E8EDE9]"
                    aria-label={images.length > 3 ? `Xem tất cả ${images.length} ảnh` : 'Xem ảnh phụ 2'}
                  >
                    <img
                      src={sideImage2}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-[#0C2423]/10 transition-colors group-hover:bg-transparent" />
                    {images.length > 3 && (
                      <div className="absolute inset-0 flex items-center justify-center bg-[#0C2423]/55 text-xs font-bold text-white backdrop-blur-xs">
                        +{images.length - 3} ảnh khác
                      </div>
                    )}
                  </button>
                )}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex h-72 w-full items-center justify-center bg-[#E8EDE9] text-[#5B6E69]">
            <span className="material-symbols-outlined text-6xl" aria-hidden="true">landscape</span>
          </div>
        )}

        {/* Horizontal Thumbnail Selector */}
        {images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto border-t border-[#DCE2DD] bg-white p-3">
            {images.map((img, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveImageIndex(idx)}
                aria-label={`Xem ảnh ${idx + 1}`}
                className={`relative h-14 w-20 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 transition ${
                  idx === safeImageIndex
                    ? 'border-[#174B4A] ring-2 ring-[#E8F0EA]'
                    : 'border-transparent opacity-70 hover:opacity-100'
                }`}
              >
                <img src={img} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox Modal */}
      {lightboxOpen && images.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Thư viện ảnh tour"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-slate-900 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3 text-white">
              <div className="min-w-0 pr-4">
                <p className="truncate text-xs sm:text-sm font-bold">
                  {tour.imageDetails?.[safeImageIndex]?.caption || tour.title}
                </p>
                <p className="text-[11px] text-slate-400">
                  Ảnh {safeImageIndex + 1} / {images.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Đóng thư viện ảnh"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-slate-800 text-slate-200 transition hover:bg-slate-700 hover:text-white"
              >
                <span className="material-symbols-outlined text-xl" aria-hidden="true">close</span>
              </button>
            </div>
            <div className="relative flex flex-1 items-center justify-center bg-black/40 p-3 sm:p-6">
              <img
                src={mainImage || ''}
                alt={tour.imageDetails?.[safeImageIndex]?.altText || `${tour.title} - Ảnh ${safeImageIndex + 1}`}
                className="max-h-[62vh] w-auto max-w-full rounded-xl object-contain"
              />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevImage}
                    aria-label="Ảnh trước trong thư viện"
                    className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-slate-900/75 text-white transition hover:bg-slate-800"
                  >
                    <span className="material-symbols-outlined text-2xl" aria-hidden="true">chevron_left</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNextImage}
                    aria-label="Ảnh tiếp theo trong thư viện"
                    className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-slate-900/75 text-white transition hover:bg-slate-800"
                  >
                    <span className="material-symbols-outlined text-2xl" aria-hidden="true">chevron_right</span>
                  </button>
                </>
              )}
            </div>
            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto border-t border-slate-800 bg-slate-900/95 p-3">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    aria-label={`Chọn ảnh ${idx + 1} trong thư viện`}
                    className={`relative h-14 w-20 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 transition ${
                      idx === safeImageIndex
                        ? 'border-teal-400 ring-2 ring-teal-400/40'
                        : 'border-transparent opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img src={img} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Unified 4-Cell Summary Strip (mirroring ItinerarySummaryCards) */}
      <div className="mb-5 overflow-hidden rounded-2xl border border-[#DCE2DD] bg-[#DCE2DD]/80 shadow-2xs">
        <div className="grid grid-cols-1 gap-px sm:grid-cols-2 lg:grid-cols-4">
          <div className="bg-white p-4">
            <p className="text-xs font-semibold text-[#5B6E69]">Thời lượng &amp; Lộ trình</p>
            <p className="mt-1.5 text-lg font-bold tracking-tight text-[#1C2928]">
              {tour.durationDays} ngày
            </p>
            <p className="mt-1 text-[11px] text-[#5B6E69]">
              {totalStops > 0
                ? `${totalStops} điểm dừng${formattedVisitDuration ? ` • ${formattedVisitDuration} tại điểm` : ''}`
                : tour.itinerary.length > 0
                ? `${tour.itinerary.length} ngày khám phá`
                : 'Lộ trình đang cập nhật'}
            </p>
          </div>

          <div className="bg-white p-4">
            <p className="text-xs font-semibold text-[#5B6E69]">Khởi hành gần nhất</p>
            <p className="mt-1.5 text-lg font-bold tracking-tight text-[#1C2928]">
              {formatDateDisplay((tour.schedules.find(isSelectable) ?? tour.schedules[0])?.startDatetime || null)}
            </p>
            <p className="mt-1 text-[11px] text-[#5B6E69]">
              {bookableScheduleCount > 0
                ? `${bookableScheduleCount} lịch khởi hành đang mở bán`
                : 'Hiện chưa có lịch mở bán'}
            </p>
          </div>

          <div className="bg-white p-4">
            <p className="text-xs font-semibold text-[#5B6E69]">Hoàn hủy &amp; Thanh toán</p>
            <p className="mt-1.5 text-base font-bold leading-snug text-[#1C2928]">
              {cancellationSummary}
            </p>
            <p className="mt-1 text-[11px] text-[#5B6E69]">
              {tour.allowDeposit && tour.depositPercent && tour.balanceDueDaysBeforeDeparture
                ? `Hỗ trợ đặt cọc ${tour.depositPercent}%`
                : 'Thanh toán ký quỹ an toàn'}
            </p>
          </div>

          <div className="bg-[#E8F0EA]/45 p-4">
            <p className="text-xs font-semibold text-[#174B4A]">Phạm vi dịch vụ</p>
            <p className="mt-1.5 text-base font-bold leading-snug text-[#174B4A]">
              Tour kiểm duyệt trọn gói
            </p>
            <p className="mt-1 text-[11px] text-[#5B6E69]">
              Vận hành bởi {tour.operatorName} • Lịch cố định
            </p>
          </div>
        </div>
      </div>

      {/* Scope Alignment Strip (Guided Tour vs Self-Guided Itinerary) */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE2DD] bg-[#FBF9F4] px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-[#5B6E69]">
          <span className="material-symbols-outlined text-[18px] text-[#174B4A]" aria-hidden="true">
            verified_user
          </span>
          <span>
            <strong className="text-[#1C2928]">Phạm vi tour:</strong> Lộ trình, giờ khởi hành và dịch vụ đi kèm được đơn vị lữ hành tổ chức trọn gói theo lịch cố định.
          </span>
        </div>
        {showSelfGuidedLink && (
          <Link
            href={ROUTES.plan}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#C2D6CC] bg-white px-3 py-1.5 font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA]"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              calendar_month
            </span>
            <span>Muốn tự thiết kế chuyến đi? Lập lịch trình riêng</span>
          </Link>
        )}
      </div>

      {/* Accessible Section Navigation Anchors Bar */}
      <nav
        aria-label="Điều hướng phân đoạn tour"
        className="sticky top-20 z-10 mb-8 flex items-center gap-2 overflow-x-auto rounded-2xl border border-[#DCE2DD] bg-white/95 p-2 shadow-2xs backdrop-blur-md"
      >
        <a
          href="#section-description"
          className="whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold text-[#1C2928] transition hover:bg-[#E8F0EA] hover:text-[#174B4A]"
        >
          Tổng quan
        </a>
        {travellerNoticeLines.length > 0 && (
          <a
            href="#section-notes"
            className="whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold text-[#995436] transition hover:bg-[#FEF3E2]"
          >
            Lưu ý
          </a>
        )}
        <a
          href="#section-itinerary"
          className="whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold text-[#1C2928] transition hover:bg-[#E8F0EA] hover:text-[#174B4A]"
        >
          Lịch trình &amp; Bản đồ
        </a>
        <a
          href="#section-inclusions"
          className="whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold text-[#1C2928] transition hover:bg-[#E8F0EA] hover:text-[#174B4A]"
        >
          Bao gồm
        </a>
        <a
          href="#section-price-comparison"
          className="whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold text-[#174B4A] transition hover:bg-[#E8F0EA]"
        >
          So sánh giá
        </a>
        <a
          href="#section-policy"
          className="whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold text-[#1C2928] transition hover:bg-[#E8F0EA] hover:text-[#174B4A]"
        >
          Chính sách
        </a>
        <a
          href="#section-reviews"
          className="whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold text-[#1C2928] transition hover:bg-[#E8F0EA] hover:text-[#174B4A]"
        >
          Đánh giá
        </a>
      </nav>

      {/* 2-Column Responsive Body (68% Main Content + 32% Sticky Sidebar) */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Column (68% ~ lg:col-span-8): Sections */}
        <div className="space-y-8 lg:col-span-8">
          {/* Section 1: Overview */}
          <section
            id="section-description"
            aria-labelledby="heading-description"
            className="scroll-mt-28 rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-2xs sm:p-8"
          >
            <h2 id="heading-description" className="mb-4 text-lg font-bold text-[#1C2928] sm:text-xl">
              Giới Thiệu Chuyến Đi
            </h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-[#384945]">
              {tour.description}
            </p>

            {highlightLines.length > 0 && (
              <div className="mt-5 rounded-2xl border border-amber-200/90 bg-[#FEF3E2]/70 p-4">
                <strong className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#995436]">
                  <span className="material-symbols-outlined text-base text-[#D97706]" aria-hidden="true">auto_awesome</span>
                  <span>Điểm nổi bật</span>
                </strong>
                {highlightLines.length > 1 ? (
                  <ul className="space-y-1.5 text-xs leading-relaxed text-[#5C3A21] sm:text-sm">
                    {highlightLines.map((line, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="material-symbols-outlined mt-0.5 text-sm text-[#D97706]" aria-hidden="true">star</span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="whitespace-pre-line text-xs leading-relaxed text-[#5C3A21] sm:text-sm">
                    {highlightLines[0]}
                  </p>
                )}
              </div>
            )}

            {travellerNoticeLines.length > 0 && (
              <div id="section-notes" className="mt-4 scroll-mt-28 rounded-2xl border border-amber-300/80 bg-[#FEF3E2]/55 p-4">
                <strong className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#995436]">
                  <span className="material-symbols-outlined text-base text-[#D97706]" aria-hidden="true">tips_and_updates</span>
                  <span>Lưu ý &amp; Yêu cầu đối với du khách</span>
                </strong>
                {travellerNoticeLines.length > 1 ? (
                  <ul className="space-y-1.5 text-xs leading-relaxed text-[#384945] sm:text-sm">
                    {travellerNoticeLines.map((line, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="material-symbols-outlined mt-0.5 text-sm text-[#D97706]" aria-hidden="true">check_circle</span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="whitespace-pre-line text-xs leading-relaxed text-[#384945] sm:text-sm">
                    {travellerNoticeLines[0]}
                  </p>
                )}
              </div>
            )}

            {meetingPoint && (
              <div className="mt-6 flex items-start gap-3 rounded-2xl border border-[#C2D6CC] bg-[#E8F0EA]/60 p-4">
                <span className="material-symbols-outlined mt-0.5 text-xl text-[#174B4A]" aria-hidden="true">
                  pin_drop
                </span>
                <div>
                  <strong className="block text-xs font-bold text-[#1C2928]">Điểm hẹn tập trung:</strong>
                  <span className="text-xs text-[#384945]">{meetingPoint}</span>
                  {selectedSchedule?.meetingLatitude != null && selectedSchedule?.meetingLongitude != null && (
                    <span className="mt-0.5 block font-mono text-[11px] text-[#5B6E69]">
                      Tọa độ: {selectedSchedule.meetingLatitude.toFixed(5)}, {selectedSchedule.meetingLongitude.toFixed(5)}
                    </span>
                  )}
                </div>
              </div>
            )}
          </section>

          <TourItinerarySection itinerary={tour.itinerary} selectedSchedule={selectedSchedule} />

          {/* Section 3: Inclusions and Exclusions */}
          <section
            id="section-inclusions"
            aria-labelledby="heading-inclusions"
            className="scroll-mt-28 rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-2xs sm:p-8"
          >
            <h2 id="heading-inclusions" className="mb-6 text-lg font-bold text-[#1C2928] sm:text-xl">
              Dịch Vụ Bao Gồm &amp; Không Bao Gồm
            </h2>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {/* Inclusions */}
              <div className="rounded-2xl border border-[#C2D6CC] bg-[#E8F0EA]/40 p-5">
                <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-[#174B4A]">
                  <span className="material-symbols-outlined text-base" aria-hidden="true">check_circle</span>
                  <span>Bao gồm trong tour</span>
                </h3>
                {tour.inclusions.length > 0 ? (
                  <ul className="space-y-2">
                    {tour.inclusions.map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-[#1C2928]">
                        <span className="material-symbols-outlined mt-0.5 text-xs text-[#0E9F6E]" aria-hidden="true">
                          done
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#5B6E69]">Đơn vị tổ chức tour chưa cung cấp thông tin này.</p>
                )}
              </div>

              {/* Exclusions */}
              <div className="rounded-2xl border border-[#DCE2DD] bg-[#FBF9F4] p-5">
                <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-[#384945]">
                  <span className="material-symbols-outlined text-base text-[#5B6E69]" aria-hidden="true">cancel</span>
                  <span>Không bao gồm</span>
                </h3>
                {tour.exclusions.length > 0 ? (
                  <ul className="space-y-2">
                    {tour.exclusions.map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-[#5B6E69]">
                        <span className="material-symbols-outlined mt-0.5 text-xs text-[#8E9E9B]" aria-hidden="true">
                          close
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#5B6E69]">Đơn vị tổ chức tour chưa cung cấp thông tin này.</p>
                )}
              </div>
            </div>
          </section>

          {/* Section 3.5: External Market Price Comparison */}
          <section
            id="section-price-comparison"
            aria-labelledby="heading-price-comparison"
            className="scroll-mt-28 rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-2xs sm:p-8"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="heading-price-comparison" className="text-lg font-bold text-[#1C2928] sm:text-xl">
                  So Sánh Giá Với Các Nơi Bán Tour Khác
                </h2>
                <p className="mt-0.5 text-xs text-[#5B6E69]">
                  Đối chiếu giá tour trên TripMate với các gói tương đương từ Klook, Traveloka, iVIVU, GetYourGuide và các hãng lữ hành khác.
                </p>
              </div>
            </div>

            <TourMarketComparisonPanel
              tourTitle={marketComparison?.tourTitle ?? tour.title}
              destinations={marketComparison?.destinations ?? tour.destinations}
              durationDays={marketComparison?.durationDays ?? tour.durationDays}
              tripMatePrice={selectedSchedule?.price ?? marketComparison?.tripMatePrice ?? tour.basePrice}
              tripMatePriceLabel={selectedSchedule ? 'Giá lịch đang chọn trên TripMate' : 'Giá từ trên TripMate'}
              tripMateInclusions={tour.inclusions}
              references={marketComparison?.references ?? []}
              quickSearchLinks={marketComparison?.quickSearchLinks}
              loading={marketLoading}
              error={marketError}
              onRetry={() => setMarketAttempt((value) => value + 1)}
            />
          </section>

          {/* Section 4: Cancellation Policy & Deposit */}
          <section
            id="section-policy"
            aria-labelledby="heading-policy"
            className="scroll-mt-28 space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-2xs sm:p-8"
          >
            <h2 id="heading-policy" className="text-lg font-bold text-[#1C2928] sm:text-xl">
              Chính Sách Hoàn Hủy Tour
            </h2>
            {tour.allowDeposit && tour.depositPercent && tour.balanceDueDaysBeforeDeparture && (
              <div className="flex items-start gap-3 rounded-2xl border border-[#C2D6CC] bg-[#E8F0EA]/60 p-4">
                <span className="material-symbols-outlined mt-0.5 text-xl text-[#174B4A]" aria-hidden="true">
                  payments
                </span>
                <div className="text-xs leading-relaxed text-[#384945] sm:text-sm">
                  <strong className="block text-[#174B4A]">
                    Hỗ trợ đặt cọc giữ chỗ {tour.depositPercent}%
                  </strong>
                  <p className="mt-1">
                    Du khách đặt cọc <strong>{tour.depositPercent}%</strong> khi đăng ký và tất toán phần còn lại{' '}
                    <strong>{100 - tour.depositPercent}%</strong> chậm nhất trước ngày khởi hành{' '}
                    <strong>{tour.balanceDueDaysBeforeDeparture} ngày</strong>. Các đơn đặt sau mốc này áp dụng thanh toán 100%.
                  </p>
                </div>
              </div>
            )}
            <div className="flex items-start gap-3 rounded-2xl border border-[#DCE2DD] bg-[#FBF9F4] p-4">
              <span className="material-symbols-outlined mt-0.5 text-xl text-[#5B6E69]" aria-hidden="true">
                policy
              </span>
              {cancellationLines.length > 0 ? (
                <ul className="space-y-1.5 text-xs leading-relaxed text-[#384945] sm:text-sm">
                  {cancellationLines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : tour.cancellationPolicy ? (
                <p className="text-xs leading-relaxed text-[#384945] sm:text-sm">
                  {tour.cancellationPolicy}
                </p>
              ) : (
                <p className="text-xs text-[#5B6E69] sm:text-sm">Chưa có thông tin về chính sách hoàn hủy.</p>
              )}
            </div>
          </section>

          {/* Section 5: Reviews */}
          <section
            id="section-reviews"
            aria-labelledby="heading-reviews"
            className="scroll-mt-28 rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-2xs sm:p-8"
          >
            <div className="mb-6 flex items-center justify-between">
              <h2 id="heading-reviews" className="text-lg font-bold text-[#1C2928] sm:text-xl">
                Đánh Giá Từ Du Khách
              </h2>
              {tour.aggregateRating !== null && (
                <span className="rounded-full bg-[#FEF3E2] px-3 py-1 text-sm font-bold text-[#995436]">
                  ★ {tour.aggregateRating.toFixed(1)} / 5.0
                </span>
              )}
            </div>

            {tour.reviews.length > 0 ? (
              <div className="space-y-4">
                {tour.reviews.map((rev) => (
                  <div key={rev.reviewId} className="rounded-2xl border border-[#DCE2DD]/80 bg-[#FBF9F4] p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E8F0EA] text-xs font-bold text-[#174B4A]">
                          {rev.authorName.charAt(0)}
                        </div>
                        <span className="text-xs font-bold text-[#1C2928]">{rev.authorName}</span>
                      </div>
                      <span className="text-[11px] text-[#5B6E69]">
                        {formatDateDisplay(rev.createdAt)}
                      </span>
                    </div>

                    <div className="mb-1.5 flex items-center gap-0.5 text-xs text-[#D97706]">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <span
                          key={i}
                          className={`material-symbols-outlined text-sm ${
                            i < Math.floor(rev.rating) ? 'text-[#D97706]' : 'text-[#DCE2DD]'
                          }`}
                          aria-hidden="true"
                        >
                          star
                        </span>
                      ))}
                    </div>

                    <p className="text-xs leading-relaxed text-[#384945]">{rev.comment}</p>
                  </div>
                ))}
              </div>
            ) : tour.reviewCount > 0 ? (
              <div className="rounded-2xl border border-[#DCE2DD]/80 bg-[#FBF9F4] p-6 text-center text-xs text-[#5B6E69]">
                <p>Điểm trung bình từ {tour.reviewCount} đánh giá của du khách đã trải nghiệm tour.</p>
                <p className="mt-1">Hệ thống chưa hiển thị nội dung từng đánh giá.</p>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#DCE2DD]/80 bg-[#FBF9F4] p-6 text-center text-xs text-[#5B6E69]">
                Chưa có đánh giá nào cho tour này. Hãy là người đầu tiên trải nghiệm!
              </div>
            )}
          </section>
        </div>

        {/* Right Column (32% ~ lg:col-span-4): Sticky Booking Sidebar */}
        <div className="lg:col-span-4">
          <div className="rounded-3xl border-2 border-[#C2D6CC] bg-white p-6 shadow-[0_8px_30px_-8px_rgba(16,59,57,0.12)] lg:sticky lg:top-36">
            <div className="mb-5 border-b border-[#DCE2DD] pb-4">
              <span className="block text-xs font-semibold text-[#5B6E69]">Giá tour trọn gói</span>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-2xl font-black text-[#174B4A] sm:text-3xl">
                  {formatVndPrice(selectedSchedule?.price ?? tour.basePrice)}
                </span>
                <span className="text-xs text-[#5B6E69]">/ khách</span>
              </div>
              {(selectedSchedule?.childPrice !== undefined || selectedSchedule?.infantPrice !== undefined) && (
                <p className="mt-1.5 text-[11px] text-[#5B6E69]">
                  {selectedSchedule?.childPrice !== undefined &&
                    `Trẻ em: ${formatVndPrice(selectedSchedule.childPrice)}`}
                  {selectedSchedule?.childPrice !== undefined && selectedSchedule?.infantPrice !== undefined && ' • '}
                  {selectedSchedule?.infantPrice !== undefined &&
                    `Em bé: ${
                      selectedSchedule.infantPrice === 0 ? 'Miễn phí' : formatVndPrice(selectedSchedule.infantPrice)
                    }`}
                </p>
              )}
              {selectedSchedule?.minimumCapacity !== undefined && selectedSchedule.minimumCapacity > 1 && (
                <p className="mt-1.5 text-[11px] font-semibold text-[#174B4A]">
                  Yêu cầu tối thiểu {selectedSchedule.minimumCapacity} khách để khởi hành
                </p>
              )}
              {tour.allowDeposit && tour.depositPercent && tour.balanceDueDaysBeforeDeparture && (
                <p className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#E8F0EA] px-2.5 py-1 text-[11px] font-bold text-[#174B4A]">
                  Đặt cọc {tour.depositPercent}% · Tất toán trước {tour.balanceDueDaysBeforeDeparture} ngày
                </p>
              )}
              <a
                href="#section-price-comparison"
                className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-[#174B4A] underline-offset-2 hover:underline"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  compare_arrows
                </span>
                <span>
                  {marketComparison && marketComparison.summary.referenceCount > 0
                    ? `So sánh với ${marketComparison.summary.referenceCount} nơi bán tour khác`
                    : 'So sánh giá với các nơi bán tour khác'}
                </span>
              </a>
            </div>

            {/* Schedule Selector */}
            <div className="mb-6">
              <label
                htmlFor="schedule-select"
                className="mb-2 block text-xs font-bold text-[#1C2928]"
              >
                Chọn lịch khởi hành:
              </label>

              {tour.schedules.length > 0 ? (
                <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
                  {tour.schedules.map((schedule) => {
                    const selectable = isSelectable(schedule);
                    const isSelected = schedule.scheduleId === selectedScheduleId;
                    const availability = scheduleAvailabilityLabel(schedule);
                    const guarantee = departureGuaranteeLabel(schedule);

                    return (
                      <button
                        key={schedule.scheduleId}
                        type="button"
                        onClick={() => setSelectedScheduleId(schedule.scheduleId)}
                        disabled={!selectable}
                        aria-pressed={isSelected}
                        className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                          isSelected
                            ? 'border-[#174B4A] bg-[#E8F0EA]/60 shadow-2xs ring-2 ring-[#E8F0EA]'
                            : !selectable
                            ? 'cursor-not-allowed border-[#DCE2DD] bg-[#F7F5EF] opacity-55'
                            : 'cursor-pointer border-[#DCE2DD] bg-white hover:border-[#174B4A]/40 hover:bg-[#FBF9F4]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#1C2928]">
                            <span className="material-symbols-outlined text-sm text-[#174B4A]" aria-hidden="true">
                              event
                            </span>
                            <span>{formatDateTimeVietnam(schedule.startDatetime)}</span>
                          </div>
                          <span className="block text-[11px] text-[#5B6E69]">
                            Về: {formatDateTimeVietnam(schedule.endDatetime)}
                          </span>
                          {schedule.registrationDeadline && (
                            <span className="block text-[11px] text-[#5B6E69]/80">
                              Hạn đăng ký: {formatDateTimeVietnam(schedule.registrationDeadline)}
                            </span>
                          )}
                        </div>

                        <div className="text-right">
                          <span
                            className={`block text-[11px] font-bold ${
                              availability.warning ? 'text-[#E02D4D]' : 'text-[#174B4A]'
                            }`}
                          >
                            {availability.text}
                          </span>
                          {guarantee ? (
                            <span
                              data-testid="departure-guarantee"
                              className={`mt-0.5 block text-[10px] font-semibold ${
                                guarantee.guaranteed ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {guarantee.text}
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] p-3 text-xs text-[#5B6E69]">
                  Hiện chưa có lịch khởi hành mới được công bố.
                </p>
              )}
            </div>

            {/* Booking CTA Button (BR-54, PC-02) */}
            <div className="space-y-2.5">
              {userContext?.role && userContext.role !== 'Traveler' ? (
                (() => {
                  const workspaceAction = getWorkspaceActionMeta(userContext);
                  return (
                    <div className="space-y-2.5 rounded-xl border border-amber-200 bg-[#FEF3E2] p-3.5 text-left">
                      <p className="text-xs font-semibold leading-relaxed text-[#995436]">
                        Đặt tour chỉ áp dụng cho tài khoản Du khách. Bạn đang xem ở chế độ{' '}
                        <strong>{getRoleDisplayLabel(userContext.role)}</strong>.
                      </p>
                      {workspaceAction && (
                        <Link
                          href={workspaceAction.href}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2.5 text-xs font-bold text-white shadow-2xs transition hover:bg-[#103B39]"
                        >
                          <span>{workspaceAction.label}</span>
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            arrow_forward
                          </span>
                        </Link>
                      )}
                    </div>
                  );
                })()
              ) : isCurrentScheduleAvailable ? (
                (() => {
                  const bookingUrl = `${ROUTES.tourBooking(tour.tourId)}?scheduleId=${encodeURIComponent(
                    selectedScheduleId,
                  )}${tour.isDemo ? '&demo=1' : ''}`;

                  if (isAuthenticated || userContext?.role === 'Traveler') {
                    return (
                      <Link
                        href={bookingUrl}
                        className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#174B4A] px-4 py-3 text-sm font-bold text-white shadow-md transition hover:bg-[#103B39]"
                      >
                        <span>Đặt tour ngay</span>
                        <span className="material-symbols-outlined text-base" aria-hidden="true">arrow_forward</span>
                      </Link>
                    );
                  }

                  return (
                    <Link
                      href={
                        tour.isDemo
                          ? bookingUrl
                          : `${ROUTES.signIn}?returnUrl=${encodeURIComponent(bookingUrl)}`
                      }
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#174B4A] px-4 py-3 text-sm font-bold text-white shadow-md transition hover:bg-[#103B39]"
                    >
                      <span>Đăng nhập để đặt tour</span>
                      <span className="material-symbols-outlined text-base" aria-hidden="true">login</span>
                    </Link>
                  );
                })()
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full cursor-not-allowed rounded-xl bg-[#E8EDE9] px-4 py-3 text-sm font-bold text-[#5B6E69]"
                >
                  {selectedSchedule?.bookingBlockedReason
                    ? scheduleBookingBlockLabel(selectedSchedule)
                    : hasAvailableSchedules ? 'Lịch này đã hết chỗ' : 'Tạm hết chỗ'}
                </button>
              )}

              {tour.asOfUtc && (
                <p className="text-center text-[11px] text-[#5B6E69]">
                  Số chỗ cập nhật lúc {formatDateTimeVietnam(tour.asOfUtc)}. Số chỗ còn lại chỉ để tham khảo, không phải là giữ chỗ.
                </p>
              )}
              <p className="text-center text-[11px] text-[#5B6E69]/85">
                Bảo chứng bởi TripMate • Hỗ trợ hoàn hủy theo chính sách
              </p>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
