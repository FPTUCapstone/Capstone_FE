import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as preferencesApi from '@/features/account/preferences/travelPreferencesApi';
import * as stayApi from '@/features/stays/stayApi';

import { CreateSchedulingRequestForm } from '../components/CreateSchedulingRequestForm';
import * as featureFlags from '../featureFlags';
import * as placeSearchApi from '../services/placeSearchApi';
import * as schedulingApi from '../services/schedulingApi';
import { savePlanDraft } from '../utils/planDraft';

const MOCK_POIS: placeSearchApi.SelectablePoi[] = Array.from({ length: 20 }, (_, i) => ({
  id: 1001 + i,
  name: `Điểm tham quan ${i + 1}`,
  categoryName: 'Danh thắng',
  address: 'Đà Nẵng',
  latitude: 16.05 + i * 0.001,
  longitude: 108.22 + i * 0.001,
}));

vi.mock('../services/placeSearchApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/placeSearchApi')>()),
  getBrowserLocation: vi.fn(async () => ({ latitude: 16.054, longitude: 108.202 })),
  searchSelectablePois: vi.fn(async () => MOCK_POIS),
  searchSelectablePoisPage: vi.fn(async () => ({
    items: MOCK_POIS,
    totalCount: MOCK_POIS.length,
    hiddenFavoriteCount: 0,
  })),
  isAddressSearchAvailable: () => false,
}));

