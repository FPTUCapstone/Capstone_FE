'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ROUTES } from '@/lib/routes';
import {
  formatVietnamDayLabel,
  formatVietnamTime,
  ItineraryBoundaryLegDto,
  ItineraryDetailItemDto,
  ItineraryLocationDto,
  LegTransportMode,
  TransportMode,
  vietnamDayKey,
} from '../types/schedulingTypes';
import {
  arrivalShiftLabel,
  formatPoiCategoryVi,
  isLunchBreak,
  legBufferMinutes,
  LUNCH_BREAK_LABEL,
  lunchCardAfterIndex,
  MOTORBIKE_ESTIMATE_NOTE,
  stopCountLabel,
  stopDisplayName,
  stopExplanation,
  withoutPostcode,
} from '../utils/itineraryPresentation';
import { formatPriceLabel } from '@/lib/priceLabel';
import { isSameLocation, legIdBetweenItems, legIdFromStart, legIdToEnd } from '../utils/mapGeometry';
import { ItineraryLegRow } from './ItineraryLegRow';
import { ItineraryStopMenu, StopMenuAction } from './ItineraryStopMenu';

interface ItineraryTimelineProps {
  items: ItineraryDetailItemDto[];
  /** Trip start (itinerary validFrom): stops on a later day than this carry a day label. */
  tripStart?: string | null;
  /** Trip default mode, used for legs planned before per-leg modes existed. */
  tripTransportMode?: TransportMode | null;
  /** Owner and not navigating: leg and stop edits are offered. */
  editable?: boolean;
  /** An edit is being saved: edit controls are disabled. */
  busy?: boolean;
  /** Arrival shift in minutes per POI after the last edit (Review 2, D11-3). */
  arrivalShifts?: ReadonlyMap<number, number>;
  /** Changes the mode of the leg leaving the visit with this POI. */
  onChangeLegMode?: (fromPoiId: number, mode: LegTransportMode) => void;
  /** Trip end (itinerary validTo), used to decide whether the trip covers lunch. */
  tripEnd?: string | null;
  /** "⋯" menu actions (Review 2, D4/D11-5). */
  onReplaceStop?: (item: ItineraryDetailItemDto) => void;
  onRemoveStop?: (item: ItineraryDetailItemDto) => void;
  onViewReviews?: (item: ItineraryDetailItemDto) => void;
  /** Lunch card / "＋ Thêm quán ăn": suggest restaurants after this item (D11-1). */
  onAddFood?: (afterItem: ItineraryDetailItemDto) => void;
  /** Stop highlighted from the map (and reported back on hover). */
  highlightedItemId?: number | null;
  onHighlightItem?: (itemId: number | null) => void;
  /** Legs (by `legIdBetweenItems`) the map can show: their pill becomes a button. */
  selectableLegIds?: ReadonlySet<string>;
  /** Leg currently shown on its own on the map. */
  selectedLegId?: string | null;
  onSelectLeg?: (legId: string) => void;
  startLocation?: ItineraryLocationDto | null;
  endLocation?: ItineraryLocationDto | null;
  initialLeg?: ItineraryBoundaryLegDto | null;
  returnLeg?: ItineraryBoundaryLegDto | null;
  /** TM-234: risk text per flagged item id (pre-trip check); those stops carry a "Cần xem lại" badge. */
  riskTexts?: ReadonlyMap<number, string>;
  /** UC-10 draft overflow: show "Mới" badges and draft stay editing controls. */
  isDraft?: boolean;
  stayDrafts?: ReadonlyMap<number, string>;
  onChangeStayMinutes?: (poiId: number, value: string) => void;
  onRescheduleStays?: () => void;
  hasStayChanges?: boolean;
  stayValidationError?: string | null;
  onDismissFillStop?: (item: ItineraryDetailItemDto) => void;
  /** Resolved POI cover URLs keyed by poiId. */
  poiPhotoUrls?: Record<number, string | null | undefined>;
}

