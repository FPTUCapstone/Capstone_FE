import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as preferencesApi from '@/features/account/preferences/travelPreferencesApi';

import { CreateSchedulingRequestForm } from '../components/CreateSchedulingRequestForm';
import { CreateSchedulingRequestPage } from '../components/CreateSchedulingRequestPage';
import { InfeasibleScheduleDialog } from '../components/InfeasibleScheduleDialog';
import { ViewSuggestedItineraryPage } from '../components/ViewSuggestedItineraryPage';
import * as featureFlags from '../featureFlags';
import * as placeSearchApi from '../services/placeSearchApi';
import * as schedulingApi from '../services/schedulingApi';
import type { ItineraryDetailDto, PlanFeasibilityDto, PlanOptionDto } from '../types/schedulingTypes';
import { savePlanDraft, type PlanDraft } from '../utils/planDraft';
import { draftFromSchedulingInput, type SchedulingRequestInputDto } from '../utils/planInput';

const poi = (id: number, name: string, minutes: number): placeSearchApi.SelectablePoi => ({
  id,
  name,
  categoryName: 'Danh thắng',
  address: 'Đà Nẵng',
  latitude: 16.05 + id * 0.0001,
  longitude: 108.22,
  averageVisitDurationMinutes: minutes,
});
const BRIDGE = poi(1, 'Cầu Rồng', 45);
const PARK = poi(2, 'Công viên phía Nam', 60);
const RESORT = poi(3, 'Khu du lịch Bà Nà', 300);
const SAFARI = poi(4, 'VinWonders Nam Hội An', 180);

vi.mock('../services/placeSearchApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/placeSearchApi')>()),
  getBrowserLocation: vi.fn(async () => ({ latitude: 16.054, longitude: 108.202 })),
  isAddressSearchAvailable: () => false,
}));
vi.mock('../components/maps/LazyMaps', () => ({
  LazyRadiusMap: () => null,
  LazyItineraryMap: () => null,
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => ({
    status: 'authenticated',
    context: { userId: 7, role: 'Traveler', accessToken: 'token' },
  }),
}));
vi.mock('@/components/navigation/PublicNavigation', () => ({
  PublicNavigation: () => <nav />,
}));

async function flush() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

const startLabel = () => screen.getByTestId('start-point-label').textContent;
const field = (id: string) => document.getElementById(id) as HTMLInputElement;

const draft = (overrides: Partial<PlanDraft> = {}): PlanDraft => ({
  startPoint: { label: 'Cầu Rồng', latitude: 16.061, longitude: 108.227 },
  hotelStartLabel: null,
  selectedStayPoiId: null,
  explorationPoi: { label: BRIDGE.name, latitude: BRIDGE.latitude, longitude: BRIDGE.longitude, poi: BRIDGE },
  endPoi: null,
  mandatoryPois: [BRIDGE],
  startDate: '2099-05-20',
  startTime: '08:00',
  endTime: '17:00',
  searchRadiusKm: 10,
  returnToStart: true,
  transportMode: 'Car',
  restPreference: 'Auto',
  budgetVnd: '',
  ...overrides,
});

/** The planning input the server keeps for lịch B, different from whatever the tab drafted. */
const INPUT: SchedulingRequestInputDto = {
  schedulingRequestId: 55,
  startAtUtc: '2099-06-01T00:30:00+00:00',
  timeZoneId: 'Asia/Ho_Chi_Minh',
  availableMinutes: 570,
  start: { latitude: 16.1, longitude: 108.25, name: 'AO DAI SHOW DA NANG', poiId: null },
  exploration: { latitude: PARK.latitude, longitude: PARK.longitude, name: PARK.name, poiId: PARK.id },
  endPoi: { latitude: 16.07, longitude: 108.21, name: 'Sea Breeze Condotel', poiId: 90 },
  returnToStart: false,
  transportMode: 'Walking',
  searchRadiusKm: 5,
  budgetVnd: 800000,
  restPreference: 'None',
  lunchBreak: true,
  mandatoryPois: [PARK, SAFARI],
  unavailablePlaceCount: 0,
  trip: null,
};

