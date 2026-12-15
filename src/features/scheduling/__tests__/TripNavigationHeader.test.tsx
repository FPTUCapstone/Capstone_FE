import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { TripNavigationHeader } from '../components/TripNavigationHeader';
import type { TripResponseDto } from '../types/schedulingTypes';

const tripFixture: TripResponseDto = {
  tripId: 7,
  title: 'Đà Nẵng 3 ngày',
  startDate: '2026-12-21',
  dayCount: 3,
  timeZoneId: 'Asia/Ho_Chi_Minh',
  budgetVnd: 2_000_000,
  lodging: { poiId: 3801, name: 'Khách sạn Biển Xanh' },
  days: [
    {
      dayNo: 1,
      date: '2026-12-21',
      itineraryId: 101,
      schedulingRequestId: 201,
      status: 'Active',
      validFrom: '2026-12-21T01:00:00+00:00',
      validTo: '2026-12-21T12:00:00+00:00',
      lateMinutes: 0,
      totalEstimatedCost: 400_000,
      stopCount: 5,
    },
    {
      dayNo: 2,
      date: '2026-12-22',
      itineraryId: 102,
      schedulingRequestId: 202,
      status: 'Draft',
      validFrom: '2026-12-22T01:00:00+00:00',
      validTo: '2026-12-22T12:40:00+00:00',
      lateMinutes: 40,
      totalEstimatedCost: 500_000,
      stopCount: 6,
    },
    {
      dayNo: 3,
      date: '2026-12-23',
      itineraryId: 103,
      schedulingRequestId: 203,
      status: 'Completed',
      validFrom: '2026-12-23T01:00:00+00:00',
      validTo: '2026-12-23T10:00:00+00:00',
      lateMinutes: 0,
      totalEstimatedCost: 300_000,
      stopCount: 4,
    },
  ],
  unplacedPlaces: [{ poiId: 40, name: 'Bà Nà Hills' }],
};

describe('TripNavigationHeader', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders trip summary, Day 1..N links with aria-current, overtime badge, and unplacedPlaces banner', () => {
    render(
      <TripNavigationHeader
        trip={tripFixture}
        currentItineraryId={101}
        currentDayNo={1}
      />,
    );

    expect(screen.getByText('Đà Nẵng 3 ngày')).toBeDefined();
    expect(screen.getByText(/21\/12 – 23\/12/)).toBeDefined();
    expect(screen.getByText(/Khách sạn Biển Xanh/)).toBeDefined();
    expect(screen.getByText(/2\.000\.000/)).toBeDefined();

    const nav = screen.getByRole('navigation', { name: 'Các ngày trong chuyến đi' });
    expect(nav).toBeDefined();

    const day1Link = screen.getByRole('link', { name: /Ngày 1/ });
    const day2Link = screen.getByRole('link', { name: /Ngày 2/ });
    const day3Link = screen.getByRole('link', { name: /Ngày 3/ });

    expect(day1Link.getAttribute('href')).toBe('/itinerary/101');
    expect(day1Link.getAttribute('aria-current')).toBe('page');
    expect(day2Link.getAttribute('href')).toBe('/itinerary/102');
    expect(day2Link.getAttribute('aria-current')).toBeNull();
    expect(day3Link.getAttribute('href')).toBe('/itinerary/103');

    // Overtime badge appears only on Day 2 (40 minutes late)
    expect(day2Link.textContent).toContain('Trễ 40p');
    expect(day1Link.textContent).not.toContain('Trễ');

    // Unplaced places banner lists Bà Nà Hills
    const banner = screen.getByTestId('trip-unplaced-places-banner');
    expect(banner.textContent).toContain('Bà Nà Hills');
  });

  it('omits unplacedPlaces banner when all chosen places were placed', () => {
    render(
      <TripNavigationHeader
        trip={{ ...tripFixture, title: null, lodging: null, budgetVnd: null, unplacedPlaces: [] }}
        currentItineraryId={102}
        currentDayNo={2}
      />,
    );

    expect(screen.getByText('Chuyến đi 3 ngày')).toBeDefined();
    expect(screen.queryByTestId('trip-unplaced-places-banner')).toBeNull();
  });
});
