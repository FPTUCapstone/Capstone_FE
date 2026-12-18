import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as poiApi from '@/features/public/pois/services/poiApi';
import { ViewSuggestedItineraryPage } from '../components/ViewSuggestedItineraryPage';
import * as schedulingApi from '../services/schedulingApi';
import type { ItineraryDetailDto, TripResponseDto } from '../types/schedulingTypes';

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
  PublicNavigation: () => <nav data-testid="public-navigation" />,
}));

vi.mock('../components/maps/LazyMaps', () => ({
  LazyItineraryMap: () => null,
  LazyRadiusMap: () => null,
}));

const WAIT = { timeout: 5000 };

function dayDetail(overrides: Partial<ItineraryDetailDto> = {}): ItineraryDetailDto {
  return {
    itineraryId: 101,
    schedulingRequestId: 201,
    title: 'Đà Nẵng 3 ngày - Ngày 1',
    version: 1,
    status: 'Draft',
    validFrom: '2026-12-21T01:00:00+00:00',
    validTo: '2026-12-21T12:00:00+00:00',
    canManage: true,
    totalEstimatedCost: 200_000,
    totalDurationMinutes: 480,
    tripId: 7,
    dayNo: 1,
    dayCount: 3,
    items: [
      {
        itemId: 1,
        sequenceNo: 1,
        poiId: 11,
        poiName: 'Bảo tàng Chăm',
        category: 'Bảo tàng',
        kind: 'Visit',
        plannedArrival: '2026-12-21T01:30:00+00:00',
        plannedDeparture: '2026-12-21T02:30:00+00:00',
        travelDurationFromPreviousMinutes: 15,
        stayDurationMinutes: 60,
        estimatedCost: 60_000,
        isMandatory: false,
        recommendationReason: 'Gợi ý phù hợp',
        isUnavailable: false,
      },
      {
        itemId: 2,
        sequenceNo: 2,
        poiId: 12,
        poiName: 'Cầu Rồng',
        category: 'Danh thắng',
        kind: 'Visit',
        plannedArrival: '2026-12-21T03:00:00+00:00',
        plannedDeparture: '2026-12-21T04:00:00+00:00',
        travelDurationFromPreviousMinutes: 15,
        stayDurationMinutes: 60,
        estimatedCost: 0,
        isMandatory: false,
        recommendationReason: 'Biểu tượng Đà Nẵng',
        isUnavailable: false,
      },
    ],
    ...overrides,
  };
}

function tripData(overrides: Partial<TripResponseDto> = {}): TripResponseDto {
  return {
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
        status: 'Draft',
        validFrom: '2026-12-21T01:00:00+00:00',
        validTo: '2026-12-21T12:00:00+00:00',
        lateMinutes: 0,
        totalEstimatedCost: 200_000,
        stopCount: 2,
      },
      {
        dayNo: 2,
        date: '2026-12-22',
        itineraryId: 102,
        schedulingRequestId: 202,
        status: 'Draft',
        validFrom: '2026-12-22T01:00:00+00:00',
        validTo: '2026-12-22T12:00:00+00:00',
        lateMinutes: 0,
        totalEstimatedCost: 200_000,
        stopCount: 3,
      },
      {
        dayNo: 3,
        date: '2026-12-23',
        itineraryId: 103,
        schedulingRequestId: 203,
        status: 'Draft',
        validFrom: '2026-12-23T01:00:00+00:00',
        validTo: '2026-12-23T12:00:00+00:00',
        lateMinutes: 0,
        totalEstimatedCost: 150_000,
        stopCount: 2,
      },
    ],
    unplacedPlaces: [{ poiId: 40, name: 'Bà Nà Hills' }],
    ...overrides,
  };
}

