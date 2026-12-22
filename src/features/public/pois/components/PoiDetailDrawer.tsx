'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import { formatPriceLabel } from '@/lib/priceLabel';
import { ROUTES } from '@/lib/routes';
import { fetchPoiDetail } from '../services/poiApi';
import type { PoiDetail, PoiOpeningHour, PoiSummary } from '../types/poi';
import { getPoiCategoryLabel } from '../utils/poiCategoryVisuals';
import { getPoiOpeningDisplay } from '../utils/poiOpeningDisplay';
import {
  formatDuration,
  formatReviewCount,
  isPlaceholderDescription,
} from '../utils/poiPresentation';

const VIETNAM_DAYS_ORDER: ReadonlyArray<{ dayOfWeek: number; label: string }> = [
  { dayOfWeek: 1, label: 'Thứ 2' },
  { dayOfWeek: 2, label: 'Thứ 3' },
  { dayOfWeek: 3, label: 'Thứ 4' },
  { dayOfWeek: 4, label: 'Thứ 5' },
  { dayOfWeek: 5, label: 'Thứ 6' },
  { dayOfWeek: 6, label: 'Thứ 7' },
  { dayOfWeek: 0, label: 'Chủ nhật' },
];

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
};

function getVietnamDayOfWeek(date: Date): number {
  const short = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'short' }).format(date);
  return WEEKDAY_MAP[short] ?? date.getDay();
}

function formatOpeningHourRange(
  entry: PoiOpeningHour | undefined,
  pause?: { breakStart: string; breakEnd: string },
): string {
  if (!entry) return 'Chưa cập nhật';
  if (entry.isClosed) return 'Đóng cửa';
  if (!entry.openTime || !entry.closeTime) return 'Chưa rõ giờ';
  return pause
    ? `${entry.openTime.slice(0, 5)} – ${pause.breakStart.slice(0, 5)}, ${pause.breakEnd.slice(0, 5)} – ${entry.closeTime.slice(0, 5)}`
    : `${entry.openTime.slice(0, 5)} – ${entry.closeTime.slice(0, 5)}`;
}
import { PoiImage } from './PoiImage';
import { PoiQuickFavorite } from './PoiQuickFavorite';
import type { PoiFavorites } from './usePoiFavorites';
import type { QuickAddItineraryController } from './useQuickAddItinerary';

interface PoiDetailDrawerProps {
  poi: PoiSummary | null;
  now?: number | null;
  favorites?: PoiFavorites;
  itinerary?: QuickAddItineraryController;
  onClose: () => void;
}

