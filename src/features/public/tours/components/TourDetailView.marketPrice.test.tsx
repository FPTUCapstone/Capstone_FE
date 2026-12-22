import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getTourMarketPrices } from '../services/tourMarketPriceApi';
import type { TourMarketComparisonDto } from '../types/marketPrice';
import type { TourDetailDto } from '../types/tour';
import { TourDetailView } from './TourDetailView';

vi.mock('../services/tourMarketPriceApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/tourMarketPriceApi')>();
  return {
    ...actual,
    getTourMarketPrices: vi.fn(),
  };
});

vi.mock('./TourItinerarySection', () => ({
  summarizeTourItinerary: () => ({ totalStops: 1, formattedVisitDuration: '1 giờ' }),
  TourItinerarySection: () => <div data-testid="tour-itinerary-section" />,
}));

const tour: TourDetailDto = {
  tourId: '170',
  title: 'Bà Nà Hills & Cầu Vàng trọn gói',
  description: 'Tour trải nghiệm Bà Nà Hills trọn ngày.',
  destinations: ['Đà Nẵng'],
  meetingPoint: 'Trung tâm Đà Nẵng',
  operatorName: 'Danang Heritage Travel',
  durationDays: 1,
  basePrice: 1_350_000,
  currency: 'VND',
  images: [],
  inclusions: ['Cáp treo khứ hồi', 'Buffet trưa'],
  exclusions: ['Chi phí cá nhân'],
  cancellationPolicy: '',
  cancellationRules: [],
  itinerary: [],
  schedules: [
    {
      scheduleId: '1',
      tourId: '170',
      startDatetime: '2026-12-30T01:00:00Z',
      endDatetime: '2026-12-30T10:00:00Z',
      meetingPoint: 'Trung tâm Đà Nẵng',
      price: 1_350_000,
      currency: 'VND',
      remainingSlots: 8,
      status: 'Available',
      bookable: true,
    },
    {
      scheduleId: '2',
      tourId: '170',
      startDatetime: '2027-01-02T01:00:00Z',
      endDatetime: '2027-01-02T10:00:00Z',
      meetingPoint: 'Trung tâm Đà Nẵng',
      price: 1_650_000,
      currency: 'VND',
      remainingSlots: 6,
      status: 'Available',
      bookable: true,
    },
  ],
  hasBookableSchedule: true,
  aggregateRating: 4.8,
  reviewCount: 12,
  reviews: [],
  asOfUtc: '2026-12-22T09:00:00Z',
};

const comparison: TourMarketComparisonDto = {
  tourId: '170',
  tourTitle: tour.title,
  destinations: ['Đà Nẵng'],
  durationDays: 1,
  tripMatePrice: 1_350_000,
  tripMatePricePerDay: 1_350_000,
  currency: 'VND',
  summary: {
    referenceCount: 2,
    lowestExternalPrice: 1_400_000,
    highestExternalPrice: 1_500_000,
    averageExternalPrice: 1_450_000,
    lowestExternalPricePerDay: 1_400_000,
    averageExternalPricePerDay: 1_450_000,
    savingsVsLowestVnd: 50_000,
    savingsVsLowestPercent: 3.6,
    savingsVsAverageVnd: 100_000,
    savingsVsAveragePercent: 6.9,
    position: 'Cheaper',
    lastObservedAtUtc: '2026-12-22T09:00:00Z',
  },
  references: [
    {
      referenceId: '1',
      sourceName: 'Traveloka',
      externalTourTitle: 'Tour Bà Nà Hills Traveloka',
      externalUrl: 'https://www.traveloka.com/vi-vn/activities/search?st=Ba+Na',
      priceVnd: 1_400_000,
      currency: 'VND',
      durationDays: 1,
      pricePerDay: 1_400_000,
      priceDiffVnd: 50_000,
      priceDiffPercent: 3.6,
      inclusionsSummary: 'Cáp treo + buffet trưa',
      notes: null,
      observedAtUtc: '2026-12-22T09:00:00Z',
    },
    {
      referenceId: '2',
      sourceName: 'Klook',
      externalTourTitle: 'Tour Bà Nà Hills Klook',
      externalUrl: 'https://www.klook.com/vi/search/result/?query=Ba+Na',
      priceVnd: 1_500_000,
      currency: 'VND',
      durationDays: 1,
      pricePerDay: 1_500_000,
      priceDiffVnd: 150_000,
      priceDiffPercent: 10,
      inclusionsSummary: 'Cáp treo + buffet trưa + HDV',
      notes: 'Gói ghép đoàn',
      observedAtUtc: '2026-12-22T09:00:00Z',
    },
  ],
  quickSearchLinks: [
    { sourceName: 'Klook', searchUrl: 'https://www.klook.com/vi/search/result/?query=Ba+Na' },
  ],
  asOfUtc: '2026-12-22T09:00:00Z',
};

describe('TourDetailView external market price comparison', () => {
  beforeEach(() => {
    vi.mocked(getTourMarketPrices).mockReset().mockResolvedValue(comparison);
  });

  it('renders the external seller comparison section and updates deltas when another schedule is chosen', async () => {
    render(<TourDetailView tour={tour} />);

    const section = document.getElementById('section-price-comparison') as HTMLElement;
    expect(section).toBeTruthy();

    await waitFor(() => expect(within(section).getByText('Tour Bà Nà Hills Klook')).toBeTruthy());
    expect(within(section).getByText(/thấp hơn mặt bằng 2 nơi bán tour khác/)).toBeTruthy();

    // Switch to the 02/01/2027 schedule (1.650.000đ): TripMate becomes higher than the 1.450.000đ average
    const higherScheduleButton = screen.getByRole('button', { name: /02\/01\/2027/ });
    fireEvent.click(higherScheduleButton);

    expect(within(section).getByText(/cao hơn trung bình 2 nơi bán tour khác/)).toBeTruthy();
  });
});
