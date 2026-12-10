import {
  cheapestIndexes,
} from '@/features/price-comparison/compareHelpers';
import type { CompareColumn, CompareRow } from '@/features/price-comparison/PriceCompareDialog';

import type { TourSearchItemDto } from '../types/tour';
import { formatDateDisplay, formatVndPrice } from './tourQuery';

export interface TourComparison {
  columns: CompareColumn[];
  rows: CompareRow[];
  note: string;
}

/** Price per day of the tour, whole dong; null when the duration is not a positive number of days. */
export function pricePerDay(tour: TourSearchItemDto): number | null {
  return tour.durationDays > 0 ? Math.round(tour.basePrice / tour.durationDays) : null;
}

/**
 * The table of the chosen tours. "Giá từ" is the lowest total, "Giá mỗi ngày" evens out tours of different
 * length, so a long tour is not called dearer only because it lasts longer.
 */
export function buildTourComparison(tours: TourSearchItemDto[]): TourComparison {
  const perDay = tours.map(pricePerDay);

  return {
    columns: tours.map((tour) => ({
      id: tour.tourId,
      title: tour.title,
      subtitle: tour.destinations.join(', ') || undefined,
    })),
    rows: [
      {
        label: 'Giá từ',
        values: tours.map((tour) => formatVndPrice(tour.basePrice)),
        bestIndexes: cheapestIndexes(tours.map((tour) => tour.basePrice)),
      },
      {
        label: 'Giá mỗi ngày',
        values: perDay.map((value) => (value === null ? 'Chưa xác định' : formatVndPrice(value))),
        bestIndexes: cheapestIndexes(perDay),
      },
      { label: 'Thời lượng', values: tours.map((tour) => `${tour.durationDays} ngày`) },
      { label: 'Khởi hành', values: tours.map((tour) => formatDateDisplay(tour.departureAtUtc)) },
      {
        label: 'Chỗ còn',
        values: tours.map((tour) =>
          tour.remainingSlots === null ? 'Chưa rõ' : tour.remainingSlots === 0 ? 'Hết chỗ' : `${tour.remainingSlots} chỗ`),
      },
      { label: 'Nhà tổ chức', values: tours.map((tour) => tour.operatorName) },
      {
        label: 'Đánh giá',
        values: tours.map((tour) =>
          typeof tour.aggregateRating === 'number' ? `${tour.aggregateRating.toFixed(1)} / 5` : 'Chưa có đánh giá'),
      },
    ],
    note: 'Chỉ so sánh các tour đang có trong TripMate theo giá hiển thị, không so với giá ở nơi khác.',
  };
}
