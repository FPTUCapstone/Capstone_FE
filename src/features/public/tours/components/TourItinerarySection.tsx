'use client';

import { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import type { TourDetailDto, TourScheduleDto } from '../types/tour';
import { buildTourRouteMapModel, formatTourDurationMinutes, tourStopMarkerId } from '../utils/tourRouteMap';
import { getMapboxPublicToken } from '@/lib/mapboxToken';
import { ROUTES } from '@/lib/routes';
import { LazyItineraryMap } from '@/features/scheduling/components/maps/LazyMaps';
import { MARKER_COLORS } from '@/features/scheduling/utils/mapGeometry';
import { ROUTE_LINE_COLOR } from '@/features/scheduling/components/maps/mapboxStyle';

export function summarizeTourItinerary(itinerary: TourDetailDto['itinerary']) {
  const totalStops = itinerary.reduce(
    (sum, day) => sum + (day.stops?.length || day.activities.length), 0,
  );
  const totalMinutes = itinerary.reduce(
    (sum, day) => sum + (day.stops ?? []).reduce(
      (minutes, stop) => minutes + (stop.stayDurationMinutes || 0), 0,
    ), 0,
  );
  return { totalStops, formattedVisitDuration: formatTourDurationMinutes(totalMinutes) };
}

function isNumericPoiId(poiId: string | undefined): boolean {
  return Boolean(poiId && /^[1-9]\d*$/.test(poiId));
}

export function TourItinerarySection({ itinerary, selectedSchedule }: {
  itinerary: TourDetailDto['itinerary'];
  selectedSchedule?: TourScheduleDto;
}) {
  const headingId = useId();
  const [activeDayNumber, setActiveDayNumber] = useState<number | null>(null);
  const [highlightedStopId, setHighlightedStopId] = useState<number | null>(null);
  const [mapUnavailable, setMapUnavailable] = useState(false);

  const { totalStops, formattedVisitDuration } = summarizeTourItinerary(itinerary);
  const visibleItineraryDays = useMemo(
    () =>
      activeDayNumber === null
        ? itinerary
        : itinerary.filter((day) => day.dayNumber === activeDayNumber),
    [itinerary, activeDayNumber],
  );

  const routeMapModel = useMemo(
    () => buildTourRouteMapModel(itinerary, selectedSchedule, activeDayNumber),
    [itinerary, selectedSchedule, activeDayNumber],
  );
  const mapboxToken = getMapboxPublicToken();
  const canRenderInteractiveMap = Boolean(mapboxToken && !mapUnavailable && routeMapModel.markers.length > 0);

  return (
    <section
      id="section-itinerary"
      aria-labelledby={headingId}
      className="scroll-mt-28 rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-2xs sm:p-8"
    >
      <div className="mb-5 flex flex-col gap-3 border-b border-[#DCE2DD] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id={headingId} className="text-lg font-bold text-[#1C2928] sm:text-xl">
            Lịch Trình Chi Tiết
          </h2>
          {totalStops > 0 && (
            <p className="mt-0.5 text-xs text-[#5B6E69]">
              {itinerary.length} ngày • {totalStops} điểm dừng
              {formattedVisitDuration ? ` • Tổng thời gian tại điểm ${formattedVisitDuration}` : ''}
            </p>
          )}
        </div>

        {/* Day Filter Pills (mirroring ViewSuggestedItineraryPage) */}
        {itinerary.length > 1 && (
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
            {itinerary.map((day) => {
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
  );
}