vi.mock('../components/maps/LazyMaps', () => ({
  LazyRadiusMap: () => null,
  LazyItineraryMap: () => null,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));

async function flush() {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

describe('CreateSchedulingRequestForm — UC-10 Multi-Day UI & Validation', { timeout: 20_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    vi.spyOn(preferencesApi, 'getTravelPreferences').mockRejectedValue(new Error('offline'));
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('hides multi-day selector when flag is off and forces dayCount=1 even if draft had dayCount=3', () => {
    vi.spyOn(featureFlags, 'isMultiDayTripsEnabled').mockReturnValue(false);
    savePlanDraft(7, {
      startPoint: null,
      hotelStartLabel: null,
      selectedStayPoiId: null,
      explorationPoi: null,
      endPoi: null,
      mandatoryPois: [],
      startDate: '2099-05-20',
      startTime: '08:00',
      endTime: '16:00',
      searchRadiusKm: 10,
      returnToStart: true,
      restPreference: 'Auto',
      budgetVnd: '',
      dayCount: 3,
      tripTitle: 'Đà Nẵng 3 ngày',
    });

    render(<CreateSchedulingRequestForm userId={7} />);

    expect(screen.queryByRole('group', { name: 'Số ngày chuyến đi' })).toBeNull();
    expect(screen.queryByLabelText(/Tên chuyến đi/i)).toBeNull();
    expect(screen.queryByText(/Nơi ở \(không bắt buộc\)/i)).toBeNull();
    expect(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i })).toBeDefined();
  });

  it('shows 1-4 day selector when flag is on, toggles multi-day fields, and updates budget/CTA labels', () => {
    vi.spyOn(featureFlags, 'isMultiDayTripsEnabled').mockReturnValue(true);

    render(<CreateSchedulingRequestForm />);

    const selector = screen.getByRole('group', { name: 'Số ngày chuyến đi' });
    expect(within(selector).getByRole('button', { name: '1 ngày' })).toBeDefined();
    expect(within(selector).getByRole('button', { name: '2 ngày' })).toBeDefined();
    expect(within(selector).getByRole('button', { name: '3 ngày' })).toBeDefined();
    expect(within(selector).getByRole('button', { name: '4 ngày' })).toBeDefined();

    // Default 1 day hides multi-day fields
    expect(screen.queryByLabelText(/Tên chuyến đi/i)).toBeNull();

    // Switch to 3 days
    fireEvent.click(within(selector).getByRole('button', { name: '3 ngày' }));

    expect(screen.getByLabelText(/Tên chuyến đi/i)).toBeDefined();
    expect(screen.getByText('Nơi ở (không bắt buộc)')).toBeDefined();
    expect(screen.getByLabelText('Giờ bắt đầu Ngày 1')).toBeDefined();
    expect(screen.getByLabelText('Giờ bắt đầu Ngày 2')).toBeDefined();
    expect(screen.getByLabelText('Giờ bắt đầu Ngày 3')).toBeDefined();
    expect(screen.queryByText('Khung giờ nhanh')).toBeNull();
    expect(screen.getByRole('button', { name: 'Tạo lịch trình 3 ngày' })).toBeDefined();

    // Expand optional preferences: cap is 18 and budget label mentions whole trip
    fireEvent.click(screen.getByRole('button', { name: /3\. Tùy chọn thêm/i }));
    expect(screen.getByText(/0 \/ 18/)).toBeDefined();
    expect(screen.getByLabelText(/Ngân sách dự kiến cho cả chuyến/i)).toBeDefined();
  });

  it('trims mandatory POIs to 6 * dayCount on EVERY day-count reduction (4 -> 2, 2 -> 1) and shows info alert', () => {
    vi.spyOn(featureFlags, 'isMultiDayTripsEnabled').mockReturnValue(true);
    // Start with a 4-day draft containing 20 mandatory POIs
    savePlanDraft(7, {
      startPoint: { label: 'Vị trí hiện tại', latitude: 16.05, longitude: 108.2 },
      hotelStartLabel: null,
      selectedStayPoiId: null,
      explorationPoi: {
        label: MOCK_POIS[0].name,
        latitude: MOCK_POIS[0].latitude,
        longitude: MOCK_POIS[0].longitude,
        poi: MOCK_POIS[0],
      },
      endPoi: null,
      mandatoryPois: MOCK_POIS,
      startDate: '2099-05-20',
      startTime: '08:00',
      endTime: '16:00',
      searchRadiusKm: 10,
      returnToStart: true,
      restPreference: 'Auto',
      budgetVnd: '',
      dayCount: 4,
    });

    render(<CreateSchedulingRequestForm userId={7} />);
    const selector = screen.getByRole('group', { name: 'Số ngày chuyến đi' });
    expect(screen.getByText(/20\/24 điểm muốn ghé/)).toBeDefined();

    // Reduce 4 -> 2 days (cap 12): trims 8 POIs
    fireEvent.click(within(selector).getByRole('button', { name: '2 ngày' }));
    expect(screen.getByText(/12\/12 điểm muốn ghé/)).toBeDefined();
    expect(screen.getByRole('status').textContent).toContain('tối đa 12 điểm');

    // Reduce 2 -> 1 day (cap 6): trims 6 more POIs
    fireEvent.click(within(selector).getByRole('button', { name: '1 ngày' }));
    expect(screen.getByText(/6\/6 điểm muốn ghé/)).toBeDefined();
    expect(screen.getByRole('status').textContent).toContain('tối đa 6 điểm');
  });

  it('auto-fills lodging from stayPoiId link when switching to multi-day mode and allows clearing it', async () => {
    vi.spyOn(featureFlags, 'isMultiDayTripsEnabled').mockReturnValue(true);
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce({
      poiId: 3801,
      name: 'Khách sạn Biển Xanh',
      latitude: 16.062,
      longitude: 108.246,
      published: true,
      acceptingRequests: true,
    });
    vi.spyOn(stayApi, 'canUseStayStartPoint').mockReturnValue(true);

    render(<CreateSchedulingRequestForm stayPoiId={3801} />);
    await flush();

    const selector = screen.getByRole('group', { name: 'Số ngày chuyến đi' });
    fireEvent.click(within(selector).getByRole('button', { name: '2 ngày' }));

    expect(screen.getByTestId('trip-lodging-label').textContent).toBe('Khách sạn Biển Xanh');

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn' }));
    expect(screen.getByTestId('trip-lodging-label').textContent).not.toBe('Khách sạn Biển Xanh');
  });

  it('validates same-day 1-16h per-day windows and blocks submission on invalid day hours', async () => {
    vi.spyOn(featureFlags, 'isMultiDayTripsEnabled').mockReturnValue(true);
    const createTripSpy = vi.spyOn(schedulingApi, 'createTrip');
    const createSingleSpy = vi.spyOn(schedulingApi, 'createSchedulingRequest');

    savePlanDraft(7, {
      startPoint: { label: 'Sân bay Đà Nẵng', latitude: 16.054, longitude: 108.202 },
      hotelStartLabel: null,
      selectedStayPoiId: null,
      explorationPoi: {
        label: MOCK_POIS[0].name,
        latitude: MOCK_POIS[0].latitude,
        longitude: MOCK_POIS[0].longitude,
        poi: MOCK_POIS[0],
      },
      endPoi: null,
      mandatoryPois: [MOCK_POIS[0]],
      startDate: '2099-05-20',
      startTime: '08:00',
      endTime: '16:00',
      searchRadiusKm: 10,
      returnToStart: true,
      restPreference: 'Auto',
      budgetVnd: '',
      dayCount: 2,
    });

    render(<CreateSchedulingRequestForm userId={7} />);

    // Set Day 2 to overnight (20:00 -> 08:00), invalid in multi-day mode
    fireEvent.change(screen.getByLabelText('Giờ bắt đầu Ngày 2'), { target: { value: '20:00' } });
    fireEvent.change(screen.getByLabelText('Giờ kết thúc Ngày 2'), { target: { value: '08:00' } });

    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình 2 ngày' }));
    await flush();

    expect(screen.getByText(/Giờ kết thúc phải sau giờ bắt đầu trong cùng ngày/i)).toBeDefined();
    expect(createTripSpy).not.toHaveBeenCalled();
    expect(createSingleSpy).not.toHaveBeenCalled();
  });

  it('submits CreateTripPayload with Idempotency-Key on 201 and calls onSuccessTrip', async () => {
    vi.spyOn(featureFlags, 'isMultiDayTripsEnabled').mockReturnValue(true);
    vi.spyOn(schedulingApi, 'generateIdempotencyKey').mockReturnValue('trip-key-1');
    const tripResponse = {
      tripId: 42,
      title: 'Đà Nẵng 2 ngày',
      startDate: '2099-05-20',
      dayCount: 2,
      timeZoneId: 'Asia/Ho_Chi_Minh',
      budgetVnd: 1_500_000,
      lodging: { poiId: 3801, name: 'Khách sạn Biển Xanh' },
      days: [
        {
          dayNo: 1,
          date: '2099-05-20',
          itineraryId: 901,
          schedulingRequestId: 801,
          status: 'Draft',
          validFrom: '2099-05-20T01:00:00+00:00',
          validTo: '2099-05-20T13:00:00+00:00',
          lateMinutes: 0,
          totalEstimatedCost: 200_000,
          stopCount: 3,
        },
        {
          dayNo: 2,
          date: '2099-05-21',
          itineraryId: 902,
          schedulingRequestId: 802,
          status: 'Draft',
          validFrom: '2099-05-21T01:00:00+00:00',
          validTo: '2099-05-21T13:00:00+00:00',
          lateMinutes: 0,
          totalEstimatedCost: 200_000,
          stopCount: 3,
        },
      ],
      unplacedPlaces: [],
    };
    const createTripSpy = vi
      .spyOn(schedulingApi, 'createTrip')
      .mockResolvedValueOnce(tripResponse);
    const createSingleSpy = vi.spyOn(schedulingApi, 'createSchedulingRequest');
    const onSuccessTrip = vi.fn();

    savePlanDraft(7, {
      startPoint: { label: 'Sân bay Đà Nẵng', latitude: 16.054, longitude: 108.202 },
      hotelStartLabel: null,
      selectedStayPoiId: null,
      explorationPoi: {
        label: MOCK_POIS[0].name,
        latitude: MOCK_POIS[0].latitude,
        longitude: MOCK_POIS[0].longitude,
        poi: MOCK_POIS[0],
      },
      endPoi: null,
      mandatoryPois: [MOCK_POIS[0]],
      startDate: '2099-05-20',
      startTime: '08:00',
      endTime: '16:00',
      searchRadiusKm: 12,
      returnToStart: true,
      restPreference: 'Auto',
      budgetVnd: 1_500_000,
      lunchBreak: true,
      dayCount: 2,
      tripTitle: 'Đà Nẵng 2 ngày',
      lodging: {
        label: 'Khách sạn Biển Xanh',
        latitude: 16.062,
        longitude: 108.246,
        stayPoiId: 3801,
      },
    });

    render(<CreateSchedulingRequestForm userId={7} onSuccessTrip={onSuccessTrip} />);

    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình 2 ngày' }));
    await flush();

    expect(createSingleSpy).not.toHaveBeenCalled();
    expect(createTripSpy).toHaveBeenCalledTimes(1);
    expect(createTripSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Đà Nẵng 2 ngày',
        startDate: '2099-05-20',
        days: [
          { startTime: '08:00', endTime: '20:00' },
          { startTime: '08:00', endTime: '20:00' },
        ],
        lodgingPoiId: 3801,
        budgetVnd: 1_500_000,
        lunchBreak: true,
        mandatoryPoiIds: [1001],
      }),
      { idempotencyKey: 'trip-key-1' },
    );
    expect(onSuccessTrip).toHaveBeenCalledWith(tripResponse);
  });

  it('on 422 infeasible in multi-day mode, shows Vietnamese alert naming Ngày 2 and NEVER calls preview or opens InfeasibleScheduleDialog', async () => {
    vi.spyOn(featureFlags, 'isMultiDayTripsEnabled').mockReturnValue(true);
    vi.spyOn(schedulingApi, 'createTrip').mockRejectedValueOnce({
      code: 'planning.constraints_infeasible',
      message:
        'Ngày 2 không thể xếp lịch với các ràng buộc hiện tại. Hãy thử giảm số ngày, mở rộng bán kính, tăng ngân sách hoặc điều chỉnh điểm muốn ghé.',
      status: 422,
      dayNo: 2,
    });
    const previewSpy = vi.spyOn(schedulingApi, 'previewSchedulingRequest');

    savePlanDraft(7, {
      startPoint: { label: 'Sân bay Đà Nẵng', latitude: 16.054, longitude: 108.202 },
      hotelStartLabel: null,
      selectedStayPoiId: null,
      explorationPoi: {
        label: MOCK_POIS[0].name,
        latitude: MOCK_POIS[0].latitude,
        longitude: MOCK_POIS[0].longitude,
        poi: MOCK_POIS[0],
      },
      endPoi: null,
      mandatoryPois: [MOCK_POIS[0]],
      startDate: '2099-05-20',
      startTime: '08:00',
      endTime: '16:00',
      searchRadiusKm: 10,
      returnToStart: true,
      restPreference: 'Auto',
      budgetVnd: '',
      dayCount: 2,
    });

    render(<CreateSchedulingRequestForm userId={7} />);

    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình 2 ngày' }));
    await flush();

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Ngày 2');
    expect(previewSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('reuses the exact same Idempotency-Key when retrying after 503 and disables submit during 429 countdown', async () => {
    vi.useFakeTimers();
    vi.spyOn(featureFlags, 'isMultiDayTripsEnabled').mockReturnValue(true);
    vi.spyOn(schedulingApi, 'generateIdempotencyKey')
      .mockReturnValueOnce('retry-key-1')
      .mockReturnValueOnce('retry-key-2');
    const createTripSpy = vi
      .spyOn(schedulingApi, 'createTrip')
      .mockRejectedValueOnce({
        code: 'planning.generation_temporarily_unavailable',
        message: 'Hệ thống tạm thời quá tải.',
        status: 503,
      })
      .mockRejectedValueOnce({
        code: 'planning.generation_rate_limited',
        message: 'Bạn vừa tạo lịch trình liên tiếp. Vui lòng chờ 4 giây rồi thử lại.',
        status: 429,
        retryAfterSeconds: 4,
      });

    savePlanDraft(7, {
      startPoint: { label: 'Sân bay Đà Nẵng', latitude: 16.054, longitude: 108.202 },
      hotelStartLabel: null,
      selectedStayPoiId: null,
      explorationPoi: {
        label: MOCK_POIS[0].name,
        latitude: MOCK_POIS[0].latitude,
        longitude: MOCK_POIS[0].longitude,
        poi: MOCK_POIS[0],
      },
      endPoi: null,
      mandatoryPois: [MOCK_POIS[0]],
      startDate: '2099-05-20',
      startTime: '08:00',
      endTime: '16:00',
      searchRadiusKm: 10,
      returnToStart: true,
      restPreference: 'Auto',
      budgetVnd: '',
      dayCount: 2,
    });

    render(<CreateSchedulingRequestForm userId={7} />);

    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình 2 ngày' }));
    await flush();
    expect(createTripSpy).toHaveBeenCalledTimes(1);

    // Retry after 503 -> exact same key
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình 2 ngày' }));
    await flush();
    expect(createTripSpy).toHaveBeenCalledTimes(2);
    expect(createTripSpy.mock.calls[0][1]?.idempotencyKey).toBe('retry-key-1');
    expect(createTripSpy.mock.calls[1][1]?.idempotencyKey).toBe('retry-key-1');

    // Now in 429 countdown: button disabled with countdown label
    const cooldownBtn = screen.getByRole('button', {
      name: /Thử lại sau 4 giây/i,
    }) as HTMLButtonElement;
    expect(cooldownBtn.disabled).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    const enabledBtn = screen.getByRole('button', {
      name: 'Tạo lịch trình 2 ngày',
    }) as HTMLButtonElement;
    expect(enabledBtn.disabled).toBe(false);
    vi.useRealTimers();
  });

  it('disables form inputs while multi-day trip creation is in flight', async () => {
    vi.spyOn(featureFlags, 'isMultiDayTripsEnabled').mockReturnValue(true);
    let resolveTrip!: (trip: never) => void;
    vi.spyOn(schedulingApi, 'createTrip').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveTrip = resolve;
        }),
    );

    savePlanDraft(7, {
      startPoint: { label: 'Sân bay Đà Nẵng', latitude: 16.054, longitude: 108.202 },
      hotelStartLabel: null,
      selectedStayPoiId: null,
      explorationPoi: {
        label: MOCK_POIS[0].name,
        latitude: MOCK_POIS[0].latitude,
        longitude: MOCK_POIS[0].longitude,
        poi: MOCK_POIS[0],
      },
      endPoi: null,
      mandatoryPois: [MOCK_POIS[0]],
      startDate: '2099-05-20',
      startTime: '08:00',
      endTime: '16:00',
      searchRadiusKm: 10,
      returnToStart: true,
      restPreference: 'Auto',
      budgetVnd: '',
      dayCount: 2,
    });

    render(<CreateSchedulingRequestForm userId={7} />);

    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình 2 ngày' }));
    await flush();

    expect((screen.getByLabelText(/Tên chuyến đi/i) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Giờ bắt đầu Ngày 1') as HTMLInputElement).disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: '3 ngày' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    await act(async () => {
      resolveTrip({
        tripId: 1,
        title: null,
        startDate: '2099-05-20',
        dayCount: 2,
        timeZoneId: 'Asia/Ho_Chi_Minh',
        budgetVnd: null,
        lodging: null,
        days: [],
        unplacedPlaces: [],
      } as never);
    });
  });
});

