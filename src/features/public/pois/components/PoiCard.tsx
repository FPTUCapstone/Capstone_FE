'use client';

import Link from 'next/link';
import { formatPriceLabel } from '@/lib/priceLabel';
import { getPoiOpeningDisplay } from '../utils/poiOpeningDisplay';

import type { PoiSummary } from '../types/poi';
import { getPoiCategoryLabel, getPoiCategoryVisual } from '../utils/poiCategoryVisuals';
import { formatDuration, formatReviewCount } from '../utils/poiPresentation';
import { PoiCategoryIcon } from './PoiCategoryIcon';
import { PoiImage } from './PoiImage';
import { PoiQuickFavorite } from './PoiQuickFavorite';
import type { PoiFavorites } from './usePoiFavorites';
import type { QuickAddItineraryController } from './useQuickAddItinerary';

export interface PoiCardProps {
  poi: PoiSummary;
  now?: number | null;
  favorites?: PoiFavorites;
  itinerary?: QuickAddItineraryController;
  onHover?: (id: number | null) => void;
  isSelected?: boolean;
  onSelect?: (poi: PoiSummary) => void;
  onOpenDetail?: (poi: PoiSummary) => void;
  /** Position in the ranked list (1 = best); omitted when the list is not ranked, e.g. sorted by name. */
  rank?: number;
  /** Explain the rank from the place's own rating and review count (popular sort only). */
  showRankReason?: boolean;
  /** "Không quan tâm": offered only on a promoted place (it has a reason) that the traveler has not saved. */
  onNotInterested?: (poi: PoiSummary) => void;
}

