import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ViewSuggestedItineraryPage } from '../components/ViewSuggestedItineraryPage';
import * as schedulingApi from '../services/schedulingApi';
import type { ItineraryDetailDto, PreTripCheckDto } from '../types/schedulingTypes';

const mocks = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
}));

const mockUseWebSession = vi.fn();

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => mockUseWebSession(),
}));

vi.mock('@/components/navigation/PublicNavigation', () => ({
  PublicNavigation: () => <nav data-testid="public-navigation">Public Navigation</nav>,
}));

const DAY_MS = 24 * 60 * 60 * 1000;

function detail(
  itineraryId: number,
  overrides: Partial<ItineraryDetailDto> = {},
  arrivalOffsetMs = DAY_MS,
): ItineraryDetailDto {
  const arrival = new Date(Date.now() + arrivalOffsetMs);
  const departure = new Date(arrival.getTime() + 60 * 60 * 1000);
  return {
    schedulingRequestId: 55,
    itineraryId,
    title: 'Đà Nẵng ngày mai',
    version: 1,
    status: 'Active',
    validFrom: arrival.toISOString(),
    validTo: departure.toISOString(),
    canManage: true,
    totalEstimatedCost: 0,
    totalDurationMinutes: 60,
    items: [
      {
        itemId: 9,
        sequenceNo: 1,
        poiId: 41,
        poiName: 'Bãi biển Mỹ Khê',
        category: 'Thiên nhiên',
        kind: 'Visit',
        plannedArrival: arrival.toISOString(),
        plannedDeparture: departure.toISOString(),
        stayDurationMinutes: 60,
        travelDurationFromPreviousMinutes: null,
        estimatedCost: 0,
        isMandatory: false,
        recommendationReason: null,
        isUnavailable: false,
      },
    ],
    ...overrides,
  };
}

function check(itineraryId: number): PreTripCheckDto {
  return {
    itineraryId,
    date: '2026-12-10',
    timeZoneId: 'Asia/Ho_Chi_Minh',
    checkedAtUtc: new Date().toISOString(),
    weatherAvailable: true,
    stops: [
      {
        itineraryItemId: 9,
        poiId: 41,
        name: 'Bãi biển Mỹ Khê',
        risks: [{ code: 'pre_trip.storm', severity: 'Warning', text: 'Dự báo có dông hoặc mưa to' }],
      },
    ],
    tips: [],
  };
}

describe('ViewSuggestedItineraryPage pre-trip check (TM-234)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseWebSession.mockReturnValue({
      status: 'authenticated',
      context: { userId: 1, role: 'Traveler', accessToken: 'mock-token' },
    });
    vi.spyOn(schedulingApi, 'getItineraryWeatherTips').mockResolvedValue(null);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows the banner and a badge for tomorrow, and opens indoor suggestions for a storm stop', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValue(detail(901));
    const preTrip = vi.spyOn(schedulingApi, 'getItineraryPreTripCheck').mockResolvedValue(check(901));
    const suggestions = vi
      .spyOn(schedulingApi, 'getItinerarySuggestions')
      .mockResolvedValue({ itineraryId: 901, kind: 'Replace', searchRadiusKm: 10, items: [] });

    render(<ViewSuggestedItineraryPage itineraryId="901" />);

    const banner = await screen.findByRole('region', { name: 'Kiểm tra trước chuyến đi' });
    expect(preTrip).toHaveBeenCalledWith(901, expect.anything());
    expect(screen.getAllByText('Cần xem lại').length).toBeGreaterThan(0);

    fireEvent.click(within(banner).getByRole('button', { name: 'Tìm điểm trong nhà thay Bãi biển Mỹ Khê' }));

    await waitFor(() =>
      expect(suggestions).toHaveBeenCalledWith(
        901,
        { kind: 'Replace', replaceItemId: 9, indoorOnly: true },
        expect.anything(),
      ),
    );
  });

  it('does not ask for the check of a draft itinerary', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValue(detail(902, { status: 'Draft' }));
    const preTrip = vi.spyOn(schedulingApi, 'getItineraryPreTripCheck').mockResolvedValue(check(902));

    render(<ViewSuggestedItineraryPage itineraryId="902" />);

    await screen.findByText('Bãi biển Mỹ Khê');
    expect(preTrip).not.toHaveBeenCalled();
  });

  it('does not ask for the check of an itinerary more than a day ahead', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValue(detail(903, {}, 3 * DAY_MS));
    const preTrip = vi.spyOn(schedulingApi, 'getItineraryPreTripCheck').mockResolvedValue(check(903));

    render(<ViewSuggestedItineraryPage itineraryId="903" />);

    await screen.findByText('Bãi biển Mỹ Khê');
    expect(preTrip).not.toHaveBeenCalled();
  });

  it('shows the risks of a manual itinerary without replace actions', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValue(detail(904, { schedulingRequestId: 0 }));
    vi.spyOn(schedulingApi, 'getItineraryPreTripCheck').mockResolvedValue(check(904));

    render(<ViewSuggestedItineraryPage itineraryId="904" />);

    const banner = await screen.findByRole('region', { name: 'Kiểm tra trước chuyến đi' });
    expect(within(banner).getByText('Dự báo có dông hoặc mưa to')).toBeTruthy();
    expect(within(banner).queryAllByRole('button')).toHaveLength(0);
  });
});