export function ItineraryTimeline({
  items,
  tripStart,
  tripTransportMode = null,
  editable = false,
  busy = false,
  arrivalShifts,
  onChangeLegMode,
  tripEnd,
  onReplaceStop,
  onRemoveStop,
  onViewReviews,
  onAddFood,
  highlightedItemId = null,
  onHighlightItem,
  selectableLegIds,
  selectedLegId = null,
  onSelectLeg,
  startLocation = null,
  endLocation = null,
  initialLeg = null,
  returnLeg = null,
  riskTexts,
  isDraft = false,
  stayDrafts,
  onChangeStayMinutes,
  onRescheduleStays,
  hasStayChanges = false,
  stayValidationError = null,
  onDismissFillStop,
  poiPhotoUrls,
}: ItineraryTimelineProps) {
  const [failedThumbnails, setFailedThumbnails] = useState<Set<string>>(() => new Set());

  if (!items || items.length === 0) {
    return (
      <div className="rounded-2xl border border-[#DCE2DD] bg-white p-8 text-center text-[#5B6E69] shadow-2xs">
        <p className="text-sm font-medium">Chưa có điểm dừng nào trong lịch trình này.</p>
      </div>
    );
  }

  const formatTime = (isoString?: string): string => formatVietnamTime(isoString);
  // A trip may cross midnight: label each day once when the trip spans several days, counting
  // the start day too (an evening start whose stops all fall on the next morning).
  const spansDays =
    new Set([
      ...(tripStart ? [vietnamDayKey(tripStart)] : []),
      ...items.map((item) => vietnamDayKey(item.plannedArrival)),
    ]).size > 1;

  const legMode = (item: ItineraryDetailItemDto) => item.transportModeFromPrevious ?? tripTransportMode;
  const hasMotorbikeLeg =
    isVisibleMotorbikeBoundaryLeg(initialLeg) ||
    isVisibleMotorbikeBoundaryLeg(returnLeg) ||
    items.some(
      (item, index) =>
        index > 0 &&
        item.travelDurationFromPreviousMinutes !== null &&
        item.travelDurationFromPreviousMinutes !== undefined &&
        legMode(item) === 'Motorbike',
    );

  const visitCount = items.filter((item) => item.kind === 'Visit' && item.poiId !== null).length;
  const canAddFood = editable && onAddFood !== undefined;
  // UC-10 phase 1a: a planned lunch break already marks lunch, so it offers the restaurant choice itself
  // and the separate D11-1 lunch card is not shown.
  const hasLunchBreak = items.some(
    (item) => (item.kind ?? (item as unknown as { itemKind?: string }).itemKind) === 'Rest' && isLunchBreak(item),
  );
  const lunchAfterIndex =
    canAddFood && !hasLunchBreak ? lunchCardAfterIndex(items, tripStart, tripEnd) : null;
  const lastItem = items[items.length - 1];

  const startName = withoutPostcode(startLocation?.name?.trim() ?? '') || null;
  const startLabel = startName ?? 'Điểm xuất phát';
  const endsAtStart = isSameLocation(startLocation, endLocation);
  const endName = withoutPostcode(endLocation?.name?.trim() ?? '') || null;
  const endLabel = endsAtStart
    ? startName
      ? `Quay về ${startName}`
      : 'Quay về điểm xuất phát'
    : (endName ?? 'Điểm kết thúc');
  const startTimeLabel = tripStart ? formatTime(tripStart) : '--:--';
  const endTimeLabel = tripEnd ? formatTime(tripEnd) : '--:--';
  const firstItemWithCoords = items.find(
    (item) => typeof item.latitude === 'number' && typeof item.longitude === 'number',
  );
  const lastItemWithCoords = [...items]
    .reverse()
    .find((item) => typeof item.latitude === 'number' && typeof item.longitude === 'number');
  const startLegId = firstItemWithCoords ? legIdFromStart(firstItemWithCoords.itemId) : null;
  const endLegId = lastItemWithCoords ? legIdToEnd(lastItemWithCoords.itemId, endsAtStart) : null;

  const stopActions = (item: ItineraryDetailItemDto): StopMenuAction[] => {
    if (item.kind !== 'Visit' || item.poiId === null) return [];
    const actions: StopMenuAction[] = [];
    if (editable && onReplaceStop) {
      actions.push({ label: 'Thay địa điểm', onSelect: () => onReplaceStop(item), disabled: busy });
    }
    if (editable && onRemoveStop) {
      actions.push({
        label: 'Bỏ khỏi lịch',
        onSelect: () => onRemoveStop(item),
        // An itinerary keeps at least one visit.
        disabled: busy || visitCount <= 1,
      });
    }
    if (onViewReviews) {
      actions.push({ label: 'Xem đánh giá', onSelect: () => onViewReviews(item) });
    }
    return actions;
  };

  return (
    <div className="relative space-y-5">
      <div className="flex flex-col gap-2 border-b border-[#DCE2DD] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-bold text-[#1C2928] sm:text-lg">
          Lộ trình tham quan chi tiết ({stopCountLabel(items)})
        </h2>
        {editable && onRescheduleStays && visitCount > 0 && (
          <button
            type="button"
            onClick={onRescheduleStays}
            disabled={busy || !hasStayChanges}
            className="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#174B4A] px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Xếp lại lịch
          </button>
        )}
      </div>

      {stayValidationError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800">
          {stayValidationError}
        </div>
      )}

      {hasMotorbikeLeg && (
        <p className="text-xs text-[#5B6E69]">{MOTORBIKE_ESTIMATE_NOTE}</p>
      )}

      <div className="space-y-4">
        {/* Starting Point anchor + Approach Leg (ADR-0007) */}
        {initialLeg !== null && (
          <div className="relative" data-testid="boundary-start-anchor">
            <div
              className="pointer-events-none absolute left-4 top-6 -bottom-4 w-0.5 bg-[#DCE2DD]"
              aria-hidden="true"
            />
            <BoundaryAnchorRow
              badge="B"
              badgeClassName="bg-[#1C2928]"
              timeLabel={startTimeLabel}
              label={startLabel}
              className="pb-3"
            />
            {initialLeg.durationMinutes > 0 && (
              <ItineraryLegRow
                fromName={startLabel}
                toName={stopDisplayName(items[0])}
                minutes={initialLeg.durationMinutes}
                bufferMinutes={legBufferMinutes(tripStart, items[0].plannedArrival, initialLeg.durationMinutes)}
                meters={initialLeg.distanceMeters}
                mode={initialLeg.transportMode}
                showWalkHint={false}
                showRail
                onSelect={
                  onSelectLeg && startLegId && selectableLegIds?.has(startLegId)
                    ? () => onSelectLeg(startLegId)
                    : undefined
                }
                selected={startLegId !== null && selectedLegId === startLegId}
              />
            )}
          </div>
        )}

        {items.map((item, index) => {
          const isRest = (item.kind ?? (item as unknown as { itemKind?: string }).itemKind) === 'Rest';
          const isDining = item.costKind === 'AverageSpend' ||
            Boolean(item.category && /ẩm thực|quán|nhà hàng|food|restaurant|cafe|coffee|ăn uống/i.test(item.category));
          const isRestCard = isRest || isDining;
          const isLunch = isRest && isLunchBreak(item);
          const stopTitle = item.poiName || (isLunch ? LUNCH_BREAK_LABEL : 'Điểm dừng chân theo lộ trình');
          const primaryThumb =
            !isRest && item.poiId !== null
              ? (item.thumbnailUrl?.trim() || poiPhotoUrls?.[item.poiId]?.trim() || null)
              : null;
          const resolvedPhotoUrl =
            primaryThumb && !failedThumbnails.has(primaryThumb) ? primaryThumb : null;
          const explanation = stopExplanation(item);
          const isLast = index === items.length - 1;
          const arrivalTime = formatTime(item.plannedArrival);
          const departureTime = formatTime(item.plannedDeparture);
          const previous = index > 0 ? items[index - 1] : null;
          const previousIsRest = previous
            ? (previous.kind ?? (previous as unknown as { itemKind?: string }).itemKind) === 'Rest'
            : false;
          // A leg can be switched and hinted only when it connects two visit stops (rest stops are auto-generated).
          const isBetweenVisits = previous !== null && !previousIsRest && !isRest;
          const previousVisitPoiId =
            previous && previous.kind === 'Visit' && previous.poiId !== null ? previous.poiId : null;
          const shift = item.poiId !== null ? arrivalShifts?.get(item.poiId) : undefined;
          const startsNewDay =
            spansDays &&
            (index === 0 ||
              vietnamDayKey(items[index - 1].plannedArrival) !==
                vietnamDayKey(item.plannedArrival));
          const badgeLabel = isDining
            ? 'Ăn uống / Nghỉ ngơi'
            : isLunch
              ? 'Nghỉ trưa — chưa chọn quán'
              : isRest
                ? item.poiId === null
                  ? 'Nghỉ tự do — chưa chọn địa điểm'
                  : 'Nghỉ ngơi'
                : 'Điểm tham quan';

          return (
            <div
              key={item.itemId || item.sequenceNo || index}
              className="relative"
              data-item-id={item.itemId}
              data-highlighted={highlightedItemId === item.itemId ? 'true' : undefined}
              onMouseEnter={onHighlightItem ? () => onHighlightItem(item.itemId) : undefined}
              onMouseLeave={onHighlightItem ? () => onHighlightItem(null) : undefined}
              onFocus={onHighlightItem ? () => onHighlightItem(item.itemId) : undefined}
              onBlur={onHighlightItem ? () => onHighlightItem(null) : undefined}
            >
              {startsNewDay && (
                <div
                  id={`day-section-${vietnamDayKey(item.plannedArrival)}`}
                  className="relative z-10 mb-3 scroll-mt-28 bg-[#F7F5EF] py-1"
                >
                  <p className="text-sm font-bold capitalize text-[#174B4A]">
                    {formatVietnamDayLabel(item.plannedArrival)}
                  </p>
                </div>
              )}
              {/* Incoming leg from the previous stop (Review 2, D5) */}
              {index > 0 &&
                item.travelDurationFromPreviousMinutes !== null &&
                item.travelDurationFromPreviousMinutes !== undefined && (
                  <ItineraryLegRow
                    fromName={previous ? stopDisplayName(previous) : undefined}
                    toName={stopDisplayName(item)}
                    onSelect={
                      onSelectLeg && previous && selectableLegIds?.has(legIdBetweenItems(previous.itemId, item.itemId))
                        ? () => onSelectLeg(legIdBetweenItems(previous.itemId, item.itemId))
                        : undefined
                    }
                    selected={previous !== null && selectedLegId === legIdBetweenItems(previous.itemId, item.itemId)}
                    minutes={item.travelDurationFromPreviousMinutes}
                    bufferMinutes={legBufferMinutes(
                      previous?.plannedDeparture,
                      item.plannedArrival,
                      item.travelDurationFromPreviousMinutes,
                    )}
                    meters={item.travelDistanceFromPreviousMeters}
                    mode={legMode(item)}
                    disabled={busy}
                    showWalkHint={isBetweenVisits}
                    showRail={!startsNewDay}
                    onChangeMode={
                      editable && onChangeLegMode && isBetweenVisits && previousVisitPoiId !== null
                        ? (mode) => onChangeLegMode(previousVisitPoiId, mode)
                        : undefined
                    }
                  />
                )}

              {/* Connecting vertical rail to the next item (or Return Leg) */}
              {(!isLast || returnLeg !== null) && (
                <div
                  className={`pointer-events-none absolute left-4 -bottom-4 w-0.5 bg-[#DCE2DD] ${
                    index === 0 && initialLeg === null ? 'top-8' : startsNewDay ? 'top-12' : 'top-0'
                  }`}
                  aria-hidden="true"
                />
              )}

              {/* Stop Card */}
              <div
                className={`relative ml-11 sm:ml-12 rounded-2xl border shadow-2xs transition ${
                  resolvedPhotoUrl ? 'flex flex-col sm:flex-row' : 'p-4 sm:p-5'
                } ${
                  highlightedItemId === item.itemId ? 'ring-2 ring-[#174B4A]/45 border-[#174B4A]/50 ' : ''
                }${
                  item.isUnavailable
                    ? 'border-rose-200 bg-rose-50/40'
                    : isRestCard
                    ? 'border-[#D9A986]/60 bg-amber-50/40 hover:border-[#B96D4C]/70'
                    : 'border-[#DCE2DD] bg-white hover:border-[#174B4A]/40'
                }`}
              >
                {/* Upper rail stub into the final stop pin */}
                {isLast && (index > 0 || initialLeg !== null) && !startsNewDay && returnLeg === null && (
                  <div
                    className="pointer-events-none absolute -left-7 sm:-left-8 -top-4 h-12 w-0.5 bg-[#DCE2DD]"
                    aria-hidden="true"
                  />
                )}

                {/* Circular numbered pin anchored to the left timeline rail */}
                <div
                  className={`absolute -left-11 sm:-left-12 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white shadow-xs ring-4 ring-[#F7F5EF] ${
                    item.isUnavailable
                      ? 'bg-rose-600'
                      : isRestCard
                      ? 'bg-[#B96D4C]'
                      : 'bg-[#174B4A]'
                  }`}
                >
                  {item.sequenceNo}
                </div>

                {/* Large POI Cover Media (left on desktop, top on narrow viewports) */}
                {resolvedPhotoUrl && (
                  <div className="relative h-44 shrink-0 overflow-hidden rounded-t-[15px] bg-[#E8F0EA] sm:h-auto sm:w-52 sm:rounded-l-[15px] sm:rounded-tr-none">
                    {/* eslint-disable-next-line @next/next/no-img-element -- external POI thumbnails come from arbitrary CDN hosts */}
                    <img
                      src={resolvedPhotoUrl}
                      alt={stopTitle}
                      loading="lazy"
                      onError={() => {
                        setFailedThumbnails((prev) => {
                          if (prev.has(resolvedPhotoUrl)) return prev;
                          const next = new Set(prev);
                          next.add(resolvedPhotoUrl);
                          return next;
                        });
                      }}
                      className="h-full w-full object-cover transition duration-300 hover:scale-[1.03]"
                    />
                    <div
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#102A29]/45 via-transparent to-transparent"
                      aria-hidden="true"
                    />
                  </div>
                )}

                {/* Content body */}
                <div className={`min-w-0 flex-1 ${resolvedPhotoUrl ? 'p-4 sm:p-5' : ''}`}>
                  {/* Top row: Time-first schedule + quiet tags + actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold tabular-nums text-[#1C2928] sm:text-sm">
                        {arrivalTime} - {departureTime}
                      </span>

                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          isRestCard
                            ? 'bg-[#B96D4C]/15 text-[#995436]'
                            : 'bg-[#E8F0EA] text-[#174B4A]'
                        }`}
                      >
                        {isLunch && (
                          <span className="material-symbols-outlined mr-1 !text-[14px]" aria-hidden="true">
                            restaurant
                          </span>
                        )}
                        {badgeLabel}
                      </span>

                      {item.category && (
                        <span className="inline-flex items-center rounded-full border border-[#DCE2DD]/80 bg-[#F7F5EF] px-2.5 py-0.5 text-[11px] font-medium text-[#5B6E69]">
                          {formatPoiCategoryVi(item.category)}
                        </span>
                      )}

                      {isDraft && item.addedByFill && (
                        <span
                          data-testid={`fill-new-badge-${item.itemId}`}
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800"
                        >
                          <span>Mới</span>
                          {editable && onDismissFillStop && item.poiId !== null && visitCount > 1 && (
                            <button
                              type="button"
                              onClick={() => onDismissFillStop(item)}
                              disabled={busy}
                              aria-label={`Bỏ điểm gợi ý ${stopTitle}`}
                              className="inline-flex h-4 w-4 items-center justify-center rounded-full text-xs leading-none hover:bg-emerald-200/80 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <span aria-hidden="true">×</span>
                            </button>
                          )}
                        </span>
                      )}

                      {item.isUnavailable && (
                        <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800">
                          Tạm ngưng hoạt động
                        </span>
                      )}

                      {riskTexts?.has(item.itemId) && (
                        <span
                          title={riskTexts.get(item.itemId)}
                          className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900"
                        >
                          Cần xem lại
                        </span>
                      )}

                      {shift !== undefined && (
                        <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                          {arrivalShiftLabel(shift)}
                        </span>
                      )}
                    </div>

                    <ItineraryStopMenu
                      stopName={stopDisplayName(item)}
                      actions={stopActions(item)}
                    />
                  </div>

                  {/* Stop title */}
                  <h3 className="mt-2 text-base font-bold text-[#1C2928] sm:text-[17px]">
                    {stopTitle}
                  </h3>

                  {/* Editorial explanation with subtle left accent bar (UC-10) */}
                  {explanation && explanation !== stopTitle && (
                    <p
                      className={`mt-2 border-l-2 pl-3 text-xs leading-relaxed text-[#5B6E69] sm:text-sm ${
                        isRestCard ? 'border-[#B96D4C]/60' : 'border-[#174B4A]/50'
                      }`}
                    >
                      {explanation}
                    </p>
                  )}

                  {/* Bottom metadata row */}
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-[#DCE2DD]/60 pt-2.5 text-xs text-[#5B6E69]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>
                        Thời gian dừng:{' '}
                        <strong className="font-semibold text-[#1C2928]">
                          {item.stayDurationMinutes} phút
                        </strong>
                      </span>
                      {editable && !isRest && item.poiId !== null && onChangeStayMinutes && (
                        <label className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2DD] bg-[#F7F5EF] px-2 py-0.5 text-[11px] font-medium text-[#5B6E69]">
                          <span>Chỉnh:</span>
                          <input
                            type="number"
                            min={15}
                            max={600}
                            step={5}
                            disabled={busy}
                            aria-label={`Thời gian dừng tại ${stopTitle} (phút)`}
                            value={stayDrafts?.get(item.poiId) ?? String(item.stayDurationMinutes)}
                            onChange={(e) => onChangeStayMinutes(item.poiId!, e.target.value)}
                            className="w-16 rounded border border-[#DCE2DD] bg-white px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums text-[#1C2928] focus:border-[#174B4A] focus:outline-none disabled:opacity-60"
                          />
                          <span>phút</span>
                        </label>
                      )}
                      {item.isDurationCompressed && (
                        <span
                          className="inline-flex items-center rounded-full bg-[#E8F0EA] px-2 py-0.5 text-[10px] font-semibold text-[#174B4A]"
                          title="Đã tối ưu thời gian để vừa lịch trình"
                        >
                          Tối ưu lịch trình
                        </span>
                      )}
                    </div>

                    <span aria-hidden="true" className="text-[#DCE2DD]">•</span>

                    <strong className="font-semibold text-[#1C2928]">
                      {formatPriceLabel(item.estimatedCost, item.costKind)}
                    </strong>

                    {/* Link to POI details (UC-12) if poiId exists */}
                    {item.poiId ? (
                      <Link
                        href={ROUTES.poi(item.poiId)}
                        className="ml-auto inline-flex items-center gap-1 font-semibold text-[#174B4A] transition hover:text-[#103B39] hover:underline"
                      >
                        <span>Chi tiết địa điểm</span>
                        <span aria-hidden="true">→</span>
                      </Link>
                    ) : isRest && canAddFood && previous ? (
                      // A lunch break or free rest without a place: the chosen food or drink place goes right after
                      // the stop before it, and the backend then drops the break (the meal or drink is the rest).
                      <button
                        type="button"
                        onClick={() => onAddFood?.(previous)}
                        disabled={busy}
                        className="ml-auto rounded-lg bg-[#B96D4C] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#995436] disabled:opacity-60"
                      >
                        Chọn quán
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>

              {lunchAfterIndex === index && onAddFood && (
                <div className="ml-11 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[#B96D4C]/50 bg-[#FEF3E2]/60 px-4 py-3 text-sm text-[#1C2928] sm:ml-12">
                  <span className="font-semibold">🍜 Bữa trưa?</span>
                  <button
                    type="button"
                    onClick={() => onAddFood(item)}
                    disabled={busy}
                    className="rounded-lg bg-[#B96D4C] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#995436] disabled:opacity-60"
                  >
                    Chọn quán
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {/* Return Leg + End Location anchor (ADR-0007) */}
        {returnLeg !== null && (
          <div className="relative" data-testid="boundary-end-anchor">
            {returnLeg.durationMinutes > 0 && (
              <ItineraryLegRow
                fromName={stopDisplayName(lastItem)}
                toName={endLabel}
                minutes={returnLeg.durationMinutes}
                bufferMinutes={legBufferMinutes(lastItem.plannedDeparture, tripEnd, returnLeg.durationMinutes)}
                meters={returnLeg.distanceMeters}
                mode={returnLeg.transportMode}
                showWalkHint={false}
                showRail
                onSelect={
                  onSelectLeg && endLegId && selectableLegIds?.has(endLegId)
                    ? () => onSelectLeg(endLegId)
                    : undefined
                }
                selected={endLegId !== null && selectedLegId === endLegId}
              />
            )}
            <BoundaryAnchorRow
              badge={endsAtStart ? 'B' : 'K'}
              badgeClassName={endsAtStart ? 'bg-[#1C2928]' : 'bg-[#7c3aed]'}
              timeLabel={endTimeLabel}
              label={endLabel}
              className="pt-1"
              showTopConnector={returnLeg.durationMinutes === 0}
            />
          </div>
        )}
      </div>

      {canAddFood && lastItem && (
        <button
          type="button"
          onClick={() => onAddFood(lastItem)}
          disabled={busy}
          className="ml-11 w-[calc(100%-2.75rem)] rounded-xl border border-dashed border-[#DCE2DD] bg-white/70 px-4 py-3 text-sm font-semibold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-white disabled:opacity-60 sm:ml-12 sm:w-[calc(100%-3rem)]"
        >
          ＋ Thêm quán ăn
        </button>
      )}
    </div>
  );
}

function isVisibleMotorbikeBoundaryLeg(leg: ItineraryBoundaryLegDto | null): boolean {
  return leg !== null && leg.durationMinutes > 0 && leg.transportMode === 'Motorbike';
}

interface BoundaryAnchorRowProps {
  badge: 'B' | 'K';
  badgeClassName: string;
  timeLabel: string;
  label: string;
  className: string;
  showTopConnector?: boolean;
}

function BoundaryAnchorRow({
  badge,
  badgeClassName,
  timeLabel,
  label,
  className,
  showTopConnector = false,
}: BoundaryAnchorRowProps) {
  return (
    <div className={`relative flex items-center gap-3 ${className}`}>
      {showTopConnector && (
        <div
          className="pointer-events-none absolute left-4 -top-4 h-8 w-0.5 bg-[#DCE2DD]"
          aria-hidden="true"
        />
      )}
      <div
        className={`z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-xs ring-4 ring-[#F7F5EF] ${badgeClassName}`}
      >
        {badge}
      </div>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
        {timeLabel !== '--:--' && (
          <span className="text-xs font-bold tabular-nums text-[#1C2928] sm:text-sm">
            {timeLabel}
          </span>
        )}
        <span className="truncate text-sm font-semibold text-[#1C2928]">{label}</span>
      </div>
    </div>
  );
}