export function PoiDetailDrawer({ poi, now = null, favorites, itinerary, onClose }: PoiDetailDrawerProps) {
  const [detailState, setDetailState] = useState<{ id: number; detail: PoiDetail | null; error: boolean; loading: boolean }>({
    id: 0,
    detail: null,
    error: false,
    loading: false,
  });
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [attempt, setAttempt] = useState(0);

  const poiId = poi?.id ?? null;

  useEffect(() => {
    if (poiId === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [poiId, onClose]);

  useEffect(() => {
    if (poiId === null) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setActivePhotoIndex(0);
      setDetailState({ id: poiId, detail: null, error: false, loading: true });
      fetchPoiDetail(String(poiId), controller.signal)
        .then((loaded) => {
          if (!controller.signal.aborted) {
            setDetailState({ id: poiId, detail: loaded, error: false, loading: false });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setDetailState({ id: poiId, detail: null, error: true, loading: false });
          }
        });
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [poiId, attempt]);

  if (!poi) return null;

  const detail = detailState.id === poi.id ? detailState.detail : null;
  const loading = detailState.id !== poi.id || detailState.loading;
  const loadError = detailState.id === poi.id && detailState.error;

  const categoryLabel = getPoiCategoryLabel(detail?.categoryName ?? poi.categoryName);
  const opening = getPoiOpeningDisplay(poi, now);
  const todayVietnam = getVietnamDayOfWeek(now ? new Date(now) : new Date());

  const photos = detail && detail.photos.length > 0
    ? detail.photos.map((photo) => photo.url)
    : poi.thumbnailUrl
      ? [poi.thumbnailUrl]
      : [];
  const heroUrl = photos[activePhotoIndex] ?? photos[0] ?? null;

  const estimate = detail?.estimatedVisitCost ?? poi.estimatedVisitCost;
  const costKind = detail?.costKind ?? poi.costKind;
  const priceLabel = estimate != null
    ? costKind
      ? formatPriceLabel(estimate, costKind)
      : estimate === 0
        ? 'Miễn phí'
        : `Khoảng ${new Intl.NumberFormat('vi-VN').format(estimate)} VNĐ/người`
    : 'Chưa cập nhật giá';

  const hoursMap = new Map((detail?.openingHours ?? []).map((item) => [item.dayOfWeek, item]));
  const planParams = new URLSearchParams({ poiId: String(poi.id) });
  if (poi.city) planParams.set('city', poi.city);
  const planHref = `${ROUTES.plan}?${planParams.toString()}`;

  const isAdded = itinerary?.addedPoiIds.has(poi.id) ?? false;
  const isBusy = itinerary?.busyPoiId === poi.id;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-[#103B39]/35 backdrop-blur-[2px] sm:items-stretch sm:p-3"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Chi tiết ${poi.name}`}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-[#DCE2DD] bg-white shadow-[0_-16px_48px_rgba(16,59,57,.22)] sm:h-full sm:max-h-full sm:max-w-xl sm:rounded-2xl sm:border sm:border-[#DCE2DD] sm:shadow-[0_24px_60px_rgba(16,59,57,.22)]"
      >
        <div className="flex justify-center pb-1 pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-[#CBD5D0]" />
        </div>

        {/* Sticky Drawer Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#ECEEEB] px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#5B6E69]">{categoryLabel}</p>
            <h2 className="truncate text-base font-bold text-[#1C2928]">{poi.name}</h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {favorites ? <PoiQuickFavorite id={poi.id} favorites={favorites} variant="surface" /> : null}
            <Link
              href={`/pois/${poi.id}`}
              aria-label="Mở trang riêng"
              className="inline-flex h-9 items-center gap-1 rounded-full border border-[#DCE2DD] bg-white px-3 text-xs font-semibold text-[#174B4A] transition hover:bg-[#F3F7F4]"
            >
              <span className="hidden sm:inline">Mở </span>
              <span>trang riêng</span>
              <span aria-hidden="true">↗</span>
            </Link>
            <button
              type="button"
              aria-label="Đóng chi tiết"
              onClick={onClose}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-base font-bold text-[#5B6E69] transition hover:bg-[#F3F7F4] hover:text-[#1C2928]"
            >
              ×
            </button>
          </div>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">
          {/* Hero image + photo selector */}
          <div className="overflow-hidden rounded-2xl border border-[#ECEEEB]">
            <div className="relative aspect-[16/10] w-full bg-[#F3F5F2]">
              <PoiImage
                src={heroUrl}
                alt={poi.name}
                categoryName={categoryLabel}
                className="h-full w-full object-cover"
              />
            </div>
            {photos.length > 1 ? (
              <div className="flex gap-1.5 overflow-x-auto bg-[#FAF9F5] p-2">
                {photos.slice(0, 6).map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    aria-label={`Ảnh ${idx + 1}`}
                    onClick={() => setActivePhotoIndex(idx)}
                    className={`h-12 w-16 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 transition ${
                      idx === activePhotoIndex ? 'border-[#103B39]' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Summary meta */}
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            {poi.averageRating !== null ? (
              <span className="inline-flex items-center gap-1 font-bold text-[#1C2928] tabular-nums">
                <span aria-hidden="true" className="text-[#D97706]">★</span>
                {poi.averageRating.toFixed(1)}
                {poi.reviewCount > 0 ? (
                  <span className="font-medium text-[#5B6E69]">({formatReviewCount(poi.reviewCount)} đánh giá)</span>
                ) : null}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#174B4A]">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  opening.tone === 'open'
                    ? 'bg-emerald-600'
                    : opening.tone === 'soon'
                      ? 'bg-amber-500'
                      : opening.tone === 'unknown'
                        ? 'bg-slate-400'
                        : 'bg-rose-700'
                }`}
              />
              {opening.label}
              {opening.detail ? <span className="font-normal text-[#5B6E69]">· {opening.detail}</span> : null}
            </span>
            {detail?.isVerified ? (
              <span className="rounded bg-[#E8F0EA] px-1.5 py-0.5 text-[11px] font-semibold text-[#006B5F]">
                Đã xác minh
              </span>
            ) : null}
          </div>

          {/* Address */}
          <p className="mt-2.5 text-xs leading-relaxed text-[#5B6E69]">
            {detail?.address ?? poi.address ?? 'Địa chỉ đang được cập nhật'}
            {poi.distanceKm !== null ? ` · Cách ${poi.distanceKm.toFixed(2)} km` : ''}
          </p>

          {/* Key facts grid */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-[#ECEEEB] bg-[#FAF9F5] p-3 text-xs sm:grid-cols-3">
            <div className="col-span-2 sm:col-span-1">
              <p className="text-[11px] text-[#5B6E69]">Chi phí</p>
              <p className="mt-0.5 font-semibold text-[#1C2928]">{priceLabel}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#5B6E69]">Thời lượng</p>
              <p className="mt-0.5 font-semibold text-[#1C2928]">{formatDuration(poi.averageVisitDurationMinutes)}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#5B6E69]">Không gian</p>
              <p className="mt-0.5 font-semibold text-[#1C2928]">
                {poi.indoorOutdoor === 'Outdoor' ? 'Ngoài trời' : poi.indoorOutdoor === 'Indoor' ? 'Trong nhà' : 'Hỗn hợp'}
                {poi.hasShelter ? ', có mái che' : ''}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="mt-5 space-y-2.5" role="status">
              <span className="sr-only">Đang tải chi tiết địa điểm…</span>
              <div className="h-4 w-3/4 animate-pulse rounded bg-[#EDEAE1]" />
              <div className="h-4 w-full animate-pulse rounded bg-[#EDEAE1]" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-[#EDEAE1]" />
            </div>
          ) : null}

          {loadError ? (
            <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-800" role="alert">
              <p>Chưa tải được thông tin chi tiết đầy đủ.</p>
              <button
                type="button"
                onClick={() => setAttempt((value) => value + 1)}
                className="mt-1.5 cursor-pointer font-bold underline"
              >
                Thử lại
              </button>
            </div>
          ) : null}

          {detail ? (
            <>
              {/* Description */}
              <section className="mt-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5B6E69]">Giới thiệu</h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#35474F]">
                  {isPlaceholderDescription(detail.description)
                    ? 'Mô tả địa điểm đang được cập nhật.'
                    : detail.description}
                </p>
              </section>

              {/* Visit tips */}
              {detail.visitTips ? (
                <section className="mt-5 rounded-xl border border-[#F3D9A4] bg-[#FFF9EC] p-3.5">
                  <h3 className="text-xs font-bold text-[#92400E]">Mẹo tham quan</h3>
                  <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-[#5B4B2A]">{detail.visitTips}</p>
                </section>
              ) : null}

              {/* 7-day opening hours */}
              {detail.openingHours.length > 0 ? (
                <section className="mt-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#5B6E69]">Giờ mở cửa</h3>
                  {detail.openingHoursStatus === 'Estimated' ? (
                    <p className="mt-1 text-[11px] font-semibold text-[#7A5A1E]">Giờ mở cửa ước tính</p>
                  ) : null}
                  <dl className="mt-2 divide-y divide-[#F0F2EF] rounded-xl border border-[#ECEEEB] bg-white px-3 text-xs">
                    {VIETNAM_DAYS_ORDER.map(({ dayOfWeek, label }) => {
                      const entry = hoursMap.get(dayOfWeek);
                      const isToday = dayOfWeek === todayVietnam;
                      return (
                        <div key={dayOfWeek} className={`flex items-center justify-between py-2 ${isToday ? 'font-bold text-[#103B39]' : 'text-[#4A5D58]'}`}>
                          <dt>{label}{isToday ? ' (Hôm nay)' : ''}</dt>
                          <dd className="tabular-nums">
                            {formatOpeningHourRange(entry, detail.openingBreaks?.find((pause) => pause.dayOfWeek === dayOfWeek))}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                  {detail.upcomingOpeningExceptions?.length ? (
                    <p className="mt-2 text-[11px] font-semibold text-[#7A3E34]">
                      Lịch nghỉ đặc biệt:{' '}
                      {detail.upcomingOpeningExceptions
                        .slice(0, 3)
                        .map((day) => `${day.date.split('-').reverse().join('/')} ${day.isClosed ? 'đóng cửa' : `${day.openTime?.slice(0, 5)}–${day.closeTime?.slice(0, 5)}`}`)
                        .join('; ')}
                    </p>
                  ) : null}
                </section>
              ) : null}

              {/* Tags */}
              {detail.tags.length > 0 ? (
                <section className="mt-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#5B6E69]">Đặc trưng</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {detail.tags.map((tag) => (
                      <span key={tag.id} className="rounded-full border border-[#CFE0D6] bg-[#EFF6F2] px-2.5 py-1 text-xs font-semibold text-[#174B4A]">
                        {tag.name}
                      </span>
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          ) : null}
        </div>

        {/* Sticky Drawer Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEEEB] bg-[#FAF9F5] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          {itinerary ? (
            <>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void itinerary.quickAddPoi({ id: poi.id, name: poi.name, city: poi.city })}
                className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold transition disabled:opacity-60 ${
                  isAdded
                    ? 'bg-[#E8F0EA] text-[#006B5F] hover:bg-[#DCE8E0]'
                    : 'bg-[#103B39] text-white hover:bg-[#174B4A]'
                }`}
              >
                <span aria-hidden="true">{isBusy ? '…' : isAdded ? '✓' : '+'}</span>
                {isBusy ? 'Đang thêm…' : isAdded ? 'Đã trong lịch trình' : 'Thêm vào lịch trình'}
              </button>
              <Link
                href={planHref}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#DCE2DD] bg-white px-3.5 text-xs font-bold text-[#174B4A] transition hover:bg-[#E8F0EA]"
              >
                Lập lịch mới →
              </Link>
            </>
          ) : (
            <Link
              href={`/pois/${poi.id}`}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#103B39] px-4 text-xs font-bold text-white transition hover:bg-[#174B4A]"
            >
              Xem trang chi tiết đầy đủ →
            </Link>
          )}
        </div>
      </aside>
    </div>
  );
}
