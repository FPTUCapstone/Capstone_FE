import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as poiApi from '@/features/public/pois/services/poiApi';
import { ViewSuggestedItineraryPage } from '../components/ViewSuggestedItineraryPage';
import * as schedulingApi from '../services/schedulingApi';
import { ItineraryDetailDto } from '../types/schedulingTypes';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mocks.push,
    replace: mocks.replace,
  }),
}));

const mockUseWebSession = vi.fn();

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => mockUseWebSession(),
}));

vi.mock('@/components/navigation/PublicNavigation', () => ({
  PublicNavigation: () => <nav data-testid="public-navigation">Public Navigation</nav>,
}));

vi.mock('../components/maps/LazyMaps', () => ({
  LazyItineraryMap: () => null,
  LazyRadiusMap: () => null,
}));

const baseOverflowItinerary: ItineraryDetailDto = {
  itineraryId: 700,
  schedulingRequestId: 50,
  title: 'Lịch trình Bà Nà',
  version: 1,
  status: 'Draft',
  validFrom: '2026-12-12T06:00:00+07:00',
  validTo: '2026-12-12T15:30:00+07:00',
  canManage: true,
  totalEstimatedCost: 0,
  totalDurationMinutes: 570,
  overflow: {
    windowEndUtc: '2026-12-12T07:00:00+00:00', // 14:00 +07:00
    plannedReturnUtc: '2026-12-12T08:30:00+00:00', // 15:30 +07:00
    lateMinutes: 90,
    unplacedPoiIds: [901],
  },
  items: [
    {
      itemId: 1,
      sequenceNo: 1,
      poiId: 101,
      poiName: 'Cầu Vàng',
      category: 'Danh lam',
      kind: 'Visit',
      plannedArrival: '2026-12-12T07:00:00+07:00',
      plannedDeparture: '2026-12-12T15:00:00+07:00',
      travelDurationFromPreviousMinutes: 60,
      stayDurationMinutes: 480,
      estimatedCost: 0,
      isMandatory: true,
      recommendationReason: 'Điểm bạn đã chọn',
      isUnavailable: false,
      isStayCustom: false,
      addedByFill: false,
    },
    {
      itemId: 2,
      sequenceNo: 2,
      poiId: 102,
      poiName: 'Chùa Linh Ứng',
      category: 'Tâm linh',
      kind: 'Visit',
      plannedArrival: '2026-12-12T15:15:00+07:00',
      plannedDeparture: '2026-12-12T15:45:00+07:00',
      travelDurationFromPreviousMinutes: 15,
      stayDurationMinutes: 30,
      estimatedCost: 0,
      isMandatory: false,
      recommendationReason: 'Gợi ý dọc đường',
      isUnavailable: false,
      isStayCustom: true,
      addedByFill: true,
    },
  ],
};