beforeEach(() => {
  sessionStorage.clear();
  vi.spyOn(preferencesApi, 'getTravelPreferences').mockRejectedValue(new Error('offline'));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('F07: plan again reads the input of that itinerary', () => {
  it('turns the server input into a form draft, in Vietnam time', () => {
    const result = draftFromSchedulingInput(INPUT);

    expect(result).toMatchObject({
      startDate: '2099-06-01',
      startTime: '07:30',
      endTime: '17:00',
      searchRadiusKm: 5,
      returnToStart: false,
      transportMode: 'Walking',
      budgetVnd: 800000,
      restPreference: 'None',
      lunchBreak: true,
      dayCount: 1,
    });
    expect(result.startPoint?.label).toBe('AO DAI SHOW DA NANG');
    expect(result.explorationPoi?.poi?.id).toBe(PARK.id);
    expect(result.endPoi?.poi?.id).toBe(90);
    expect(result.mandatoryPois.map((item) => item.id)).toEqual([PARK.id, SAFARI.id]);
  });

  it('restores a multi-day trip', () => {
    const result = draftFromSchedulingInput({
      ...INPUT,
      trip: {
        title: 'QA 2 ngày',
        days: [
          { startTime: '08:00:00', endTime: '17:00:00' },
          { startTime: '07:30:00', endTime: '20:00:00' },
        ],
        lodging: { latitude: 16.07, longitude: 108.21, name: 'Sea Breeze Condotel', poiId: 90 },
      },
    });

    expect(result.dayCount).toBe(2);
    expect(result.tripTitle).toBe('QA 2 ngày');
    expect(result.lodging?.stayPoiId).toBe(90);
    expect(result.tripDayHours).toEqual([
      { startTime: '08:00', endTime: '17:00' },
      { startTime: '07:30', endTime: '20:00' },
    ]);
  });

  it('fills the form from the itinerary, not from the draft of the tab', async () => {
    savePlanDraft(7, draft());
    const load = vi.spyOn(schedulingApi, 'getSchedulingRequestInput').mockResolvedValue(INPUT);

    render(<CreateSchedulingRequestPage fromRequestId={55} />);
    await waitFor(() => expect(startLabel()).toBe('AO DAI SHOW DA NANG'));

    expect(load).toHaveBeenCalledWith(55);
    expect(field('start-time').value).toBe('07:30');
    expect(screen.getByRole('button', { name: `Bỏ ${SAFARI.name}` })).toBeDefined();
    expect(screen.queryByRole('button', { name: `Bỏ ${BRIDGE.name}` })).toBeNull();
  });

  it('says so when the input cannot be read, and tries again', async () => {
    vi.spyOn(schedulingApi, 'getSchedulingRequestInput')
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(INPUT);

    render(<CreateSchedulingRequestPage fromRequestId={55} />);

    expect(await screen.findByText(/Chưa lấy được thông tin của lịch trình này/)).toBeDefined();
    expect(screen.queryByTestId('start-point-label')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(startLabel()).toBe('AO DAI SHOW DA NANG'));
  });

  it('links "Tùy chỉnh lại" to the request of the itinerary shown', async () => {
    const itinerary: ItineraryDetailDto = {
      itineraryId: 789,
      schedulingRequestId: 55,
      title: 'Đà Nẵng một ngày',
      version: 1,
      status: 'Draft',
      validFrom: '2099-06-01T08:00:00+07:00',
      validTo: '2099-06-01T17:00:00+07:00',
      canManage: true,
      totalEstimatedCost: 0,
      totalDurationMinutes: 480,
      items: [],
    };
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValue(itinerary);

    render(<ViewSuggestedItineraryPage itineraryId="789" />);

    const link = await screen.findByRole('link', { name: 'Tùy chỉnh lại' });
    expect(link.getAttribute('href')).toBe('/plan?fromRequest=55');
  });
});

describe('F08: the location warning goes once the location is found', () => {
  it('clears the earlier permission warning', async () => {
    vi.mocked(placeSearchApi.getBrowserLocation).mockRejectedValueOnce(
      new placeSearchApi.PlaceSearchError('Bạn chưa cho phép truy cập vị trí. Hãy chọn một địa điểm.'),
    );
    render(<CreateSchedulingRequestForm />);
    fireEvent.click(screen.getByRole('button', { name: /Dùng vị trí hiện tại/ }));
    await flush();
    expect(screen.getByText(/chưa cho phép truy cập vị trí/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Dùng vị trí hiện tại/ }));
    await flush();

    expect(startLabel()).toBe('Vị trí hiện tại');
    expect(screen.queryByText(/chưa cho phép truy cập vị trí/)).toBeNull();
  });
});

describe('U02: fewer days names the places left out and can be undone', () => {
  const places = [1, 2, 3, 4, 5, 6, 7].map((id) => poi(100 + id, `Điểm số ${id}`, 60));

  beforeEach(() => {
    vi.spyOn(featureFlags, 'isMultiDayTripsEnabled').mockReturnValue(true);
    savePlanDraft(7, draft({ explorationPoi: null, mandatoryPois: places, dayCount: 3 }));
  });

  it('names the dropped place and puts it back with the day count', async () => {
    render(<CreateSchedulingRequestForm userId={7} />);
    await flush();

    fireEvent.click(screen.getByRole('button', { name: '1 ngày' }));
    expect(screen.getByText(/Đã bỏ: Điểm số 7/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Bỏ Điểm số 7' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }));

    expect(screen.getByRole('button', { name: '3 ngày' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Bỏ Điểm số 7' })).toBeDefined();
    expect(screen.queryByText(/Đã bỏ: Điểm số 7/)).toBeNull();
  });

  it('drops the old limit notice when the days go up again', async () => {
    render(<CreateSchedulingRequestForm userId={7} />);
    await flush();

    fireEvent.click(screen.getByRole('button', { name: '1 ngày' }));
    fireEvent.click(screen.getByRole('button', { name: '2 ngày' }));

    expect(screen.queryByText(/cho chuyến 1 ngày/)).toBeNull();
  });
});

describe('F02 and F03: asking before a plan that cannot be in time', () => {
  const closedEverywhere: PlanFeasibilityDto = {
    feasible: false,
    requiredMinutes: null,
    blockedPlaces: [{ poiId: SAFARI.id, poiName: SAFARI.name, reason: 'ClosedAtArrival', closesAt: '19:00' }],
    options: [
      {
        kind: 'StartEarlier',
        startAtUtc: '2099-05-20T07:30:00+00:00',
        availableMinutes: 240,
        mandatoryPoiIds: [SAFARI.id],
        allowShorterVisits: false,
        budgetVnd: null,
        endAtUtc: '2099-05-20T11:30:00+00:00',
        droppedPoiIds: [],
      },
    ],
  };

  it('shows the reason at once instead of offering "Vẫn tạo lịch"', async () => {
    savePlanDraft(7, draft({
      mandatoryPois: [SAFARI],
      explorationPoi: { label: SAFARI.name, latitude: SAFARI.latitude, longitude: SAFARI.longitude, poi: SAFARI },
      startTime: '17:30',
      endTime: '18:30',
    }));
    vi.spyOn(schedulingApi, 'previewSchedulingRequest').mockResolvedValue(closedEverywhere);
    const create = vi.spyOn(schedulingApi, 'createSchedulingRequest').mockRejectedValue({ status: 500 });

    render(<CreateSchedulingRequestForm userId={7} />);
    fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));

    expect(await screen.findByText(/Đóng cửa lúc 19:00/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Vẫn tạo lịch' })).toBeNull();
    expect(create).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu sớm hơn \(14:30\)/ }));
    await flush();
    expect(field('start-time').value).toBe('14:30');
    expect(field('end-time').value).toBe('18:30');
  });

  it('asks the server when the visits themselves do not fit the day (two full-day places)', async () => {
    // Their real positions: about 2 h 20 min of driving, so only the 8 hours of visits overflow the day.
    const resort = { ...RESORT, latitude: 15.9977, longitude: 107.9962 };
    const safari = { ...SAFARI, latitude: 15.79, longitude: 108.4 };
    savePlanDraft(7, draft({ mandatoryPois: [resort, safari], explorationPoi: {
      label: resort.name, latitude: resort.latitude, longitude: resort.longitude, poi: resort,
    } }));
    const preview = vi.spyOn(schedulingApi, 'previewSchedulingRequest').mockResolvedValue({
      feasible: false, requiredMinutes: 755, options: [], blockedPlaces: [],
    });
    const create = vi.spyOn(schedulingApi, 'createSchedulingRequest');

    render(<CreateSchedulingRequestForm userId={7} />);
    fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));

    expect(await screen.findByRole('button', { name: 'Vẫn tạo lịch' })).toBeDefined();
    expect(preview).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled();
  });
});

describe('F04: a budget that is too low is raised, not moved to another day', () => {
  const option: PlanOptionDto = {
    kind: 'IncreaseBudget',
    startAtUtc: '2099-05-20T01:00:00+00:00',
    availableMinutes: 480,
    mandatoryPoiIds: [SAFARI.id],
    allowShorterVisits: false,
    budgetVnd: 650000,
    endAtUtc: '2099-05-20T09:00:00+00:00',
    droppedPoiIds: [],
  };

  it('offers the amount the server suggests and hides the other day', () => {
    const raise = vi.fn();
    render(
      <InfeasibleScheduleDialog
        message="Vượt ngân sách."
        feasibility={{ feasible: false, requiredMinutes: null, blockedPlaces: [], options: [option] }}
        selectedMandatoryPois={[SAFARI]}
        tomorrowWindowLabel="08:00 – 16:00"
        isNextDayOfSelected
        onDropPois={vi.fn()}
        onScheduleTomorrow={vi.fn()}
        onStartEarlier={vi.fn()}
        onRaiseBudget={raise}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('infeasible-tomorrow-button')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tăng ngân sách lên 650\.000đ/ }));
    expect(raise).toHaveBeenCalledWith(650000);
  });
});
