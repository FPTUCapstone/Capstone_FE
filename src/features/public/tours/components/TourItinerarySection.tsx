'use client';

import { useId } from 'react';
import type { TourDetailDto } from '../types/tour';

export function TourItinerarySection({ itinerary }: { itinerary: TourDetailDto['itinerary'] }) {
  const headingId = useId();
  return (
    <section
      id="section-itinerary"
      aria-labelledby={headingId}
      className="scroll-mt-28 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs"
    >
      <h2 id={headingId} className="mb-6 text-lg sm:text-xl font-bold text-[#1C2928]">
        Lịch Trình Chi Tiết
      </h2>

      {itinerary.length > 0 ? (
        <div className="relative pl-6 sm:pl-8 before:absolute before:top-2 before:bottom-2 before:left-2.5 sm:before:left-3.5 before:w-0.5 before:bg-teal-200 space-y-6">
          {itinerary.map((day) => (
            <div key={day.dayNumber} className="relative">
              {/* Step Icon Milestone Badge */}
              <div className="absolute -left-6 sm:-left-8 top-0 flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full bg-[#103B39] text-white text-xs font-black shadow-xs">
                {day.dayNumber}
              </div>

              <div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    {day.title}
                  </h3>
                  {day.meals && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      <span className="material-symbols-outlined text-xs">restaurant</span>
                      <span>Bữa ăn: {day.meals}</span>
                    </span>
                  )}
                </div>

                {day.description && (
                  <p className="text-xs sm:text-sm text-slate-600 mb-3">{day.description}</p>
                )}

                {day.stops && day.stops.length > 0 ? (
                  <ol className="space-y-3 border-t border-slate-200/60 pt-3">
                    {day.stops.map((stop) => {
                      const noteParts = (stop.notes ?? '').split(' | ');
                      const hasTransportPrefix = noteParts.length > 1 || (stop.notes ?? '').includes(' | ');
                      const transportLabel = hasTransportPrefix ? noteParts[0]?.trim() : '';
                      const detailNote = hasTransportPrefix ? noteParts.slice(1).join(' | ').trim() : stop.notes;
                      return (
                        <li key={stop.sequenceNo} className="flex items-start gap-3 text-xs text-slate-700">
                          <span className="material-symbols-outlined text-base text-[#103B39]">
                            place
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              {stop.plannedTime && (
                                <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-bold text-[#103B39]">
                                  {stop.plannedTime}
                                </span>
                              )}
                              <span className="text-sm font-bold text-slate-900">{stop.poiName}</span>
                              {transportLabel && (
                                <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                  {transportLabel}
                                </span>
                              )}
                            </div>
                            {stop.address && (
                              <span className="block text-[11px] text-slate-500">{stop.address}</span>
                            )}
                            <span className="block text-[11px] text-slate-500">
                              Lưu lại {stop.stayDurationMinutes} phút
                            </span>
                            {detailNote && <p className="mt-1 text-xs text-slate-600">{detailNote}</p>}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <ul className="space-y-1.5 border-t border-slate-200/60 pt-3">
                    {day.activities.map((act, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-slate-700">
                        <span className="material-symbols-outlined text-xs text-[#103B39] mt-0.5">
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
        <p className="text-xs text-slate-500">Lịch trình chi tiết đang được cập nhật.</p>
      )}
    </section>
  );
}