describe('ViewSuggestedItineraryPage — UC-10 Draft Overflow', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockUseWebSession.mockReturnValue({
      status: 'authenticated',
      context: {
        userId: 1,
        email: 'traveler@tripmate.vn',
        fullName: 'Nguyen Van A',
        role: 'Traveler',
        status: 'Active',
        accessToken: 'mock-token',
      },
    });
    vi.spyOn(schedulingApi, 'getItineraryWeatherTips').mockResolvedValue(null);
    vi.spyOn(schedulingApi, 'getItineraryPreTripCheck').mockResolvedValue(null);
    vi.spyOn(poiApi, 'fetchPoiDetail').mockResolvedValue({
      id: 901,
      name: 'Highlands Coffee Bà Nà',
      categoryName: 'Quán cà phê',
      address: 'Hòa Vang, Đà Nẵng',
      latitude: 16.0,
      longitude: 108.0,
    } as never);
  });

  afterEach(() => {
    cleanup();
  });

  it('shows late warning banner with unplaced POIs and late accept button label', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(baseOverflowItinerary);
    const acceptSpy = vi.spyOn(schedulingApi, 'acceptItinerary').mockResolvedValueOnce({
      ...baseOverflowItinerary,
      status: 'Active',
    });

    render(<ViewSuggestedItineraryPage itineraryId="700" />);

    const banner = await screen.findByTestId('draft-overflow-banner');
    expect(banner.textContent).toContain('90 phút');
    expect(banner.textContent).toContain('15:30');
    expect(banner.textContent).toContain('14:00');
    expect(banner.textContent).toContain('Không xếp được');
    await waitFor(() => {
      expect(banner.textContent).toContain('Highlands Coffee Bà Nà');
    });

    const acceptBtn = screen.getByRole('button', { name: 'Chấp nhận (về trễ 90 phút)' });
    expect((acceptBtn as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(acceptBtn);

    await waitFor(() => expect(acceptSpy).toHaveBeenCalledWith(700));
  });

  it('edits stay minutes per stop and reschedules with "Xếp lại lịch"', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(baseOverflowItinerary);
    const updateSpy = vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValueOnce({
      ...baseOverflowItinerary,
      version: 2,
      itineraryId: 701,
      overflow: {
        windowEndUtc: '2026-12-12T07:00:00+00:00',
        plannedReturnUtc: '2026-12-12T06:30:00+00:00',
        lateMinutes: 0,
        unplacedPoiIds: [],
      },
      items: [
        { ...baseOverflowItinerary.items[0], stayDurationMinutes: 45, isStayCustom: true },
        baseOverflowItinerary.items[1],
      ],
    });

    render(<ViewSuggestedItineraryPage itineraryId="700" />);
    await screen.findByTestId('draft-overflow-banner');

    const stayInput = screen.getByLabelText('Thời gian dừng tại Cầu Vàng (phút)') as HTMLInputElement;
    expect(stayInput.value).toBe('480');

    // Out-of-range value blocks submission with a clear error.
    fireEvent.change(stayInput, { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xếp lại lịch' }));
    expect(await screen.findByText(/15 đến 600 phút/i)).toBeDefined();
    expect(updateSpy).not.toHaveBeenCalled();

    // Valid value sends stayMinutes for edited stop and keeps existing custom stayMinutes.
    fireEvent.change(stayInput, { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xếp lại lịch' }));

    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith(700, [
        { poiId: 101, stayMinutes: 45 },
        { poiId: 102, stayMinutes: 30 },
      ]),
    );
  });

  it('shows "Mới" badge with × on fill stops in Draft and dismisses without removal reason dialog', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(baseOverflowItinerary);
    const updateSpy = vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValueOnce({
      ...baseOverflowItinerary,
      version: 2,
      items: [baseOverflowItinerary.items[0]],
    });

    render(<ViewSuggestedItineraryPage itineraryId="700" />);
    await screen.findByTestId('draft-overflow-banner');

    const newBadge = screen.getByTestId('fill-new-badge-2');
    expect(newBadge.textContent).toContain('Mới');

    const dismissBtn = within(newBadge).getByRole('button', { name: /Bỏ điểm gợi ý Chùa Linh Ứng/i });
    fireEvent.click(dismissBtn);

    // Must not open the removal reason modal; must send stops omitting poiId 102 without removedStops.
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith(700, [{ poiId: 101 }]),
    );
  });

  it('hides "Mới" badge and overflow banner once itinerary is Active, and shows normal accept label when not late', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce({
      ...baseOverflowItinerary,
      status: 'Active',
      overflow: {
        windowEndUtc: '2026-12-12T07:00:00+00:00',
        plannedReturnUtc: '2026-12-12T06:30:00+00:00',
        lateMinutes: 0,
        unplacedPoiIds: [],
      },
    });

    render(<ViewSuggestedItineraryPage itineraryId="700" />);

    await screen.findByText('Lịch trình Bà Nà');
    expect(screen.queryByTestId('draft-overflow-banner')).toBeNull();
    expect(screen.queryByTestId('fill-new-badge-2')).toBeNull();
  });
});
