import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { TourMarketPriceSummaryDto } from '../types/marketPrice';
import type { TourSearchItemDto } from '../types/tour';
import { TourCard } from './TourCard';

const tour: TourSearchItemDto = {
  tourId: '42',
  title: 'Hội An 2 ngày',
  destinations: ['Hội An'],
  operatorName: 'Endpoint Travel',
  durationDays: 2,
  basePrice: 800000,
  currency: 'VND',
  representativeScheduleId: null,
  departureAtUtc: '2026-12-20T01:00:00Z',
  availabilityStatus: 'Available',
  remainingSlots: 11,
  thumbnailUrl: null,
};

const cheaperSummary: TourMarketPriceSummaryDto = {
  referenceCount: 2,
  lowestExternalPrice: 900000,
  highestExternalPrice: 1000000,
  averageExternalPrice: 950000,
  lowestExternalPricePerDay: 450000,
  averageExternalPricePerDay: 475000,
  savingsVsLowestVnd: 100000,
  savingsVsLowestPercent: 11.1,
  savingsVsAverageVnd: 150000,
  savingsVsAveragePercent: 15.8,
  position: 'Cheaper',
  lastObservedAtUtc: '2026-12-22T09:00:00Z',
};

describe('TourCard external market price comparison and match', () => {
  it('shows no market compare trigger or match badge unless asked to', () => {
    render(<TourCard tour={tour} />);

    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: /So sánh giá/ })).toBeNull();
    expect(screen.queryByText(/Phù hợp/)).toBeNull();
  });

  it('renders a market savings badge and triggers external price comparison modal', () => {
    const onCompare = vi.fn();
    render(<TourCard tour={tour} marketPrice={{ summary: cheaperSummary, onCompare }} />);

    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByText('Rẻ hơn nơi khác ~15.8%')).toBeTruthy();

    const button = screen.getByRole('button', { name: 'So sánh giá tour Hội An 2 ngày với nơi khác' });
    fireEvent.click(button);
    expect(onCompare).toHaveBeenCalledTimes(1);
  });

  it('still offers the quick compare button when a tour has no stored external references yet', () => {
    const onCompare = vi.fn();
    render(<TourCard tour={tour} marketPrice={{ summary: undefined, onCompare }} />);

    expect(screen.getByText('Đối chiếu giá nơi khác')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'So sánh giá tour Hội An 2 ngày với nơi khác' }));
    expect(onCompare).toHaveBeenCalledTimes(1);
  });

  it('shows how well the tour matches the Traveler', () => {
    render(<TourCard tour={tour} matchingScore={86} />);

    expect(screen.getByText('Phù hợp 86%')).toBeTruthy();
  });

  it('drops a trailing .00 from the matching score', () => {
    render(<TourCard tour={tour} matchingScore={86.5} />);

    expect(screen.getByText('Phù hợp 86.5%')).toBeTruthy();
  });
});
