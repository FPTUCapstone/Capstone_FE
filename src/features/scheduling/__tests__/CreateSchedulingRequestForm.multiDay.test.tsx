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
});
