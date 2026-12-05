/* eslint-disable @next/next/no-img-element */
'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';

import type { TourDetailDto, TourScheduleDto } from '../types/tour';
import { describeCancellationRules } from '../services/tourDetailResponse';
import { formatDateDisplay, formatDateTimeVietnam, formatVndPrice } from '../utils/tourQuery';
import {
  buildTourRouteMapModel,
  formatTourDurationMinutes,
  summarizeTourCancellation,
  tourStopMarkerId,
} from '../utils/tourRouteMap';
import { getMapboxPublicToken } from '@/lib/mapboxToken';
import { ROUTES } from '@/lib/routes';
import {
  canAccessTravelerActions,
  getRoleDisplayLabel,
  getWorkspaceActionMeta,
  type RoleNavigationContext,
} from '@/features/auth/routing/roleNavigation';
import { LazyItineraryMap } from '@/features/scheduling/components/maps/LazyMaps';
import { MARKER_COLORS } from '@/features/scheduling/utils/mapGeometry';
import { ROUTE_LINE_COLOR } from '@/features/scheduling/components/maps/mapboxStyle';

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
function isSelectable(schedule: TourScheduleDto): boolean {
  if (schedule.bookable !== undefined) return schedule.bookable;
  return schedule.status === 'Available' && schedule.remainingSlots > 0;
}

function scheduleAvailabilityLabel(schedule: TourScheduleDto): { text: string; warning: boolean } {
  if (isSelectable(schedule)) return { text: `Còn ${schedule.remainingSlots} chỗ`, warning: false };
  if (schedule.status === 'Scheduled') return { text: 'Chưa xác định số chỗ', warning: true };
  if (schedule.status === 'SoldOut' || schedule.remainingSlots <= 0) return { text: 'Hết chỗ', warning: true };
  return { text: 'Đã đóng đăng ký', warning: true };
}

function isNumericPoiId(poiId: string | undefined): boolean {
  return Boolean(poiId && /^[1-9]\d*$/.test(poiId));
}