describe('CreateSchedulingRequestForm — validation banner and day-count hours (QA-19)', { timeout: 20_000 }, () => {
  const draftOf = (overrides: Partial<Parameters<typeof savePlanDraft>[1]> = {}) =>
    savePlanDraft(7, {
      startPoint: { label: 'Sân bay Đà Nẵng', latitude: 16.054, longitude: 108.202 },
      hotelStartLabel: null,
      selectedStayPoiId: null,
      explorationPoi: {
        label: MOCK_POIS[0].name,
        latitude: MOCK_POIS[0].latitude,
        longitude: MOCK_POIS[0].longitude,
        poi: MOCK_POIS[0],
      },
      endPoi: null,
      mandatoryPois: [MOCK_POIS[0]],
      startDate: '2099-05-20',
      startTime: '08:00',
      endTime: '16:00',
      searchRadiusKm: 10,
      returnToStart: true,
      restPreference: 'Auto',
      budgetVnd: '',
      dayCount: 3,
      ...overrides,
    });

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    vi.spyOn(preferencesApi, 'getTravelPreferences').mockRejectedValue(new Error('offline'));
    vi.spyOn(featureFlags, 'isMultiDayTripsEnabled').mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const failSubmitWithBadDay2 = async () => {
    fireEvent.change(screen.getByLabelText('Giờ bắt đầu Ngày 2'), { target: { value: '20:00' } });
    fireEvent.change(screen.getByLabelText('Giờ kết thúc Ngày 2'), { target: { value: '08:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình 3 ngày' }));
    await flush();
    expect(screen.getByText('Thông tin chưa hợp lệ')).toBeDefined();
  };

  it('removes the "Thông tin chưa hợp lệ" banner after "Áp dụng giờ Ngày 1 cho tất cả các ngày"', async () => {
    draftOf();
    render(<CreateSchedulingRequestForm userId={7} />);
    await failSubmitWithBadDay2();

    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng giờ Ngày 1 cho tất cả các ngày' }));
    await flush();

    expect(screen.queryByText('Thông tin chưa hợp lệ')).toBeNull();
  });

  it('removes the banner once the invalid hours are typed correctly', async () => {
    draftOf();
    render(<CreateSchedulingRequestForm userId={7} />);
    await failSubmitWithBadDay2();

    fireEvent.change(screen.getByLabelText('Giờ bắt đầu Ngày 2'), { target: { value: '08:00' } });
    fireEvent.change(screen.getByLabelText('Giờ kết thúc Ngày 2'), { target: { value: '16:00' } });
    await flush();

    expect(screen.queryByText('Thông tin chưa hợp lệ')).toBeNull();
  });

  it('keeps the banner while a field error is still left', async () => {
    draftOf({ startPoint: null });
    render(<CreateSchedulingRequestForm userId={7} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình 3 ngày' }));
    await flush();
    expect(screen.getByText('Thông tin chưa hợp lệ')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng giờ Ngày 1 cho tất cả các ngày' }));
    await flush();

    expect(screen.getByText('Thông tin chưa hợp lệ')).toBeDefined();
  });

  it('does not clear the day-limit notice while another field error is still left', async () => {
    draftOf({ startPoint: null, dayCount: 4, mandatoryPois: MOCK_POIS });
    render(<CreateSchedulingRequestForm userId={7} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình 4 ngày' }));
    await flush();

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Số ngày chuyến đi' })).getByRole('button', { name: '3 ngày' }),
    );
    await flush();

    expect(screen.getByRole('status').textContent).toContain('tối đa 18 điểm');
  });

  const dayCountButton = (name: string) =>
    within(screen.getByRole('group', { name: 'Số ngày chuyến đi' })).getByRole('button', { name });

  it('starts the one-day window from Day 1 when the trip goes back to 1 day', async () => {
    draftOf({ dayCount: 4 });
    render(<CreateSchedulingRequestForm userId={7} />);
    fireEvent.change(screen.getByLabelText('Giờ bắt đầu Ngày 1'), { target: { value: '10:00' } });
    fireEvent.change(screen.getByLabelText('Giờ kết thúc Ngày 1'), { target: { value: '13:00' } });

    fireEvent.click(dayCountButton('2 ngày'));
    fireEvent.click(dayCountButton('1 ngày'));
    await flush();

    expect((screen.getByLabelText('Giờ xuất phát') as HTMLInputElement).value).toBe('10:00');
    expect((screen.getByLabelText('Giờ kết thúc') as HTMLInputElement).value).toBe('13:00');
  });

  it('keeps the one-day window when Day 1 is not a valid window', async () => {
    draftOf({ dayCount: 2 });
    render(<CreateSchedulingRequestForm userId={7} />);
    fireEvent.change(screen.getByLabelText('Giờ bắt đầu Ngày 1'), { target: { value: '25:00' } });

    fireEvent.click(dayCountButton('1 ngày'));
    await flush();

    expect((screen.getByLabelText('Giờ xuất phát') as HTMLInputElement).value).toBe('08:00');
    expect((screen.getByLabelText('Giờ kết thúc') as HTMLInputElement).value).toBe('16:00');
  });

  it('leaves the one-day window alone when Day 1 was never changed from its default', async () => {
    draftOf({ dayCount: 1, startTime: '09:00', endTime: '12:00' });
    render(<CreateSchedulingRequestForm userId={7} />);

    fireEvent.click(dayCountButton('3 ngày'));
    fireEvent.click(dayCountButton('1 ngày'));
    await flush();

    expect((screen.getByLabelText('Giờ xuất phát') as HTMLInputElement).value).toBe('09:00');
    expect((screen.getByLabelText('Giờ kết thúc') as HTMLInputElement).value).toBe('12:00');
  });
});

describe('CreateSchedulingRequestForm — multi-day 422 shortcuts (QA-10)', { timeout: 20_000 }, () => {
  const INFEASIBLE = {
    code: 'planning.constraints_infeasible',
    message: 'Các địa điểm đã chọn vượt quá ngân sách của chuyến đi.',
    status: 422,
  };

  function draftOf(overrides: Record<string, unknown> = {}) {
    savePlanDraft(7, {
      startPoint: { label: 'Sân bay Đà Nẵng', latitude: 16.054, longitude: 108.202 },
      hotelStartLabel: null,
      selectedStayPoiId: null,
      explorationPoi: {
        label: MOCK_POIS[0].name,
        latitude: MOCK_POIS[0].latitude,
        longitude: MOCK_POIS[0].longitude,
        poi: MOCK_POIS[0],
      },
      endPoi: null,
      mandatoryPois: [MOCK_POIS[0]],
      startDate: '2099-05-20',
      startTime: '08:00',
      endTime: '16:00',
      searchRadiusKm: 10,
      returnToStart: true,
      restPreference: 'Auto',
      budgetVnd: 100_000,
      dayCount: 3,
      ...overrides,
    } as never);
  }

  async function submitAndFail(error: Record<string, unknown>, dayCount = 3) {
    vi.spyOn(schedulingApi, 'createTrip').mockRejectedValueOnce(error);
    render(<CreateSchedulingRequestForm userId={7} />);
    fireEvent.click(screen.getByRole('button', { name: `Tạo lịch trình ${dayCount} ngày` }));
    await flush();
  }

  async function nextFrame() {
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    vi.spyOn(preferencesApi, 'getTravelPreferences').mockRejectedValue(new Error('offline'));
    vi.spyOn(featureFlags, 'isMultiDayTripsEnabled').mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('"Tăng ngân sách" opens the collapsed optional section and focuses the budget field', async () => {
    draftOf();
    await submitAndFail(INFEASIBLE);

    expect(screen.queryByLabelText(/Ngân sách dự kiến cho cả chuyến/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tăng ngân sách' }));
    await flush();
    await nextFrame();

    const budget = screen.getByLabelText(/Ngân sách dự kiến cho cả chuyến/i);
    expect(document.activeElement).toBe(budget);
  });

  it('"Bỏ bớt điểm muốn ghé" opens the optional section and focuses the places block', async () => {
    draftOf();
    await submitAndFail(INFEASIBLE);

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ bớt điểm muốn ghé' }));
    await flush();
    await nextFrame();

    const block = document.getElementById('mandatory-pois');
    expect(block).not.toBeNull();
    expect(document.activeElement).toBe(block);
  });

  it('shows "Chỉnh giờ Ngày 2" when the answer names day 2, and focuses that day\'s start field', async () => {
    draftOf();
    await submitAndFail({ ...INFEASIBLE, dayNo: 2 });

    fireEvent.click(screen.getByRole('button', { name: 'Chỉnh giờ Ngày 2' }));
    await nextFrame();

    expect(document.activeElement).toBe(screen.getByLabelText('Giờ bắt đầu Ngày 2'));
  });

  it('shows no day button when dayNo is outside the day count', async () => {
    draftOf();
    await submitAndFail({ ...INFEASIBLE, dayNo: 5 });

    expect(screen.queryByRole('button', { name: /Chỉnh giờ Ngày/i })).toBeNull();
    expect(screen.getByRole('button', { name: 'Tăng ngân sách' })).toBeDefined();
  });

  it('shows only the buttons that apply: no budget and no places means no shortcut buttons', async () => {
    draftOf({ budgetVnd: '', mandatoryPois: [] });
    await submitAndFail(INFEASIBLE);

    expect(screen.getByRole('alert').textContent).toContain('vượt quá ngân sách');
    expect(screen.queryByRole('button', { name: 'Tăng ngân sách' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Bỏ bớt điểm muốn ghé' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Chỉnh giờ Ngày/i })).toBeNull();
  });

  it('shows no shortcut buttons for a 422 that is not about constraints (lodging unavailable)', async () => {
    draftOf();
    await submitAndFail({
      code: 'trip.lodging_unavailable',
      message: 'Cơ sở lưu trú đã chọn hiện không khả dụng.',
      status: 422,
    });

    expect(screen.getByRole('alert').textContent).toContain('Cơ sở lưu trú');
    expect(screen.queryByRole('button', { name: 'Tăng ngân sách' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Bỏ bớt điểm muốn ghé' })).toBeNull();
  });

  it('shows no shortcut buttons for other failures such as 503', async () => {
    draftOf();
    await submitAndFail({
      code: 'planning.generation_temporarily_unavailable',
      message: 'Quá tải.',
      status: 503,
    });

    expect(screen.queryByRole('button', { name: 'Tăng ngân sách' })).toBeNull();
  });

  it('replaces the shortcut banner when a later submit fails validation', async () => {
    draftOf();
    await submitAndFail(INFEASIBLE);
    expect(screen.getByRole('button', { name: 'Tăng ngân sách' })).toBeDefined();

    fireEvent.change(screen.getByLabelText('Giờ bắt đầu Ngày 1'), { target: { value: '99:99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch trình 3 ngày' }));
    await flush();

    expect(screen.queryByRole('button', { name: 'Tăng ngân sách' })).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('Thông tin chưa hợp lệ');
  });
});
