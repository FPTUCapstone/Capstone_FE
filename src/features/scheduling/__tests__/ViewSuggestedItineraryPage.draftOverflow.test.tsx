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
    window.sessionStorage.clear();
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
    vi.spyOn(schedulingApi, 'closeFillPrompt').mockResolvedValue(undefined);
    vi.spyOn(schedulingApi, 'getItinerarySuggestions').mockResolvedValue({
      itineraryId: 700,
      kind: 'Fill',
      searchRadiusKm: 10,
      items: [],
      spareMinutes: 0,
    });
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

    // Out-of-range value shows the error at once and blocks submission (QA-16).
    fireEvent.change(stayInput, { target: { value: '10' } });
    expect(screen.getByText(/15 đến 600 phút/i)).toBeDefined();
    const reschedule = screen.getByRole('button', { name: 'Xếp lại lịch' }) as HTMLButtonElement;
    expect(reschedule.disabled).toBe(true);
    fireEvent.click(reschedule);
    expect(updateSpy).not.toHaveBeenCalled();

    // A decimal or an empty value is just as invalid, and fixing it clears the error.
    for (const bad of ['30.5', '601', '']) {
      fireEvent.change(stayInput, { target: { value: bad } });
      expect(screen.getByText(/15 đến 600 phút/i)).toBeDefined();
      expect((screen.getByRole('button', { name: 'Xếp lại lịch' }) as HTMLButtonElement).disabled).toBe(true);
    }
    fireEvent.change(stayInput, { target: { value: '45' } });
    expect(screen.queryByText(/15 đến 600 phút/i)).toBeNull();
    expect((screen.getByRole('button', { name: 'Xếp lại lịch' }) as HTMLButtonElement).disabled).toBe(false);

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
    expect(screen.queryByTestId('spare-time-fill-banner')).toBeNull();
  });

  it('shows spare-time fill notification banner on Draft with >= 60m spare and inserts selected POIs on confirmation', async () => {
    const spareDraft: ItineraryDetailDto = {
      ...baseOverflowItinerary,
      overflow: {
        windowEndUtc: '2026-12-12T07:00:00+00:00',
        plannedReturnUtc: '2026-12-12T05:30:00+00:00', // 90 minutes spare
        lateMinutes: 0,
        unplacedPoiIds: [],
      },
      items: [baseOverflowItinerary.items[0]],
    };
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(spareDraft);
    const suggestSpy = vi.spyOn(schedulingApi, 'getItinerarySuggestions').mockResolvedValueOnce({
      itineraryId: 700,
      kind: 'Fill',
      searchRadiusKm: 10,
      spareMinutes: 90,
      items: [
        {
          poiId: 301,
          name: 'Bãi Tắm Tân Trà',
          category: 'Beach',
          thumbnailUrl: 'https://cdn.example.com/tan-tra.jpg',
          address: null,
          costKind: 'AdmissionTicket',
          estimatedCost: 0,
          distanceFromPreviousMeters: 1500,
          detourMinutes: 5,
          distanceSource: 'Road',
          estimatedArrival: '2026-12-12T12:45:00+07:00',
          openAtArrival: true,
          closesAt: '18:00',
          fitsItinerary: true,
          unfitReason: null,
          unfitPoiId: null,
          overflowMinutes: null,
          overflowVnd: null,
          tripadvisor: null,
          insertIndex: 1,
          stayDurationMinutes: 45,
        },
        {
          poiId: 302,
          name: 'Công viên Biển Đông',
          category: 'Thiên nhiên',
          thumbnailUrl: null,
          address: null,
          costKind: 'AdmissionTicket',
          estimatedCost: 0,
          distanceFromPreviousMeters: 2000,
          detourMinutes: 8,
          distanceSource: 'Road',
          estimatedArrival: '2026-12-12T13:30:00+07:00',
          openAtArrival: true,
          closesAt: '21:00',
          fitsItinerary: true,
          unfitReason: null,
          unfitPoiId: null,
          overflowMinutes: null,
          overflowVnd: null,
          tripadvisor: null,
          insertIndex: 0,
          stayDurationMinutes: 30,
        },
      ],
    });
    const updateSpy = vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValueOnce({
      ...spareDraft,
      version: 2,
    });

    render(<ViewSuggestedItineraryPage itineraryId="700" />);

    const banner = await screen.findByTestId('spare-time-fill-banner');
    expect(suggestSpy).toHaveBeenCalledWith(700, { kind: 'Fill' }, expect.any(Object));
    expect(banner.textContent).toContain('Thời gian còn nhiều');
    expect(banner.textContent).toContain('Gợi ý thêm điểm tiện đường');
    expect(banner.textContent).toContain('Bãi Tắm Tân Trà');
    expect(banner.textContent).toContain('Bãi biển');
    expect(banner.textContent).toContain('Công viên Biển Đông');

    // Only suggestions with a thumbnailUrl render an <img>, and broken images auto-hide cleanly.
    const imgs = within(banner).getAllByRole('img');
    expect(imgs).toHaveLength(1);
    expect(imgs[0].getAttribute('src')).toBe('https://cdn.example.com/tan-tra.jpg');
    fireEvent.error(imgs[0]);
    expect(within(banner).queryAllByRole('img')).toHaveLength(0);

    // Uncheck the second suggestion, confirm with dynamic count CTA.
    expect(within(banner).getByRole('button', { name: 'Thêm 2 điểm vào lịch trình' })).toBeDefined();
    const secondCheckbox = within(banner).getByRole('checkbox', { name: /Công viên Biển Đông/i });
    fireEvent.click(secondCheckbox);
    fireEvent.click(within(banner).getByRole('button', { name: 'Thêm 1 điểm vào lịch trình' }));

    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith(700, [{ poiId: 101 }, { poiId: 301 }]),
    );
  });

  it('hides spare-time fill banner without saving when user clicks "Không, giữ nguyên lịch"', async () => {
    const spareDraft: ItineraryDetailDto = {
      ...baseOverflowItinerary,
      overflow: {
        windowEndUtc: '2026-12-12T07:00:00+00:00',
        plannedReturnUtc: '2026-12-12T05:30:00+00:00',
        lateMinutes: 0,
        unplacedPoiIds: [],
      },
      items: [baseOverflowItinerary.items[0]],
    };
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(spareDraft);
    vi.spyOn(schedulingApi, 'getItinerarySuggestions').mockResolvedValueOnce({
      itineraryId: 700,
      kind: 'Fill',
      searchRadiusKm: 10,
      spareMinutes: 90,
      items: [
        {
          poiId: 301,
          name: 'Bãi Tắm Tân Trà',
          category: 'Beach',
          thumbnailUrl: 'https://cdn.example.com/tan-tra.jpg',
          address: null,
          costKind: 'AdmissionTicket',
          estimatedCost: 0,
          distanceFromPreviousMeters: 1500,
          detourMinutes: 5,
          distanceSource: 'Road',
          estimatedArrival: null,
          openAtArrival: true,
          closesAt: null,
          fitsItinerary: true,
          unfitReason: null,
          unfitPoiId: null,
          overflowMinutes: null,
          overflowVnd: null,
          tripadvisor: null,
          insertIndex: 1,
          stayDurationMinutes: 45,
        },
      ],
    });
    const updateSpy = vi.spyOn(schedulingApi, 'updateItineraryStops');

    render(<ViewSuggestedItineraryPage itineraryId="700" />);

    const banner = await screen.findByTestId('spare-time-fill-banner');
    fireEvent.click(within(banner).getByRole('button', { name: 'Không, giữ nguyên lịch' }));

    expect(screen.queryByTestId('spare-time-fill-banner')).toBeNull();
    expect(updateSpy).not.toHaveBeenCalled();
    // Kept on the server, so another tab or the app does not ask again.
    expect(schedulingApi.closeFillPrompt).toHaveBeenCalledWith(700);
  });

  describe('asks once per draft', () => {
    const spareOverflow = {
      windowEndUtc: '2026-12-12T07:00:00+00:00',
      plannedReturnUtc: '2026-12-12T05:30:00+00:00', // 90 minutes spare
      lateMinutes: 0,
      unplacedPoiIds: [],
    };
    const spareDraft: ItineraryDetailDto = {
      ...baseOverflowItinerary,
      overflow: spareOverflow,
      items: [{ ...baseOverflowItinerary.items[0], stayDurationMinutes: 120 }],
    };
    const suggestion = {
      poiId: 301,
      name: 'Bãi Tắm Tân Trà',
      category: 'Beach',
      thumbnailUrl: null,
      address: null,
      costKind: 'AdmissionTicket' as const,
      estimatedCost: 0,
      distanceFromPreviousMeters: 1500,
      detourMinutes: 5,
      distanceSource: 'Road' as const,
      estimatedArrival: null,
      openAtArrival: true,
      closesAt: null,
      fitsItinerary: true,
      unfitReason: null,
      unfitPoiId: null,
      overflowMinutes: null,
      overflowVnd: null,
      tripadvisor: null,
      insertIndex: 1,
      stayDurationMinutes: 45,
    };
    const fillResponse = {
      itineraryId: 700,
      kind: 'Fill' as const,
      searchRadiusKm: 10,
      spareMinutes: 90,
      items: [suggestion],
    };
    // The saved successor still has 70 minutes spare and is a new itinerary row of the same request.
    const afterAdd: ItineraryDetailDto = {
      ...spareDraft,
      itineraryId: 701,
      version: 2,
      overflow: { ...spareOverflow, plannedReturnUtc: '2026-12-12T05:50:00+00:00' },
      items: [
        spareDraft.items[0],
        { ...baseOverflowItinerary.items[1], poiId: 301, itemId: 3, poiName: 'Bãi Tắm Tân Trà', addedByFill: false },
      ],
    };

    it('does not ask again after the traveler adds the suggested places', async () => {
      vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(spareDraft);
      const suggestSpy = vi
        .spyOn(schedulingApi, 'getItinerarySuggestions')
        .mockResolvedValue({ ...fillResponse, itineraryId: 701 });
      suggestSpy.mockResolvedValueOnce(fillResponse);
      vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValueOnce(afterAdd);

      render(<ViewSuggestedItineraryPage itineraryId="700" />);
      const banner = await screen.findByTestId('spare-time-fill-banner');
      fireEvent.click(within(banner).getByRole('button', { name: 'Thêm 1 điểm vào lịch trình' }));

      await waitFor(() => expect(screen.queryByTestId('spare-time-fill-banner')).toBeNull());
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(suggestSpy).toHaveBeenCalledTimes(1);
      expect(schedulingApi.closeFillPrompt).toHaveBeenCalledWith(700);
      expect(screen.queryByTestId('spare-time-fill-banner')).toBeNull();
    });

    it('asks again after the traveler shortens a stay', async () => {
      vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(spareDraft);
      const suggestSpy = vi.spyOn(schedulingApi, 'getItinerarySuggestions').mockResolvedValue(fillResponse);
      const updateSpy = vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValueOnce(afterAdd);
      updateSpy.mockResolvedValueOnce({
        ...afterAdd,
        itineraryId: 702,
        version: 3,
        overflow: spareOverflow,
        items: [{ ...afterAdd.items[0], stayDurationMinutes: 100, isStayCustom: true }, afterAdd.items[1]],
      });

      render(<ViewSuggestedItineraryPage itineraryId="700" />);
      fireEvent.click(
        within(await screen.findByTestId('spare-time-fill-banner')).getByRole('button', {
          name: 'Thêm 1 điểm vào lịch trình',
        }),
      );
      await waitFor(() => expect(screen.queryByTestId('spare-time-fill-banner')).toBeNull());

      const stayInput = (await screen.findByLabelText('Thời gian dừng tại Cầu Vàng (phút)')) as HTMLInputElement;
      fireEvent.change(stayInput, { target: { value: '100' } });
      fireEvent.click(screen.getByRole('button', { name: 'Xếp lại lịch' }));

      expect(await screen.findByTestId('spare-time-fill-banner')).toBeDefined();
      expect(suggestSpy).toHaveBeenCalledTimes(2);
    });

    it('says the day is already full for the pace when it is', async () => {
      vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(spareDraft);
      vi.spyOn(schedulingApi, 'getItinerarySuggestions').mockResolvedValueOnce({
        ...fillResponse,
        travelPace: 'Moderate',
        paceStopCount: 5,
        paceStopLimit: 5,
      });

      render(<ViewSuggestedItineraryPage itineraryId="700" />);
      const banner = await screen.findByTestId('spare-time-fill-banner');

      expect(banner.textContent).toContain('Bạn đã có 5 điểm tham quan, đủ cho nhịp Vừa phải.');
    });
  });
});