export function PoiCard({ poi, now = null, favorites, itinerary, onHover, isSelected = false, onSelect, onOpenDetail, rank, onNotInterested }: PoiCardProps) {
  const categoryVisual = getPoiCategoryVisual(poi.categoryName);
  const categoryLabel = getPoiCategoryLabel(poi.categoryName);
  const opening = getPoiOpeningDisplay(poi, now);
  const price = poi.estimatedVisitCost != null
    ? poi.costKind ? formatPriceLabel(poi.estimatedVisitCost, poi.costKind)
      : poi.estimatedVisitCost === 0 ? 'Miễn phí' : `Chi phí dự kiến: ${new Intl.NumberFormat('vi-VN').format(poi.estimatedVisitCost)} VNĐ/người`
    : 'Chưa cập nhật giá';
  const personalReason = poi.recommendationReason?.trim() || null;
  const canDismiss = Boolean(onNotInterested && personalReason && !favorites?.isFavorite(poi.id));

  function handleCardClick() {
    onSelect?.(poi);
  }

  return (
    <article
      id={`poi-card-${poi.id}`}
      data-testid={`poi-card-${poi.id}`}
      onMouseEnter={() => onHover?.(poi.id)}
      onMouseLeave={() => onHover?.(null)}
      data-selected={isSelected ? 'true' : 'false'}
      onClick={handleCardClick}
      className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border transition-all duration-200 sm:flex-row ${
        isSelected
          ? 'border-[#174B4A] bg-[#F1F6F3] ring-1 ring-[#174B4A] shadow-[0_10px_28px_rgba(16,59,57,.12)]'
          : 'border-[#DCE2DD] bg-white shadow-[0_4px_16px_rgba(28,41,40,.04)] hover:-translate-y-0.5 hover:border-[#174B4A]/45 hover:shadow-[0_12px_30px_rgba(28,41,40,.08)]'
      }`}
    >
      {/* Thumbnail: clean corner rank + Airbnb-style heart overlay */}
      <div className="relative h-44 w-full shrink-0 overflow-hidden sm:h-auto sm:w-44 xl:w-48">
        <PoiImage
          src={poi.thumbnailUrl}
          alt={poi.name}
          categoryName={categoryLabel}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {rank !== undefined ? (
          <span
            data-testid={`poi-rank-${rank}`}
            aria-label={`Hạng ${rank}`}
            className="absolute left-2.5 top-2.5 z-10 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[#103B39]/85 px-1.5 text-[11px] font-bold text-white shadow-xs backdrop-blur-xs tabular-nums"
          >
            {rank}
          </span>
        ) : null}
        {favorites ? (
          <div className="absolute right-2.5 top-2.5 z-10">
            <PoiQuickFavorite id={poi.id} favorites={favorites} variant="overlay" />
          </div>
        ) : null}
      </div>

      {/* Information Body */}
      <div className="flex min-w-0 flex-1 flex-col justify-between p-3.5 sm:p-4">
        <div>
          {/* Row 1: Soft-pill category + optional highlight + unified rating */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`inline-flex min-w-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ring-black/8 ${categoryVisual.badgeClass}`}
              >
                <PoiCategoryIcon kind={categoryVisual.kind} className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{categoryLabel}</span>
              </span>
              {poi.isHighlight ? (
                <span className="shrink-0 rounded bg-[#FEF3C7]/85 px-1.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                  Địa điểm nổi bật
                </span>
              ) : null}
            </div>

            {poi.averageRating !== null ? (
              <p className="inline-flex shrink-0 items-center gap-1 text-xs tabular-nums">
                <span aria-hidden="true" className="text-[#D97706]">★</span>
                <span className="font-bold text-[#1C2928]">{poi.averageRating.toFixed(1)}</span>
                {poi.reviewCount > 0 ? (
                  <span className="font-medium text-[#5B6E69]">({formatReviewCount(poi.reviewCount)})</span>
                ) : null}
              </p>
            ) : null}
          </div>

          <h2 className="mt-1.5 line-clamp-1 min-w-0 text-base font-bold tracking-[-0.015em] text-[#1C2928] transition-colors group-hover:text-[#006B5F]">
            {onOpenDetail ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect?.(poi);
                  onOpenDetail(poi);
                }}
                className="cursor-pointer text-left hover:underline focus:outline-hidden"
              >
                {poi.name}
              </button>
            ) : (
              <Link
                prefetch={false}
                href={`/pois/${poi.id}`}
                onClick={(e) => e.stopPropagation()}
                className="hover:underline focus:outline-hidden"
              >
                {poi.name}
              </Link>
            )}
          </h2>

          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#5B6E69]">
            <span className="min-w-0 truncate">{poi.address ?? 'Địa chỉ đang được cập nhật'}</span>
            {poi.distanceKm !== null ? (
              <>
                <span aria-hidden="true" className="text-[#B5C1BC]">·</span>
                <span className="shrink-0 font-semibold text-[#174B4A] tabular-nums">
                  Cách {poi.distanceKm.toFixed(2)} km
                </span>
              </>
            ) : null}
          </p>

          {personalReason ? (
            <p className="mt-1.5 line-clamp-1 text-xs font-medium text-[#006B5F]">{personalReason}</p>
          ) : null}

          {/* Clean 2-line typographic metadata (no pill soup) */}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                opening.tone === 'open'
                  ? 'bg-emerald-600'
                  : opening.tone === 'soon'
                    ? 'bg-amber-500'
                    : opening.tone === 'unknown'
                      ? 'bg-slate-400'
                      : 'bg-rose-700'
              }`}
            />
            <span
              className={`font-semibold ${
                opening.tone === 'open'
                  ? 'text-emerald-800'
                  : opening.tone === 'soon'
                    ? 'text-amber-800'
                    : opening.tone === 'unknown'
                      ? 'text-[#5B6E69]'
                      : 'text-rose-800'
              }`}
            >
              {opening.label}
            </span>
            {opening.detail ? (
              <>
                <span aria-hidden="true" className="text-[#B5C1BC]">·</span>
                <span className="text-[#5B6E69]">{opening.detail}</span>
              </>
            ) : null}
            {opening.confidence ? (
              <>
                <span aria-hidden="true" className="text-[#B5C1BC]">·</span>
                <span className="text-[#6B7D77]">{opening.confidence}</span>
              </>
            ) : null}
          </div>

          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#5B6E69] tabular-nums">
            <span>{price}</span>
            <span aria-hidden="true" className="text-[#B5C1BC]">·</span>
            <span>{formatDuration(poi.averageVisitDurationMinutes)}</span>
            <span aria-hidden="true" className="text-[#B5C1BC]">·</span>
            <span>
              {poi.indoorOutdoor === 'Outdoor'
                ? 'Ngoài trời'
                : poi.indoorOutdoor === 'Indoor'
                  ? 'Trong nhà'
                  : 'Hỗn hợp'}
              {poi.hasShelter ? ', có mái che' : ''}
            </span>
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEEEB] pt-2.5">
          {itinerary ? (() => {
            const added = itinerary.addedPoiIds.has(poi.id);
            const busy = itinerary.busyPoiId === poi.id;
            return (
              <button
                type="button"
                disabled={busy}
                onClick={(event) => {
                  event.stopPropagation();
                  void itinerary.quickAddPoi({ id: poi.id, name: poi.name, city: poi.city });
                }}
                className={`inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-brand-teal disabled:cursor-wait disabled:opacity-60 sm:min-h-8 sm:px-2.5 ${
                  added
                    ? 'bg-[#E8F0EA] text-[#006B5F] hover:bg-[#DCE8E0]'
                    : 'border border-[#DCE2DD] bg-white text-[#174B4A] hover:border-[#174B4A]/40 hover:bg-[#F3F7F4]'
                }`}
              >
                <span aria-hidden="true">{busy ? '…' : added ? '✓' : '+'}</span>
                {busy ? 'Đang thêm…' : added ? 'Đã thêm' : 'Thêm vào lịch trình'}
              </button>
            );
          })() : poi.averageRating === null && poi.reviewCount === 0 ? (
            <span className="text-xs text-[#6B7D77]">Chưa có đánh giá</span>
          ) : null}
          {canDismiss ? (
            <button
              type="button"
              aria-label={`Không quan tâm ${poi.name}`}
              onClick={(event) => {
                event.stopPropagation();
                onNotInterested?.(poi);
              }}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#5B6E69] transition-colors hover:bg-[#F3F4F1] hover:text-[#1C2928] focus-visible:ring-2 focus-visible:ring-brand-teal sm:min-h-8"
            >
              <span aria-hidden="true">⊘</span>
              Không quan tâm
            </button>
          ) : null}
          {onOpenDetail ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onOpenDetail(poi);
              }}
              className="ml-auto inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-bold text-[#006B5F] transition-colors hover:bg-[#E8F7F4] hover:text-[#103B39] focus-visible:outline-offset-2 sm:min-h-8 sm:px-2"
            >
              Xem chi tiết <span aria-hidden="true">→</span>
            </button>
          ) : (
            <Link
              prefetch={false}
              href={`/pois/${poi.id}`}
              onClick={(e) => e.stopPropagation()}
              className="ml-auto inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 text-xs font-bold text-[#006B5F] transition-colors hover:bg-[#E8F7F4] hover:text-[#103B39] focus-visible:outline-offset-2 sm:min-h-8 sm:px-2"
            >
              Xem chi tiết <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
