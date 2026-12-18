import { describe, expect, it } from 'vitest';

import type { TourSearchItemDto } from '../types/tour';
import { buildTourComparison, pricePerDay } from './tourCompare';
import { formatVndPrice } from './tourQuery';

function tour(overrides: Partial<TourSearchItemDto>): TourSearchItemDto {
  return {
    tourId: '1',
    title: 'Tour',
    destinations: ['Đà Nẵng'],
    operatorName: 'Operator',
    durationDays: 2,
    basePrice: 1_000_000,
    currency: 'VND',
    representativeScheduleId: null,
    departureAtUtc: '2026-12-20T01:00:00Z',
    availabilityStatus: 'Available',
    remainingSlots: 10,
    thumbnailUrl: null,
    ...overrides,
  };
}

describe('pricePerDay', () => {
  it('divides the price by the number of days, rounded to a whole dong', () => {
    expect(pricePerDay(tour({ basePrice: 1_000_000, durationDays: 3 }))).toBe(333_333);
  });

  it('is unknown for a tour without a positive duration', () => {
    expect(pricePerDay(tour({ durationDays: 0 }))).toBeNull();
  });
});

describe('buildTourComparison', () => {
  const cheapTotal = tour({ tourId: 'a', title: 'Hội An 2 ngày', basePrice: 800_000, durationDays: 2, remainingSlots: 11, aggregateRating: 4.5 });
  const cheapPerDay = tour({ tourId: 'b', title: 'Miền Trung 5 ngày', basePrice: 2_500_000, durationDays: 5, remainingSlots: 0, aggregateRating: null });

  it('has one column per tour with its title and destinations', () => {
    const { columns } = buildTourComparison([cheapTotal, cheapPerDay]);

    expect(columns.map((column) => column.id)).toEqual(['a', 'b']);
    expect(columns[0]).toMatchObject({ title: 'Hội An 2 ngày', subtitle: 'Đà Nẵng' });
  });

  it('marks the cheapest total price and the cheapest price per day separately', () => {
    const { rows } = buildTourComparison([cheapTotal, cheapPerDay]);

    const total = rows.find((row) => row.label === 'Giá từ');
    const perDay = rows.find((row) => row.label === 'Giá mỗi ngày');
    expect(total?.values).toEqual([formatVndPrice(800_000), formatVndPrice(2_500_000)]);
    expect(total?.bestIndexes).toEqual([0]);
    expect(perDay?.values).toEqual([formatVndPrice(400_000), formatVndPrice(500_000)]);
    expect(perDay?.bestIndexes).toEqual([0]);

    const reversed = buildTourComparison([cheapTotal, tour({ tourId: 'c', basePrice: 1_000_000, durationDays: 4 })]);
    expect(reversed.rows.find((row) => row.label === 'Giá từ')?.bestIndexes).toEqual([0]);
    expect(reversed.rows.find((row) => row.label === 'Giá mỗi ngày')?.bestIndexes).toEqual([1]);
  });

  it('shows duration, seats, operator and rating, with honest fallbacks', () => {
    const { rows } = buildTourComparison([cheapTotal, cheapPerDay]);
    const byLabel = Object.fromEntries(rows.map((row) => [row.label, row.values]));

    expect(byLabel['Thời lượng']).toEqual(['2 ngày', '5 ngày']);
    expect(byLabel['Chỗ còn']).toEqual(['11 chỗ', 'Hết chỗ']);
    expect(byLabel['Nhà tổ chức']).toEqual(['Operator', 'Operator']);
    expect(byLabel['Đánh giá']).toEqual(['4.5 / 5', 'Chưa có đánh giá']);
  });

  it('says that the comparison stays inside TripMate', () => {
    expect(buildTourComparison([cheapTotal, cheapPerDay]).note).toContain('trong TripMate');
  });
});
