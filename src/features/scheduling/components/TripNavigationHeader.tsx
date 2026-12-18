'use client';

import Link from 'next/link';

import { itineraryStatusLabel } from '@/lib/displayLabels';
import { formatVnd } from '@/lib/priceLabel';
import { ROUTES } from '@/lib/routes';

import {
  formatTripDateSpanFromStart,
  type TripResponseDto,
} from '../types/schedulingTypes';

interface TripNavigationHeaderProps {
  trip: TripResponseDto;
  currentItineraryId: number;
  currentDayNo?: number | null;
}

function formatDayShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : isoDate;
}

export function TripNavigationHeader({
  trip,
  currentItineraryId,
  currentDayNo,
}: TripNavigationHeaderProps) {
  const dateSpan = formatTripDateSpanFromStart(trip.startDate, trip.dayCount);
  const tripTitle = trip.title?.trim() || `Chuyến đi ${trip.dayCount} ngày`;
  const totalStops = trip.days.reduce((sum, day) => sum + day.stopCount, 0);

  return (
    <section
      aria-label="Tổng quan chuyến nhiều ngày"
      className="space-y-3 rounded-2xl border border-[#DCE2DD] bg-white p-4 shadow-2xs sm:p-5"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#E8F0EA] px-2.5 py-0.5 text-[11px] font-bold text-[#174B4A]">
              Chuyến {trip.dayCount} ngày
            </span>
            {dateSpan && (
              <span className="text-xs font-semibold text-[#5B6E69]">{dateSpan}</span>
            )}
            <span aria-hidden="true" className="text-[#DCE2DD]">•</span>
            <span className="text-xs text-[#5B6E69]">{totalStops} điểm tham quan</span>
          </div>
          <h2 className="mt-1 truncate text-base font-bold tracking-tight text-[#1C2928] sm:text-lg">
            {tripTitle}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B6E69]">
          {trip.lodging && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#DCE2DD] bg-[#FAF9F5] px-3 py-1 font-semibold text-[#1C2928]">
              <span>Nơi ở:</span>
              <span className="max-w-[200px] truncate text-[#174B4A]">{trip.lodging.name}</span>
            </span>
          )}
          {trip.budgetVnd !== null && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#DCE2DD] bg-[#FAF9F5] px-3 py-1 font-semibold text-[#1C2928]">
              <span>Ngân sách chuyến:</span>
              <span className="text-[#174B4A]">{formatVnd(trip.budgetVnd)}</span>
            </span>
          )}
        </div>
      </div>

      {/* Day 1..N Tabs */}
      <nav
        aria-label="Các ngày trong chuyến đi"
        className="flex items-stretch gap-2 overflow-x-auto pb-1"
      >
        {trip.days.map((day) => {
          const isCurrent =
            day.itineraryId === currentItineraryId ||
            (currentDayNo != null && day.dayNo === currentDayNo);
          return (
            <Link
              key={day.dayNo}
              href={ROUTES.itinerary(day.itineraryId)}
              aria-current={isCurrent ? 'page' : undefined}
              className={`flex min-w-[144px] shrink-0 flex-col justify-between gap-1.5 rounded-xl border px-3.5 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A] ${
                isCurrent
                  ? 'border-[#174B4A] bg-[#174B4A] text-white shadow-2xs'
                  : 'border-[#DCE2DD] bg-[#FAF9F5] text-[#1C2928] hover:border-[#174B4A]/50 hover:bg-[#E8F0EA]/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold">
                  Ngày {day.dayNo}
                  <span
                    className={`ml-1.5 font-medium ${
                      isCurrent ? 'text-white/80' : 'text-[#5B6E69]'
                    }`}
                  >
                    {formatDayShortDate(day.date)}
                  </span>
                </span>
                {day.lateMinutes > 0 && (
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      isCurrent
                        ? 'bg-amber-300 text-amber-950'
                        : 'border border-amber-300 bg-[#FEF3E2] text-amber-900'
                    }`}
                  >
                    ⚠ Trễ {day.lateMinutes}p
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className={isCurrent ? 'text-white/90' : 'text-[#5B6E69]'}>
                  {itineraryStatusLabel(day.status)}
                </span>
                <span className={isCurrent ? 'text-white/80' : 'text-[#5B6E69]'}>
                  {day.stopCount} điểm
                </span>
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Unplaced mandatory places banner */}
      {trip.unplacedPlaces.length > 0 && (
        <div
          data-testid="trip-unplaced-places-banner"
          role="status"
          className="rounded-xl border border-amber-300/80 bg-[#FEF3E2] px-4 py-3 text-xs text-amber-950"
        >
          <p className="font-bold text-amber-900">
            Điểm bạn chọn chưa xếp được vào chuyến ({trip.unplacedPlaces.length}):
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {trip.unplacedPlaces.map((place) => (
              <li key={place.poiId} className="font-medium">
                {place.name}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[11px] text-amber-900/90">
            Các điểm này có thể đóng cửa trong các ngày đi hoặc không đủ khung giờ. Bạn có thể tự thêm lại vào ngày phù hợp.
          </p>
        </div>
      )}
    </section>
  );
}