describe('ViewSuggestedItineraryPage — UC-10 Multi-Day Trip Integration', { timeout: 20_000 }, () => {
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
    vi.spyOn(schedulingApi, 'getItinerarySuggestions').mockResolvedValue({
      itineraryId: 101,
      kind: 'Fill',
      searchRadiusKm: 10,
      items: [],
      spareMinutes: 0,
    });
    vi.spyOn(poiApi, 'fetchPoiDetail').mockRejectedValue(new Error('not mocked'));
  });

  afterEach(() => {
    cleanup();
  });

  it('loads trip overview for multi-day itineraries, shows tabs & unplaced places, and reloads trip on accept', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(dayDetail());
    const getTripSpy = vi
      .spyOn(schedulingApi, 'getTripById')
      .mockResolvedValueOnce(tripData())
      .mockResolvedValueOnce(
        tripData({
          days: tripData().days.map((d) => ({ ...d, status: 'Active' })),
        }),
      );
    const acceptSpy = vi
      .spyOn(schedulingApi, 'acceptItinerary')
      .mockResolvedValueOnce(dayDetail({ status: 'Active' }));

    render(<ViewSuggestedItineraryPage itineraryId="101" />);

    await screen.findByText('Chuyến 3 ngày', undefined, WAIT);
    expect(screen.getByRole('navigation', { name: 'Các ngày trong chuyến đi' })).toBeDefined();
    expect(screen.getByTestId('trip-unplaced-places-banner').textContent).toContain('Bà Nà Hills');

    const acceptBtn = screen.getByText('Chấp nhận cả chuyến');
    fireEvent.click(acceptBtn);

    await waitFor(() => expect(acceptSpy).toHaveBeenCalledWith(101), WAIT);
    await waitFor(() => expect(getTripSpy).toHaveBeenCalledTimes(2), WAIT);
  });

  it('hides trip section silently with no error banner when group member gets 403 from getTripById', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(
      dayDetail({ canManage: false, status: 'Active' }),
    );
    const getTripSpy = vi.spyOn(schedulingApi, 'getTripById').mockRejectedValueOnce(
      new schedulingApi.ItineraryHttpError(403, 'Bạn không có quyền xem chuyến đi này.', 'trip.access_denied'),
    );

    render(<ViewSuggestedItineraryPage itineraryId="101" />);

    await screen.findByText('Đà Nẵng 3 ngày - Ngày 1', undefined, WAIT);
    await waitFor(() => expect(getTripSpy).toHaveBeenCalledTimes(1), WAIT);
    await waitFor(() => {
      expect(screen.queryByText('Chuyến 3 ngày')).toBeNull();
    }, WAIT);
    expect(screen.queryByText(/Thử tải lại thông tin chuyến/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('locks the accept button while trip overview is loading or failed with 500, and shows retry on 500', async () => {
    let rejectTrip!: (err: unknown) => void;
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(dayDetail());
    const getTripSpy = vi
      .spyOn(schedulingApi, 'getTripById')
      .mockImplementationOnce(
        () =>
          new Promise<TripResponseDto>((_resolve, reject) => {
            rejectTrip = reject;
          }),
      )
      .mockResolvedValueOnce(tripData());

    render(<ViewSuggestedItineraryPage itineraryId="101" />);

    const loadingAccept = (await screen.findByText(
      'Đang tải thông tin chuyến…',
      undefined,
      WAIT,
    )) as HTMLButtonElement;
    expect(loadingAccept.disabled).toBe(true);
    await waitFor(() => expect(getTripSpy).toHaveBeenCalledTimes(1), WAIT);

    await act(async () => {
      rejectTrip(new schedulingApi.ItineraryHttpError(500, 'Lỗi máy chủ', 'server.error'));
    });

    const waitingAccept = (await screen.findByText(
      'Chờ tải thông tin chuyến',
      undefined,
      WAIT,
    )) as HTMLButtonElement;
    expect(waitingAccept.disabled).toBe(true);

    const retryBtn = screen.getByText('Thử tải lại thông tin chuyến');
    fireEvent.click(retryBtn);

    await waitFor(() => expect(getTripSpy).toHaveBeenCalledTimes(2), WAIT);
    const readyAccept = (await screen.findByText(
      'Chấp nhận cả chuyến',
      undefined,
      WAIT,
    )) as HTMLButtonElement;
    expect(readyAccept.disabled).toBe(false);
  });

  it('keeps tabs visible and locks accept button when reload() after a mutation fails, then unlocks after retry', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(dayDetail());
    const getTripSpy = vi
      .spyOn(schedulingApi, 'getTripById')
      .mockResolvedValueOnce(tripData())
      .mockRejectedValueOnce(new schedulingApi.ItineraryHttpError(500, 'Lỗi', 'server.error'))
      .mockResolvedValueOnce(tripData());
    vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValueOnce(
      dayDetail({ version: 2 }),
    );

    render(<ViewSuggestedItineraryPage itineraryId="101" />);

    await screen.findByText('Chuyến 3 ngày', undefined, WAIT);
    fireEvent.click(screen.getByText('Chỉnh sửa thứ tự'));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByLabelText('Di chuyển Bảo tàng Chăm xuống'));
    fireEvent.click(within(dialog).getByText(/Lưu thứ tự mới/i));

    await waitFor(() => expect(getTripSpy).toHaveBeenCalledTimes(2), WAIT);
    expect(screen.getByText('Chuyến 3 ngày')).toBeDefined();
    const lockedAccept = (await screen.findByText(
      'Chờ tải thông tin chuyến',
      undefined,
      WAIT,
    )) as HTMLButtonElement;
    expect(lockedAccept.disabled).toBe(true);

    fireEvent.click(screen.getByText('Thử tải lại thông tin chuyến'));
    await waitFor(() => expect(getTripSpy).toHaveBeenCalledTimes(3), WAIT);
    const unlockedAccept = (await screen.findByText(
      'Chấp nhận cả chuyến',
      undefined,
      WAIT,
    )) as HTMLButtonElement;
    expect(unlockedAccept.disabled).toBe(false);
  });

  it('asks for confirmation listing overtime draft days (e.g. Day 3 late 40m) before accepting the whole trip', async () => {
    const tripWithLateDay3 = tripData({
      days: tripData().days.map((d) => (d.dayNo === 3 ? { ...d, lateMinutes: 40 } : d)),
    });
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(dayDetail());
    vi.spyOn(schedulingApi, 'getTripById')
      .mockResolvedValueOnce(tripWithLateDay3)
      .mockResolvedValueOnce(tripWithLateDay3);
    const acceptSpy = vi
      .spyOn(schedulingApi, 'acceptItinerary')
      .mockResolvedValueOnce(dayDetail({ status: 'Active' }));

    render(<ViewSuggestedItineraryPage itineraryId="101" />);
    await screen.findByText('Chấp nhận cả chuyến', undefined, WAIT);

    fireEvent.click(screen.getByText('Chấp nhận cả chuyến'));

    const confirmDialog = await screen.findByRole('dialog', undefined, WAIT);
    expect(confirmDialog.textContent).toContain('Ngày 3');
    expect(confirmDialog.textContent).toContain('40 phút');
    expect(acceptSpy).not.toHaveBeenCalled();

    fireEvent.click(within(confirmDialog).getByText('Quay lại'));
    expect(acceptSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Chấp nhận cả chuyến'));
    const confirmDialog2 = await screen.findByRole('dialog', undefined, WAIT);
    fireEvent.click(within(confirmDialog2).getByText('Vẫn chấp nhận cả chuyến'));
    await waitFor(() => expect(acceptSpy).toHaveBeenCalledWith(101), WAIT);
  });

  it('allows accepting remaining Draft sibling days even from an already Active day', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(
      dayDetail({ status: 'Active' }),
    );
    const tripMixed = tripData({
      days: tripData().days.map((d) => (d.dayNo === 1 ? { ...d, status: 'Active' } : d)),
    });
    vi.spyOn(schedulingApi, 'getTripById')
      .mockResolvedValueOnce(tripMixed)
      .mockResolvedValueOnce(tripData({ days: tripMixed.days.map((d) => ({ ...d, status: 'Active' })) }));
    const acceptSpy = vi
      .spyOn(schedulingApi, 'acceptItinerary')
      .mockResolvedValueOnce(dayDetail({ status: 'Active' }));

    render(<ViewSuggestedItineraryPage itineraryId="101" />);
    const acceptBtn = await screen.findByText('Chấp nhận cả chuyến', undefined, WAIT);
    fireEvent.click(acceptBtn);

    await waitFor(() => expect(acceptSpy).toHaveBeenCalledWith(101), WAIT);
  });

  it('hides Regenerate, Accept, and Reorder on Completed or Cancelled trip days', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(
      dayDetail({ status: 'Completed' }),
    );
    vi.spyOn(schedulingApi, 'getTripById').mockResolvedValueOnce(
      tripData({
        days: tripData().days.map((d) => (d.dayNo === 1 ? { ...d, status: 'Completed' } : d)),
      }),
    );

    render(<ViewSuggestedItineraryPage itineraryId="101" />);
    await screen.findByText('Chuyến 3 ngày', undefined, WAIT);

    expect(screen.queryByText(/Tạo lại lịch trình/)).toBeNull();
    expect(screen.queryByText(/Chấp nhận/)).toBeNull();
    expect(screen.queryByText(/Chỉnh sửa thứ tự/)).toBeNull();
    expect(screen.getByText(/đã hoàn tất/i)).toBeDefined();
  });

  it('shows clear Vietnamese error for 422 trip.place_used_on_another_day and 422 itinerary.invalid_state', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById')
      .mockResolvedValueOnce(dayDetail())
      .mockResolvedValueOnce(dayDetail({ status: 'Completed' }));
    vi.spyOn(schedulingApi, 'getTripById')
      .mockResolvedValueOnce(tripData())
      .mockResolvedValueOnce(
        tripData({
          days: tripData().days.map((d) => (d.dayNo === 1 ? { ...d, status: 'Completed' } : d)),
        }),
      );
    vi.spyOn(schedulingApi, 'updateItineraryStops').mockRejectedValueOnce(
      new schedulingApi.TripPlaceUsedOnAnotherDayError(422, { poiId: 11, dayNo: 2 }),
    );
    vi.spyOn(schedulingApi, 'regenerateItinerary').mockRejectedValueOnce(
      new schedulingApi.ItineraryHttpError(
        422,
        schedulingApi.ITINERARY_INVALID_STATE_MESSAGE,
        schedulingApi.ITINERARY_INVALID_STATE_CODE,
      ),
    );

    render(<ViewSuggestedItineraryPage itineraryId="101" />);
    await screen.findByText('Chuyến 3 ngày', undefined, WAIT);

    fireEvent.click(screen.getByText('Chỉnh sửa thứ tự'));
    const reorderDialog = screen.getByRole('dialog');
    fireEvent.click(within(reorderDialog).getByLabelText('Di chuyển Bảo tàng Chăm xuống'));
    fireEvent.click(within(reorderDialog).getByText(/Lưu thứ tự mới/i));

    await waitFor(() => {
      expect(reorderDialog.textContent).toContain('Bảo tàng Chăm');
      expect(reorderDialog.textContent).toContain('Ngày 2');
    }, WAIT);

    fireEvent.click(within(reorderDialog).getByText('Hủy'));

    fireEvent.click(screen.getByText('Tạo lại lịch trình'));
    const regenDialog = screen.getByRole('dialog');
    fireEvent.click(within(regenDialog).getByText('Tạo lại lịch trình'));

    const alert = await screen.findByRole('alert', undefined, WAIT);
    expect(alert.textContent).toContain(
      'Lịch trình này đã hoàn tất hoặc đã hủy nên không thể thay đổi.',
    );
  });

  it('warns that regenerating an accepted itinerary puts it back to a draft (QA 2026-12-18, BUG-22)', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValue(dayDetail({ status: 'Active' }));
    vi.spyOn(schedulingApi, 'getTripById').mockResolvedValue(tripData());
    const regenerate = vi.spyOn(schedulingApi, 'regenerateItinerary');

    render(<ViewSuggestedItineraryPage itineraryId="101" />);
    fireEvent.click(await screen.findByText('Tạo lại lịch trình', undefined, WAIT));

    expect(screen.getByRole('dialog').textContent).toContain('Tạo lại thì lịch trở về bản nháp');
    expect(regenerate).not.toHaveBeenCalled();
  });

  it('titles and advises an evening plan in Vietnamese (QA 2026-12-18, BUG-12 and BUG-13)', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValue(
      dayDetail({
        tripId: null, dayNo: null, dayCount: null,
        title: 'Generated itinerary - 21 Dec 2026',
        validFrom: '2026-12-21T10:30:00+00:00',
        startLocation: { latitude: 16, longitude: 108, name: 'A', address: '1 Bạch Đằng, Đà Nẵng, 550000, Việt Nam' },
      }),
    );

    render(<ViewSuggestedItineraryPage itineraryId="101" />);

    expect(await screen.findByRole('heading', { name: 'Bảo tàng Chăm – Cầu Rồng' }, WAIT)).toBeDefined();
    expect(screen.getByText('Đà Nẵng, Việt Nam')).toBeDefined();
    expect(screen.getByText('Chuẩn bị nước uống và điện thoại đầy pin để chụp ảnh.')).toBeDefined();
  });

  it('never calls getTripById for single-day itineraries (tripId == null)', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(
      dayDetail({ tripId: null, dayNo: null, dayCount: null }),
    );
    const getTripSpy = vi.spyOn(schedulingApi, 'getTripById');

    render(<ViewSuggestedItineraryPage itineraryId="101" />);
    await screen.findByText('Chấp nhận lịch trình', undefined, WAIT);

    expect(getTripSpy).not.toHaveBeenCalled();
    expect(screen.queryByText('Chuyến 3 ngày')).toBeNull();
  });

  it('labels the route filter of a later day with its day number in the trip', async () => {
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(dayDetail({ itineraryId: 102, dayNo: 2 }));
    vi.spyOn(schedulingApi, 'getTripById').mockResolvedValueOnce(tripData());

    render(<ViewSuggestedItineraryPage itineraryId="102" />);

    expect(await screen.findByRole('button', { name: /^Ngày 2\s*\(2 điểm\)/ }, WAIT)).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Ngày 1\s*\(/ })).toBeNull();
  });
});