export function TourDetailView({ tour, onBackToResults, isAuthenticated, userContext }: TourDetailViewProps) {
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>(() => {
    const available = tour.schedules.find(isSelectable);
    return available ? available.scheduleId : tour.schedules[0]?.scheduleId ?? '';
  });

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [activeDayNumber, setActiveDayNumber] = useState<number | null>(null);
  const [highlightedStopId, setHighlightedStopId] = useState<number | null>(null);
  const [mapUnavailable, setMapUnavailable] = useState(false);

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
  const cancellationLines = tour.cancellationRules ? describeCancellationRules(tour.cancellationRules) : [];
  const cancellationSummary = summarizeTourCancellation(tour.cancellationRules);

  const totalStops = useMemo(
    () =>
      tour.itinerary.reduce(
        (sum, day) => sum + (day.stops?.length ? day.stops.length : day.activities.length),
        0,
      ),
    [tour.itinerary],
  );

  const totalStopMinutes = useMemo(
    () =>
      tour.itinerary.reduce(
        (sum, day) =>
          sum + (day.stops ?? []).reduce((daySum, stop) => daySum + (stop.stayDurationMinutes || 0), 0),
        0,
      ),
    [tour.itinerary],
  );
  const formattedVisitDuration = formatTourDurationMinutes(totalStopMinutes);

  const visibleItineraryDays = useMemo(
    () =>
      activeDayNumber === null
        ? tour.itinerary
        : tour.itinerary.filter((day) => day.dayNumber === activeDayNumber),
    [tour.itinerary, activeDayNumber],
  );

  const routeMapModel = useMemo(
    () => buildTourRouteMapModel(tour.itinerary, selectedSchedule, activeDayNumber),
    [tour.itinerary, selectedSchedule, activeDayNumber],
  );
  const mapboxToken = getMapboxPublicToken();
  const canRenderInteractiveMap = Boolean(mapboxToken && !mapUnavailable && routeMapModel.markers.length > 0);

  const showSelfGuidedLink = canAccessTravelerActions(
    userContext ? 'authenticated' : 'unauthenticated',
    userContext,
  );

  // Images for asymmetric gallery
  const images = tour.images && tour.images.length > 0 ? tour.images : [];
  const mainImage = images[activeImageIndex] || images[0] || null;
  const sideImage1 = images.length > 1 ? images[(activeImageIndex + 1) % images.length] : null;
  const sideImage2 = images.length > 2 ? images[(activeImageIndex + 2) % images.length] : null;

  return (
    <article aria-labelledby="tour-detail-title" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Top Breadcrumb & Back action (aligned with Itinerary Detail) */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-[#5B6E69]">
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
              <span>{tour.category}</span>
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
              Nhà tổ chức: <strong className="text-[#1C2928]">{tour.operatorName}</strong>
            </span>
          </span>
          {tour.operatorContact && (
            <span>| Liên hệ: {tour.operatorContact}</span>
          )}
          <span aria-hidden="true" className="hidden text-[#DCE2DD] sm:inline">•</span>
          <span className="text-xs text-[#5B6E69]">Giờ khởi hành theo giờ Việt Nam (UTC+7)</span>
        </div>
      </header>

      {/* Asymmetric Photo Gallery (2/3 Main Image + 1/3 Supporting Images) */}
      <div className="mb-6 overflow-hidden rounded-3xl border border-[#DCE2DD] bg-white shadow-2xs">
        {images.length > 0 ? (
          <div className="grid grid-cols-1 gap-2 bg-[#EFECE4]/50 p-2 md:grid-cols-12">
            {/* Main Featured Photo (~68% on desktop) */}
            <div className="relative aspect-16/10 overflow-hidden rounded-2xl bg-[#E8EDE9] md:col-span-8 md:aspect-auto md:h-[420px]">
              <img
                src={mainImage || ''}
                alt={tour.imageDetails?.[activeImageIndex]?.altText || `${tour.title} - Ảnh tiêu biểu`}
                className="h-full w-full object-cover transition-transform duration-500 hover:scale-102"
              />
              <div className="absolute top-3 left-3 rounded-lg bg-[#0C2423]/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                {tour.imageDetails?.[activeImageIndex]?.caption || 'Ảnh tiêu biểu'}
              </div>
              {images.length > 1 && (
                <div className="absolute right-3 bottom-3 rounded-lg bg-[#0C2423]/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                  {activeImageIndex + 1} / {images.length}
                </div>
              )}
            </div>

            {/* Supporting Images Column (~32% on desktop) */}
            <div className="hidden h-[420px] flex-col gap-2 md:col-span-4 md:flex">
              {sideImage1 ? (
                <button
                  type="button"
                  onClick={() => setActiveImageIndex((activeImageIndex + 1) % images.length)}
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
              ) : (
                <div className="flex flex-1 items-center justify-center rounded-2xl bg-[#E8EDE9]/60 text-[#5B6E69]">
                  <span className="material-symbols-outlined text-3xl" aria-hidden="true">image</span>
                </div>
              )}

              {sideImage2 ? (
                <button
                  type="button"
                  onClick={() => setActiveImageIndex((activeImageIndex + 2) % images.length)}
                  className="group relative flex-1 cursor-pointer overflow-hidden rounded-2xl bg-[#E8EDE9]"
                  aria-label="Xem ảnh phụ 2"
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
              ) : (
                <div className="flex flex-1 items-center justify-center rounded-2xl bg-[#E8EDE9]/60 text-[#5B6E69]">
                  <span className="material-symbols-outlined text-3xl" aria-hidden="true">image</span>
                </div>
              )}
            </div>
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
                  idx === activeImageIndex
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
                : 'Thanh toán bảo chứng Escrow'}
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
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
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

            {tour.highlights && (
              <div className="mt-5 rounded-2xl border border-amber-200/90 bg-[#FEF3E2]/70 p-4">
                <strong className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#995436]">
                  <span className="material-symbols-outlined text-base text-[#D97706]" aria-hidden="true">auto_awesome</span>
                  <span>Điểm nổi bật</span>
                </strong>
                <p className="whitespace-pre-line text-xs leading-relaxed text-[#5C3A21] sm:text-sm">
                  {tour.highlights}
                </p>
              </div>
            )}

            {tour.travellerRequirements && (
              <div className="mt-4 rounded-2xl border border-[#DCE2DD] bg-[#FBF9F4] p-4">
                <strong className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#1C2928]">
                  <span className="material-symbols-outlined text-base text-[#174B4A]" aria-hidden="true">info</span>
                  <span>Lưu ý &amp; Yêu cầu đối với du khách</span>
                </strong>
                <p className="whitespace-pre-line text-xs leading-relaxed text-[#384945] sm:text-sm">
                  {tour.travellerRequirements}
                </p>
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

          {/* Section 2: Day-by-Day Journey Timeline + Interactive Route Map */}
          <section
            id="section-itinerary"
            aria-labelledby="heading-itinerary"
            className="scroll-mt-28 rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-2xs sm:p-8"
          >
            <div className="mb-5 flex flex-col gap-3 border-b border-[#DCE2DD] pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 id="heading-itinerary" className="text-lg font-bold text-[#1C2928] sm:text-xl">
                  Lịch Trình Chi Tiết
                </h2>
                {totalStops > 0 && (
                  <p className="mt-0.5 text-xs text-[#5B6E69]">
                    {tour.itinerary.length} ngày • {totalStops} điểm dừng
                    {formattedVisitDuration ? ` • Tổng thời gian tại điểm ${formattedVisitDuration}` : ''}
                  </p>
                )}
              </div>

              {/* Day Filter Pills (mirroring ViewSuggestedItineraryPage) */}
              {tour.itinerary.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label="Lọc lịch trình theo ngày">
                  <button
                    type="button"
                    onClick={() => setActiveDayNumber(null)}
                    aria-pressed={activeDayNumber === null}
                    className={`cursor-pointer rounded-full border px-3 py-1 font-semibold transition ${
                      activeDayNumber === null
                        ? 'border-[#174B4A] bg-[#174B4A] text-white'
                        : 'border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#174B4A]/40 hover:bg-[#E8F0EA]/40'
                    }`}
                  >
                    Tất cả ({totalStops} điểm)
                  </button>
                  {tour.itinerary.map((day) => {
                    const count = day.stops?.length ? day.stops.length : day.activities.length;
                    const active = activeDayNumber === day.dayNumber;
                    return (
                      <button
                        key={day.dayNumber}
                        type="button"
                        onClick={() => setActiveDayNumber(day.dayNumber)}
                        aria-pressed={active}
                        className={`cursor-pointer rounded-full border px-3 py-1 font-semibold transition ${
                          active
                            ? 'border-[#174B4A] bg-[#174B4A] text-white'
                            : 'border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#174B4A]/40 hover:bg-[#E8F0EA]/40'
                        }`}
                      >
                        {`Ngày ${day.dayNumber} · ${count} điểm`}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Interactive Route Map synced with Timeline Stops */}
            {routeMapModel.markers.length > 0 && (
              <div className="mb-6 overflow-hidden rounded-2xl border border-[#DCE2DD] bg-[#FBF9F4]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE2DD] bg-white px-4 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#1C2928]">
                    <span className="material-symbols-outlined text-base text-[#174B4A]" aria-hidden="true">
                      map
                    </span>
                    <span>
                      Bản đồ lộ trình {activeDayNumber ? `Ngày ${activeDayNumber}` : 'toàn tuyến'}
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#5B6E69]">
                    {routeMapModel.markers.some((m) => m.kind === 'start') && (
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: MARKER_COLORS.start }}
                          aria-hidden="true"
                        />
                        Điểm hẹn (B)
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: MARKER_COLORS.attraction }}
                        aria-hidden="true"
                      />
                      Điểm dừng ({routeMapModel.markers.filter((m) => m.kind === 'attraction').length})
                    </span>
                    {routeMapModel.legs.length > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="inline-block h-0.5 w-3.5 rounded-full"
                          style={{ backgroundColor: ROUTE_LINE_COLOR }}
                          aria-hidden="true"
                        />
                        Tuyến di chuyển
                      </span>
                    )}
                  </div>
                </div>

                {canRenderInteractiveMap && mapboxToken ? (
                  <div data-lenis-prevent="true" className="h-[280px] w-full sm:h-[320px]">
                    <LazyItineraryMap
                      token={mapboxToken}
                      model={routeMapModel}
                      highlightedItemId={highlightedStopId}
                      onSelectItem={(itemId) => setHighlightedStopId(itemId)}
                      onUnavailable={() => setMapUnavailable(true)}
                    />
                  </div>
                ) : (
                  <div className="px-4 py-3 text-xs text-[#5B6E69]">
                    <p className="font-semibold text-[#1C2928]">Thứ tự điểm dừng trên tuyến:</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {routeMapModel.markers.map((marker, idx) => (
                        <span key={marker.key} className="inline-flex items-center gap-1">
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#DCE2DD] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#1C2928]">
                            <span className="font-bold text-[#174B4A]">{marker.label}</span>
                            <span>{marker.title}</span>
                          </span>
                          {idx < routeMapModel.markers.length - 1 && (
                            <span aria-hidden="true" className="text-[#9AA8A4]">→</span>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {visibleItineraryDays.length > 0 ? (
              <div className="relative space-y-6 pl-6 before:absolute before:top-2 before:bottom-2 before:left-2.5 before:w-0.5 before:bg-[#C2D6CC] sm:pl-8 sm:before:left-3.5">
                {visibleItineraryDays.map((day) => (
                  <div key={day.dayNumber} className="relative">
                    {/* Step Icon Milestone Badge */}
                    <div className="absolute -left-6 top-0 flex h-6 w-6 items-center justify-center rounded-full bg-[#174B4A] text-xs font-black text-white shadow-2xs sm:-left-8 sm:h-7 sm:w-7">
                      {day.dayNumber}
                    </div>

                    <div className="rounded-2xl border border-[#DCE2DD] bg-[#FBF9F4]/80 p-4 sm:p-5">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#1C2928] sm:text-base">
                          {day.title}
                        </h3>
                        {day.meals && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3E2] px-2.5 py-0.5 text-[11px] font-semibold text-[#995436]">
                            <span className="material-symbols-outlined text-xs" aria-hidden="true">restaurant</span>
                            <span>Bữa ăn: {day.meals}</span>
                          </span>
                        )}
                      </div>

                      {day.description && (
                        <p className="mb-3 text-xs text-[#5B6E69] sm:text-sm">{day.description}</p>
                      )}

                      {day.stops && day.stops.length > 0 ? (
                        <ol className="space-y-3 border-t border-[#DCE2DD]/80 pt-3">
                          {day.stops.map((stop) => {
                            const noteParts = (stop.notes ?? '').split(' | ');
                            const hasTransportPrefix = noteParts.length > 1 || (stop.notes ?? '').includes(' | ');
                            const transportLabel = hasTransportPrefix ? noteParts[0]?.trim() : '';
                            const detailNote = hasTransportPrefix ? noteParts.slice(1).join(' | ').trim() : stop.notes;
                            const stopId = tourStopMarkerId(day.dayNumber, stop.sequenceNo);
                            const isHighlighted = highlightedStopId === stopId;

                            return (
                              <li
                                key={stop.sequenceNo}
                                onMouseEnter={() => setHighlightedStopId(stopId)}
                                onMouseLeave={() => setHighlightedStopId((cur) => (cur === stopId ? null : cur))}
                                className={`flex items-start gap-3 rounded-xl border p-3 text-xs transition ${
                                  isHighlighted
                                    ? 'border-[#174B4A] bg-[#E8F0EA]/60 shadow-2xs'
                                    : 'border-[#DCE2DD]/70 bg-white'
                                }`}
                              >
                                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F0EA] text-[11px] font-extrabold text-[#174B4A]">
                                  {stop.sequenceNo}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    {stop.plannedTime && (
                                      <span className="rounded-md bg-[#E8F0EA] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#174B4A]">
                                        {stop.plannedTime}
                                      </span>
                                    )}
                                    {isNumericPoiId(stop.poiId) ? (
                                      <Link
                                        href={ROUTES.poi(stop.poiId)}
                                        className="text-sm font-bold text-[#1C2928] underline-offset-2 transition hover:text-[#174B4A] hover:underline"
                                      >
                                        {stop.poiName}
                                      </Link>
                                    ) : (
                                      <span className="text-sm font-bold text-[#1C2928]">{stop.poiName}</span>
                                    )}
                                    {transportLabel && (
                                      <span className="rounded-full border border-[#DCE2DD] bg-[#F7F5EF] px-2 py-0.5 text-[10px] font-semibold text-[#5B6E69]">
                                        {transportLabel}
                                      </span>
                                    )}
                                  </div>
                                  {stop.address && (
                                    <span className="mt-0.5 block text-[11px] text-[#5B6E69]">{stop.address}</span>
                                  )}
                                  <span className="mt-0.5 block text-[11px] font-medium text-[#5B6E69]">
                                    Lưu lại {stop.stayDurationMinutes} phút
                                  </span>
                                  {detailNote && <p className="mt-1 text-xs text-[#384945]">{detailNote}</p>}
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      ) : (
                        <ul className="space-y-1.5 border-t border-[#DCE2DD]/80 pt-3">
                          {day.activities.map((act, i) => (
                            <li key={i} className="flex items-start gap-2 text-xs text-[#384945]">
                              <span className="material-symbols-outlined mt-0.5 text-xs text-[#174B4A]" aria-hidden="true">
                                arrow_right
                              </span>
                              <span>{act}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#5B6E69]">Lịch trình chi tiết đang được cập nhật.</p>
            )}
          </section>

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
                  <p className="text-xs text-[#5B6E69]">Nhà tổ chức chưa cung cấp thông tin này.</p>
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
                  <p className="text-xs text-[#5B6E69]">Nhà tổ chức chưa cung cấp thông tin này.</p>
                )}
              </div>
            </div>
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
                Chưa có đánh giá nào cho tour này (MSG128). Hãy là người đầu tiên trải nghiệm!
              </div>
            )}
          </section>
        </div>

        {/* Right Column (32% ~ lg:col-span-4): Sticky Booking Sidebar */}
        <div className="lg:col-span-4">
          <div className="sticky top-24 rounded-3xl border-2 border-[#C2D6CC] bg-white p-6 shadow-[0_8px_30px_-8px_rgba(16,59,57,0.12)]">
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
                        Đặt tour chỉ áp dụng cho tài khoản Du khách (Traveler). Bạn đang xem ở chế độ{' '}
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
                  {hasAvailableSchedules ? 'Lịch này đã hết chỗ' : 'Tạm hết chỗ'}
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
