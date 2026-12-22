import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateSchedulingRequestForm } from '../components/CreateSchedulingRequestForm';
import * as schedulingApi from '../services/schedulingApi';
import * as placeSearchApi from '../services/placeSearchApi';
import * as preferencesApi from '@/features/account/preferences/travelPreferencesApi';
import * as stayApi from '@/features/stays/stayApi';
import {
  TRIPMATE_TIME_ZONE,
  getVietnamCalendarDate,
  getVietnamTomorrowDateString,
  buildVietnamStartAtIso,
  isFutureVietnamStartAt,
} from '../types/schedulingTypes';
import { takeExplanationPending } from '../utils/explanationRefresh';

const CHAM_MUSEUM = {
  id: 10003,
  name: 'Da Nang Museum of Cham Sculpture',
  categoryName: 'Museum',
  address: '02 September 2 Street, Hai Chau, Da Nang',
  latitude: 16.040393,
  longitude: 108.223058,
};
const MY_KHE = {
  id: 20007,
  name: 'Bãi biển Mỹ Khê',
  categoryName: 'Beach',
  address: null,
  latitude: 16.069967,
  longitude: 108.246066,
};

vi.mock('../services/placeSearchApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/placeSearchApi')>()),
  getBrowserLocation: vi.fn(async () => ({ latitude: 15.9686, longitude: 108.2607 })),
  searchSelectablePois: vi.fn(async () => [CHAM_MUSEUM, MY_KHE]),
  searchSelectablePoisPage: vi.fn(async () => ({ items: [CHAM_MUSEUM, MY_KHE], totalCount: 2, hiddenFavoriteCount: 0 })),
  isAddressSearchAvailable: () => false,
}));

vi.mock('../components/maps/LazyMaps', () => ({
  LazyRadiusMap: ({
    center,
    radiusKm,
  }: {
    center: { latitude: number; longitude: number };
    radiusKm: number;
  }) => <div data-testid="radius-map">{`${center.latitude},${center.longitude}:${radiusKm}`}</div>,
  LazyItineraryMap: () => null,
}));

async function flush() {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

/** Opens a place field, searches and picks the place with the given name. */
async function pickPlace(fieldName: RegExp, placeName: string) {
  fireEvent.click(screen.getByRole('button', { name: fieldName }));
  const dialog = screen.getByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tìm' }));
  await flush();
  fireEvent.click(within(dialog).getByRole('button', { name: new RegExp(placeName) }));
  await flush();
}

/** Sets both start and end time on the form directly. */
function setTimeRange(startTime: string, endTime: string) {
  fireEvent.change(screen.getByLabelText(/Giờ xuất phát/i), { target: { value: startTime } });
  fireEvent.change(screen.getByLabelText(/Giờ kết thúc/i), { target: { value: endTime } });
}

/** Opens the collapsible optional preferences section when collapsed. */
function openOptionalSection() {
  const toggle = screen.getByRole('button', { name: /3\. Tùy chọn thêm/i });
  if (toggle.getAttribute('aria-expanded') !== 'true') {
    fireEvent.click(toggle);
  }
}

/** Start from the current location and explore around the Cham museum. */
async function chooseStartAndArea() {
  fireEvent.click(screen.getByRole('button', { name: /Dùng vị trí hiện tại/ }));
  await flush();
  await pickPlace(/^Khu vực khám phá:/, CHAM_MUSEUM.name);
}

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));

describe('CreateSchedulingRequestForm (UC-10)', () => {
  const mockSuccessResponse = {
    success: true,
    messageCode: 'MSG30',
    message: 'Khởi tạo lịch trình thành công!',
    data: {
      schedulingRequestId: 10,
      itineraryId: 888,
      title: 'Lịch trình Đà Nẵng',
      status: 'OptimalGenerated',
      totalEstimatedCost: 650000,
      totalDurationMinutes: 480,
      items: [],
    },
  };

  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    localStorage.clear();
  });

  it('renders Split Studio sections and supported transport modes', () => {
    render(<CreateSchedulingRequestForm />);

    expect(screen.getByText(/1\. Hành trình của bạn/i)).toBeDefined();
    expect(screen.getByText(/2\. Thời gian & Phương tiện/i)).toBeDefined();
    expect(screen.getByText(/3\. Tùy chọn thêm/i)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Xe buýt/i })).toBeNull();
    expect(screen.queryByText(/Ngân sách & Sở thích trải nghiệm/i)).toBeNull();
    expect(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i })).toBeDefined();
  });

  /* ------------------------------------------------------------------ */
  /* [P1] StartAt past validation under Asia/Ho_Chi_Minh                */
  /* ------------------------------------------------------------------ */
  describe('[P1] StartAt past validation under Asia/Ho_Chi_Minh', () => {
    describe('Timezone helpers', () => {
      it('builds canonical Vietnam ISO instant with +07:00 offset', () => {
        const iso = buildVietnamStartAtIso('2026-10-01', '19:30');
        expect(iso).toBe('2026-10-01T19:30:00+07:00');
        expect(TRIPMATE_TIME_ZONE).toBe('Asia/Ho_Chi_Minh');
      });

      it('CASE FE-6: correctly evaluates Vietnam calendar date across UTC midnight boundary', () => {
        // UTC 17:30:00 on Sept 30 is 00:30:00 on Oct 01 in Vietnam (UTC+7)
        const boundaryDate = new Date('2026-09-30T17:30:00.000Z');
        expect(getVietnamCalendarDate(boundaryDate)).toBe('2026-10-01');
        expect(getVietnamTomorrowDateString(boundaryDate)).toBe('2026-10-02');
      });

      it('evaluates whether start instant is in the future accurately', () => {
        // Reference time: 2026-10-01 19:30:00 Vietnam time (12:30:00 UTC)
        const refTime = new Date('2026-10-01T12:30:00.000Z');

        // Past time on same day
        expect(isFutureVietnamStartAt('2026-10-01', '18:00', refTime)).toBe(false);

        // Exact equal time on same day
        expect(isFutureVietnamStartAt('2026-10-01', '19:30', refTime)).toBe(false);

        // Future time on same day
        expect(isFutureVietnamStartAt('2026-10-01', '20:00', refTime)).toBe(true);

        // Tomorrow
        expect(isFutureVietnamStartAt('2026-10-02', '08:00', refTime)).toBe(true);

        // Yesterday
        expect(isFutureVietnamStartAt('2026-09-30', '22:00', refTime)).toBe(false);
      });
    });

    it('CASE FE-1: rejects Vietnam today with a past start time and does NOT call backend', async () => {
      // Mock clock: 2026-10-01 19:30:00 Vietnam time (12:30 UTC)
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-01T12:30:00.000Z'));

      const createSpy = vi.spyOn(schedulingApi, 'createSchedulingRequest');

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      // Select today (2026-10-01) and past time (18:00)
      const dateInput = screen.getByLabelText(/Ngày bắt đầu/i);
      fireEvent.change(dateInput, { target: { value: '2026-10-01' } });

      const timeInput = screen.getByLabelText(/Giờ xuất phát/i);
      fireEvent.change(timeInput, { target: { value: '18:00' } });

      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(submitBtn);

      expect(
        screen.getByText(
          /Thời gian bắt đầu phải sau thời điểm hiện tại theo giờ Việt Nam \(Asia\/Ho_Chi_Minh\)\./i,
        ),
      ).toBeDefined();
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('CASE FE-2: rejects Vietnam today with exact current minute / instant', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-01T12:30:00.000Z')); // 19:30 Vietnam

      const createSpy = vi.spyOn(schedulingApi, 'createSchedulingRequest');

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const dateInput = screen.getByLabelText(/Ngày bắt đầu/i);
      fireEvent.change(dateInput, { target: { value: '2026-10-01' } });

      const timeInput = screen.getByLabelText(/Giờ xuất phát/i);
      fireEvent.change(timeInput, { target: { value: '19:30' } });

      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(submitBtn);

      expect(
        screen.getByText(
          /Thời gian bắt đầu phải sau thời điểm hiện tại theo giờ Việt Nam \(Asia\/Ho_Chi_Minh\)\./i,
        ),
      ).toBeDefined();
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('CASE FE-3: allows Vietnam today with future start time', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-01T01:00:00.000Z')); // 08:00 Vietnam time

      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockResolvedValueOnce(mockSuccessResponse);

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const dateInput = screen.getByLabelText(/Ngày bắt đầu/i);
      fireEvent.change(dateInput, { target: { value: '2026-10-01' } });

      // Start at 09:00 (future by 1 hour) and end at 12:00 (3 hours duration)
      setTimeRange('09:00', '12:00');

      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(submitBtn);

      // Fast-forward CSP progression timers (400ms + 500ms + 500ms)
      await vi.advanceTimersByTimeAsync(1500);

      expect(createSpy).toHaveBeenCalledTimes(1);
      const payload = createSpy.mock.calls[0][0];
      expect(payload.startAt).toBe('2026-10-01T09:00:00+07:00');
      expect(payload.timeZoneId).toBe('Asia/Ho_Chi_Minh');
    });

    it('CASE FE-4: rejects previous calendar date', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-01T12:00:00.000Z')); // 2026-10-01 19:00 Vietnam

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const dateInput = screen.getByLabelText(/Ngày bắt đầu/i);
      fireEvent.change(dateInput, { target: { value: '2026-09-30' } });

      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(submitBtn);

      expect(screen.getByText(/Ngày bắt đầu chuyến đi không thể ở trong quá khứ/i)).toBeDefined();
    });

    it('CASE FE-5: allows tomorrow date', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-01T12:00:00.000Z')); // 2026-10-01 19:00 Vietnam

      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockResolvedValueOnce(mockSuccessResponse);

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const dateInput = screen.getByLabelText(/Ngày bắt đầu/i) as HTMLInputElement;
      expect(dateInput.value).toBe('2026-10-02'); // Defaults to Vietnam tomorrow

      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(submitBtn);

      await vi.advanceTimersByTimeAsync(1500);

      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(createSpy.mock.calls[0][0].startAt).toContain('2026-10-02');
    });

    it('CASE FE-6: date input min attribute reflects Vietnam calendar date', () => {
      vi.useFakeTimers();
      // UTC 2026-09-30 17:30 -> Vietnam 2026-10-01 00:30
      vi.setSystemTime(new Date('2026-09-30T17:30:00.000Z'));

      render(<CreateSchedulingRequestForm />);

      const dateInput = screen.getByLabelText(/Ngày bắt đầu/i) as HTMLInputElement;
      expect(dateInput.min).toBe('2026-10-01');
    });

    // ADR-002 (G3): the form used to wait 1.4 s on scripted "CSP" steps before posting. It now posts
    // right after validation, so a start time cannot elapse in between.
    it('CASE FE-7: posts right after validation, with no scripted delay', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-01T12:29:59.000Z'));

      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockResolvedValueOnce(mockSuccessResponse);

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const dateInput = screen.getByLabelText(/Ngày bắt đầu/i);
      fireEvent.change(dateInput, { target: { value: '2026-10-01' } });

      setTimeRange('19:30', '22:30');

      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(submitBtn);

      await vi.advanceTimersByTimeAsync(0);

      expect(createSpy).toHaveBeenCalledTimes(1);
    });

    it('CASE FE-8: sends verified startAt and timeZoneId Asia/Ho_Chi_Minh in payload', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-01T01:00:00.000Z'));

      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockResolvedValueOnce(mockSuccessResponse);

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const dateInput = screen.getByLabelText(/Ngày bắt đầu/i);
      fireEvent.change(dateInput, { target: { value: '2026-10-05' } });

      const timeInput = screen.getByLabelText(/Giờ xuất phát/i);
      fireEvent.change(timeInput, { target: { value: '10:00' } });

      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(submitBtn);

      await vi.advanceTimersByTimeAsync(1500);

      expect(createSpy).toHaveBeenCalledTimes(1);
      const payload = createSpy.mock.calls[0][0];
      expect(payload.startAt).toBe('2026-10-05T10:00:00+07:00');
      expect(payload.timeZoneId).toBe('Asia/Ho_Chi_Minh');
    });
  });

  /* ------------------------------------------------------------------ */
  /* [P1-1] Starting location truthfulness tests                        */
  /* ------------------------------------------------------------------ */
  describe('[P1-1] Starting point, area, finish and must-see places (same as mobile)', () => {
    it('has no city presets, starts with nothing chosen, and leaves exploration area unlocked', () => {
      render(<CreateSchedulingRequestForm />);

      expect(screen.queryByLabelText(/Thành phố \/ Điểm đến/i)).toBeNull();
      expect(screen.getByTestId('start-point-label').textContent).toBe('Chưa chọn điểm xuất phát');
      expect(
        (screen.getByRole('button', { name: /^Khu vực khám phá:/ }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });

    it('requires a starting point and an area before generating', async () => {
      const createSpy = vi.spyOn(schedulingApi, 'createSchedulingRequest');
      render(<CreateSchedulingRequestForm />);

      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));

      expect(await screen.findByText('Vui lòng chọn điểm xuất phát.')).toBeDefined();
      expect(screen.getByText('Vui lòng chọn khu vực muốn khám phá.')).toBeDefined();
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('hides "Finish at" while returning to the start and reveals it when toggled off', async () => {
      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      expect(screen.queryByRole('button', { name: /^Điểm kết thúc:/ })).toBeNull();

      fireEvent.click(screen.getByLabelText(/Quay về điểm xuất phát khi kết thúc hành trình/));
      expect(
        (screen.getByRole('button', { name: /^Điểm kết thúc:/ }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });

    it('finds must-see places at any distance, whatever the radius slider says', async () => {
      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();
      fireEvent.change(document.getElementById('radius-slider') as HTMLInputElement, {
        target: { value: '2' },
      });
      openOptionalSection();
      vi.mocked(placeSearchApi.searchSelectablePois).mockClear();

      fireEvent.click(screen.getByRole('button', { name: /Thêm địa điểm muốn ghé/ }));
      const dialog = screen.getByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Tìm' }));
      await flush();

      expect(vi.mocked(placeSearchApi.searchSelectablePois)).toHaveBeenLastCalledWith(
        expect.objectContaining({
          radiusKm: null,
          near: expect.objectContaining({ latitude: CHAM_MUSEUM.latitude }),
        }),
      );
      expect(within(dialog).queryByText(/Tìm trong/)).toBeNull();
      expect(
        within(dialog).getByText('Không giới hạn khoảng cách · số km tính từ khu vực khám phá'),
      ).toBeDefined();
    });

    it('says the radius only limits suggested places, not the ones the traveler picks', () => {
      render(<CreateSchedulingRequestForm />);

      const slider = screen.getByLabelText(/Bán kính tìm kiếm điểm tham quan xung quanh/);
      const hint = document.getElementById(slider.getAttribute('aria-describedby') ?? '');
      expect(hint?.textContent).toBe(
        'Chỉ áp dụng cho điểm TripMate tự gợi ý. Địa điểm bạn tự chọn không bị giới hạn khoảng cách.',
      );
    });

    it('keeps 100 km around the start point for the exploration area picker (QA-12)', async () => {
      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();
      vi.mocked(placeSearchApi.searchSelectablePois).mockClear();

      fireEvent.click(screen.getByRole('button', { name: /^Khu vực khám phá:/ }));
      const dialog = screen.getByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Tìm' }));
      await flush();

      expect(vi.mocked(placeSearchApi.searchSelectablePois)).toHaveBeenLastCalledWith(
        expect.objectContaining({ radiusKm: 100 }),
      );
      expect(within(dialog).getByText('Tìm trong 100 km quanh điểm xuất phát')).toBeDefined();
    });

    it('sends the chosen coordinates, finish POI and must-see places', async () => {
      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockResolvedValueOnce(mockSuccessResponse);
      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      fireEvent.click(screen.getByLabelText(/Quay về điểm xuất phát khi kết thúc hành trình/));
      await pickPlace(/^Điểm kết thúc:/, MY_KHE.name);
      openOptionalSection();
      await pickPlace(/Thêm địa điểm muốn ghé/, MY_KHE.name);

      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1), { timeout: 4000 });

      const payload = createSpy.mock.calls[0][0];
      expect(payload.startLatitude).toBe(15.9686);
      expect(payload.startLongitude).toBe(108.2607);
      expect(payload.explorationLatitude).toBe(CHAM_MUSEUM.latitude);
      expect(payload.explorationLongitude).toBe(CHAM_MUSEUM.longitude);
      expect(payload.returnToStart).toBe(false);
      expect(payload.endPoiId).toBe(MY_KHE.id);
      expect(payload.mandatoryPoiIds).toEqual([CHAM_MUSEUM.id, MY_KHE.id]);
    });

    it('uses a hotel as the origin without adding it to the must-see places', async () => {
      const hotel = { poiId: 352, name: 'Khách sạn Biển Xanh', latitude: 16.05, longitude: 108.23 };
      const lookup = vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce(hotel);
      const create = vi.spyOn(schedulingApi, 'createSchedulingRequest').mockResolvedValueOnce(mockSuccessResponse);
      render(<CreateSchedulingRequestForm stayPoiId={hotel.poiId} />);
      await screen.findByRole('button', { name: /Khách sạn Biển Xanh/ });
      await pickPlace(/Khu vực khám phá:/, CHAM_MUSEUM.name);

      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
      await waitFor(() => expect(create).toHaveBeenCalledTimes(1), { timeout: 4000 });
      expect(lookup).toHaveBeenCalledWith('/stays/352', expect.anything());
      const payload = create.mock.calls[0][0];
      expect(payload.startLatitude).toBe(hotel.latitude);
      expect(payload.startLongitude).toBe(hotel.longitude);
      expect(payload.mandatoryPoiIds).not.toContain(hotel.poiId);
    });

    it('requires a finish place when not returning to the start', async () => {
      const createSpy = vi.spyOn(schedulingApi, 'createSchedulingRequest');
      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      fireEvent.click(screen.getByLabelText(/Quay về điểm xuất phát khi kết thúc hành trình/));
      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));

      expect(
        await screen.findByText('Chọn điểm kết thúc hoặc bật "Quay về điểm xuất phát".'),
      ).toBeDefined();
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('"Đổi" replaces the main place instead of adding a second one', async () => {
      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();
      expect(screen.getByRole('button', { name: `Bỏ ${CHAM_MUSEUM.name}` })).toBeDefined();

      await pickPlace(/^Khu vực khám phá:/, MY_KHE.name);

      expect(
        screen.getByRole('button', { name: new RegExp(`^Khu vực khám phá: ${MY_KHE.name}`) }),
      ).toBeDefined();
      expect(screen.getByRole('button', { name: `Bỏ ${MY_KHE.name}` })).toBeDefined();
      expect(screen.queryByRole('button', { name: `Bỏ ${CHAM_MUSEUM.name}` })).toBeNull();
      expect(screen.getByText('Điểm khám phá chính')).toBeDefined();
    });

    it('"Đổi" to a place already on the list makes it the main one and keeps both', async () => {
      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();
      openOptionalSection();
      await pickPlace(/Thêm địa điểm muốn ghé/, MY_KHE.name);

      await pickPlace(/^Khu vực khám phá:/, MY_KHE.name);

      expect(
        screen.getByRole('button', { name: new RegExp(`^Khu vực khám phá: ${MY_KHE.name}`) }),
      ).toBeDefined();
      expect(screen.getAllByRole('button', { name: `Bỏ ${CHAM_MUSEUM.name}` }).length).toBeGreaterThan(0);
      expect(screen.getByText('2 / 6')).toBeDefined();
    });

    it('clears the starting point and the exploration area with ×', async () => {
      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      fireEvent.click(screen.getByRole('button', { name: 'Bỏ điểm xuất phát' }));
      expect(screen.getByTestId('start-point-label').textContent).toBe('Chưa chọn điểm xuất phát');
      fireEvent.click(screen.getByRole('button', { name: 'Bỏ khu vực khám phá' }));
      expect(screen.queryByRole('button', { name: `Bỏ ${CHAM_MUSEUM.name}` })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Bỏ khu vực khám phá' })).toBeNull();
    });

    it('marks the fields that are missing with a red border', async () => {
      render(<CreateSchedulingRequestForm />);
      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));

      expect(await screen.findByText('Vui lòng chọn điểm xuất phát.')).toBeDefined();
      expect(document.getElementById('start-point-picker')?.className).toContain('border-[#E02D4D]');
      expect(document.getElementById('exploration-picker')?.className).toContain('border-[#E02D4D]');
    });

    it('auto-binds catalog POI chosen for exploration and promotes next POI when primary chip is removed', async () => {
      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();
      openOptionalSection();
      await pickPlace(/Thêm địa điểm muốn ghé/, MY_KHE.name);
      fireEvent.click(screen.getByRole('button', { name: /3\. Tùy chọn thêm/i }));

      // Cham Museum is primary; removing it promotes My Khe as primary
      expect(screen.getAllByText(CHAM_MUSEUM.name).length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText('Điểm khám phá chính')).toBeDefined();

      fireEvent.click(screen.getByRole('button', { name: `Bỏ ${CHAM_MUSEUM.name}` }));
      expect(screen.queryByRole('button', { name: `Bỏ ${CHAM_MUSEUM.name}` })).toBeNull();
      expect(screen.getByText('Điểm khám phá chính')).toBeDefined();
      expect(
        screen.getByRole('button', { name: new RegExp(`^Khu vực khám phá: ${MY_KHE.name}`) }),
      ).toBeDefined();
    });

    it('"Đổi" also works when the list already has 6 places', async () => {
      const favs = [1, 2, 3, 4, 5, 6].map((idx) => ({
        id: 40000 + idx,
        name: `Điểm Yêu Thích ${idx}`,
        categoryName: 'Attraction',
        address: null,
        latitude: 16.05 + idx * 0.01,
        longitude: 108.22,
      }));
      vi.mocked(placeSearchApi.searchSelectablePoisPage).mockResolvedValueOnce({
        items: favs,
        totalCount: favs.length,
        hiddenFavoriteCount: 0,
      });

      render(<CreateSchedulingRequestForm />);
      fireEvent.click(screen.getByRole('button', { name: /Dùng vị trí hiện tại/ }));
      await flush();

      fireEvent.click(screen.getByRole('button', { name: /^Khu vực khám phá:/ }));
      const dialog = screen.getByRole('dialog');
      fireEvent.click(within(dialog).getByRole('tab', { name: /Yêu thích/i }));
      await flush();

      for (const poi of favs) {
        fireEvent.click(within(dialog).getByLabelText(new RegExp(poi.name)));
      }
      fireEvent.click(within(dialog).getByRole('button', { name: 'Chọn (6)' }));
      await flush();

      await pickPlace(/^Khu vực khám phá:/, MY_KHE.name);

      expect(
        screen.getByRole('button', { name: new RegExp(`^Khu vực khám phá: ${MY_KHE.name}`) }),
      ).toBeDefined();
      expect(screen.getByRole('button', { name: `Bỏ ${MY_KHE.name}` })).toBeDefined();
      expect(screen.queryByRole('button', { name: `Bỏ ${favs[0].name}` })).toBeNull();
      expect(screen.getByRole('button', { name: `Bỏ ${favs[5].name}` })).toBeDefined();
    });

    it('keeps distant POIs when radius slider decreases and fills form from Favorites tab', async () => {
      const baNa = {
        id: 30001,
        name: 'Bà Nà Hills',
        categoryName: 'Theme park',
        address: null,
        latitude: 15.9977,
        longitude: 107.9881,
      };
      const hoiAn = {
        id: 30002,
        name: 'Hội An',
        categoryName: 'Heritage',
        address: null,
        latitude: 15.877,
        longitude: 108.3261,
      };
      vi.mocked(placeSearchApi.searchSelectablePoisPage).mockResolvedValueOnce({
        items: [baNa, hoiAn],
        totalCount: 2,
        hiddenFavoriteCount: 1,
      });

      render(<CreateSchedulingRequestForm />);
      fireEvent.click(screen.getByRole('button', { name: /Dùng vị trí hiện tại/ }));
      await flush();

      fireEvent.click(screen.getByRole('button', { name: /^Khu vực khám phá:/ }));
      const dialog = screen.getByRole('dialog');
      fireEvent.click(within(dialog).getByRole('tab', { name: /Yêu thích/i }));
      await flush();

      fireEvent.click(within(dialog).getByLabelText(/Bà Nà Hills/));
      fireEvent.click(within(dialog).getByLabelText(/Hội An/));
      fireEvent.click(within(dialog).getByRole('button', { name: 'Chọn (2)' }));
      await flush();

      expect(screen.getByRole('button', { name: `Bỏ ${baNa.name}` })).toBeDefined();
      expect(screen.getByRole('button', { name: `Bỏ ${hoiAn.name}` })).toBeDefined();

      // Shrink radius slider to 5 km -> Hội An (~28km from start / ~38km from Bà Nà) must NOT be deleted.
      const slider = screen.getByRole('slider');
      fireEvent.change(slider, { target: { value: '5' } });
      expect(screen.getByRole('button', { name: `Bỏ ${hoiAn.name}` })).toBeDefined();
    });

    it('displays travel feasibility soft warning when round-trip travel exceeds 50% of duration', async () => {
      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      // Switch to Walking mode (low speed = 4.5 km/h)
      fireEvent.click(screen.getByRole('button', { name: /Đi bộ/ }));
      // Set time range to 1 hour (08:00 -> 09:00)
      fireEvent.change(screen.getByLabelText(/Giờ kết thúc/i), { target: { value: '09:00' } });
      await flush();

      // Soft warning should appear
      expect(screen.getByRole('alert')).toBeDefined();
      expect(screen.getByText(/Lưu ý về thời gian di chuyển/)).toBeDefined();
      expect(screen.getByText(/Thời gian di chuyển 2 chiều/)).toBeDefined();

      // Submit button is NOT disabled
      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      expect(submitBtn.hasAttribute('disabled')).toBe(false);
    });

    it('shows backend 422 constraint reason without a blocking increase-hours quick fix button', async () => {
      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockRejectedValueOnce({
          status: 422,
          code: 'planning.constraints_infeasible',
          message: 'Địa điểm đã chọn đóng cửa cả ngày.',
        });

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1), { timeout: 4000 });

      expect(await screen.findByText(/Địa điểm đã chọn đóng cửa cả ngày\./)).toBeDefined();
      expect(screen.queryByRole('button', { name: /Tăng thời lượng lên \d+ giờ và thử lại/i })).toBeNull();
    });

    it('opens infeasible dialog on 422 and supports Drop POI or Move to Tomorrow actions', async () => {
      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockRejectedValueOnce({
          status: 422,
          code: 'planning.constraints_infeasible',
          message: 'Một số địa điểm đã đóng cửa.',
        })
        .mockResolvedValueOnce(mockSuccessResponse);
      vi.spyOn(schedulingApi, 'previewSchedulingRequest').mockResolvedValueOnce({
        feasible: false,
        requiredMinutes: null,
        blockedPlaces: [
          {
            poiId: 101,
            poiName: 'Bảo tàng Chăm',
            reason: 'ClosedAtArrival',
            closesAt: '17:00',
          },
        ],
        options: [],
      });

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
      expect(await screen.findByTestId('infeasible-schedule-dialog')).toBeDefined();
      expect(screen.getByText(/Đóng cửa lúc 17:00/)).toBeDefined();

      fireEvent.click(screen.getByTestId('infeasible-tomorrow-button'));
      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(2), { timeout: 4000 });
      expect(createSpy.mock.calls[1][0].startAt).toContain('T08:00:00+07:00');
    });

    it('offers the next day from the time the chosen place opens, not 08:00 (QA-05a)', async () => {
      const NIGHT_MARKET = { ...CHAM_MUSEUM, id: 10009, name: 'Chợ đêm Sơn Trà', todayOpenTime: '17:00:00', todayCloseTime: '23:00:00' };
      const searchPage = vi.mocked(placeSearchApi.searchSelectablePoisPage);
      const search = vi.mocked(placeSearchApi.searchSelectablePois);
      const originalPage = searchPage.getMockImplementation();
      const original = search.getMockImplementation();
      searchPage.mockImplementation(async () => ({ items: [NIGHT_MARKET], totalCount: 1, hiddenFavoriteCount: 0 }));
      search.mockImplementation(async () => [NIGHT_MARKET]);
      try {
        const createSpy = vi
          .spyOn(schedulingApi, 'createSchedulingRequest')
          .mockRejectedValueOnce({
            status: 422,
            code: 'planning.constraints_infeasible',
            message: 'Địa điểm đã đóng cửa.',
          })
          .mockResolvedValueOnce(mockSuccessResponse);
        vi.spyOn(schedulingApi, 'previewSchedulingRequest').mockResolvedValueOnce({
          feasible: false, requiredMinutes: null, blockedPlaces: [], options: [],
        });

        render(<CreateSchedulingRequestForm />);
        fireEvent.click(screen.getByRole('button', { name: /Dùng vị trí hiện tại/ }));
        await flush();
        await pickPlace(/^Khu vực khám phá:/, NIGHT_MARKET.name);

        fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
        expect(await screen.findByTestId('infeasible-schedule-dialog')).toBeDefined();
        expect(screen.getByTestId('infeasible-tomorrow-button').textContent).toMatch(/17:00/);

        fireEvent.click(screen.getByTestId('infeasible-tomorrow-button'));
        await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(2), { timeout: 4000 });
        expect(createSpy.mock.calls[1][0].startAt).toContain('T17:00:00+07:00');
      } finally {
        if (originalPage) searchPage.mockImplementation(originalPage);
        if (original) search.mockImplementation(original);
      }
    });

    it('dropping the only place clears the area and does not create again', async () => {
      const createSpy = vi.spyOn(schedulingApi, 'createSchedulingRequest').mockRejectedValueOnce({
        status: 422,
        code: 'planning.constraints_infeasible',
        message: 'Địa điểm đã đóng cửa.',
      });
      vi.spyOn(schedulingApi, 'previewSchedulingRequest').mockResolvedValueOnce({
        feasible: false, requiredMinutes: null, blockedPlaces: [], options: [],
      });

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();
      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
      fireEvent.click(await screen.findByRole('button', { name: 'Bỏ điểm này' }));

      expect(await screen.findByText(/Hãy chọn khu vực khám phá khác/)).toBeDefined();
      expect(screen.getByRole('button', { name: /^Khu vực khám phá: Chọn khu vực/ })).toBeDefined();
      expect(createSpy).toHaveBeenCalledTimes(1);
    });

    it('shows how long to wait on 429 and counts down on the button', async () => {
      vi.spyOn(schedulingApi, 'createSchedulingRequest').mockRejectedValueOnce({
        status: 429,
        code: 'planning.generation_cooldown',
        message: 'Bạn vừa tạo lịch trình liên tiếp. Vui lòng chờ 12 giây rồi thử lại.',
        retryAfterSeconds: 12,
      });

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();
      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));

      expect(await screen.findByText(/Vui lòng chờ 12 giây/)).toBeDefined();
      expect(screen.getByRole('button', { name: /Thử lại sau \d+ giây/ }).hasAttribute('disabled')).toBe(true);
    });

    it('asks before creating a plan that is back hours late, and creates it when the traveler insists', async () => {
      const createSpy = vi.spyOn(schedulingApi, 'createSchedulingRequest').mockResolvedValue(mockSuccessResponse);
      const previewSpy = vi.spyOn(schedulingApi, 'previewSchedulingRequest').mockResolvedValue({
        feasible: false, requiredMinutes: 600, blockedPlaces: [], options: [],
      });

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();
      setTimeRange('08:00', '10:00');
      fireEvent.click(screen.getByRole('button', { name: /^Đi bộ/ }));
      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));

      expect(await screen.findByText('Lịch này sẽ về trễ khoảng 8 giờ')).toBeDefined();
      expect(createSpy).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Vẫn tạo lịch' }));

      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
      expect(previewSpy).toHaveBeenCalledTimes(1);
      expect(createSpy.mock.calls[0][0].transportMode).toBe('Walking');
    });

    it('switches to a motorbike from the late question', async () => {
      const createSpy = vi.spyOn(schedulingApi, 'createSchedulingRequest').mockResolvedValue(mockSuccessResponse);
      vi.spyOn(schedulingApi, 'previewSchedulingRequest').mockResolvedValue({
        feasible: false, requiredMinutes: 600, blockedPlaces: [], options: [],
      });

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();
      setTimeRange('08:00', '12:00');
      fireEvent.click(screen.getByRole('button', { name: /^Đi bộ/ }));
      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
      fireEvent.click(await screen.findByRole('button', { name: /Đổi sang xe máy/ }));

      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
      expect(createSpy.mock.calls[0][0].transportMode).toBe('Motorbike');
    });

    it('does not ask the server first for a comfortable plan', async () => {
      vi.spyOn(schedulingApi, 'createSchedulingRequest').mockResolvedValue(mockSuccessResponse);
      const previewSpy = vi.spyOn(schedulingApi, 'previewSchedulingRequest');

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();
      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));

      await waitFor(() => expect(schedulingApi.createSchedulingRequest).toHaveBeenCalledTimes(1));
      expect(previewSpy).not.toHaveBeenCalled();
    });

    it('opens generated draft normally when backend returns 201 for an over-time plan', async () => {
      const onSuccess = vi.fn();
      const draftResponse = {
        ...mockSuccessResponse,
        data: { ...mockSuccessResponse.data, status: 'Draft', itineraryId: 999 },
      };
      vi.spyOn(schedulingApi, 'createSchedulingRequest').mockResolvedValueOnce(draftResponse);

      render(<CreateSchedulingRequestForm onSuccess={onSuccess} />);
      await chooseStartAndArea();

      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
      await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(draftResponse.data), { timeout: 4000 });
      expect(screen.queryByRole('button', { name: /Tăng thời lượng lên \d+ giờ/i })).toBeNull();
    });

    it('sends a search radius up to 100 km without applying it to the must-see search', async () => {
      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockResolvedValueOnce(mockSuccessResponse);
      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const slider = screen.getByLabelText(/Bán kính tìm kiếm điểm tham quan xung quanh/);
      expect(slider.getAttribute('max')).toBe('100');
      fireEvent.change(slider, { target: { value: '100' } });
      expect(screen.getByText('100 km')).toBeDefined();

      openOptionalSection();
      await pickPlace(/Thêm địa điểm muốn ghé/, MY_KHE.name);
      expect(vi.mocked(placeSearchApi.searchSelectablePois)).toHaveBeenLastCalledWith(
        expect.objectContaining({
          near: expect.objectContaining({ latitude: CHAM_MUSEUM.latitude, longitude: CHAM_MUSEUM.longitude }),
          radiusKm: null,
        }),
      );

      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1), { timeout: 4000 });
      expect(createSpy.mock.calls[0][0].searchRadiusKm).toBe(100);
    });

    it('defaults lunchBreak toggle to off and sends lunchBreak=true when enabled', async () => {
      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockResolvedValue(mockSuccessResponse);

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const lunchToggle = screen.getByRole('checkbox', { name: /Nghỉ trưa 45 phút/i }) as HTMLInputElement;
      expect(lunchToggle.checked).toBe(false);

      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1), { timeout: 4000 });
      expect(createSpy.mock.calls[0][0].lunchBreak).toBe(false);

      fireEvent.click(lunchToggle);
      expect(lunchToggle.checked).toBe(true);

      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(2), { timeout: 4000 });
      expect(createSpy.mock.calls[1][0].lunchBreak).toBe(true);
    });

    it('warns only when the radius is wider than 30 km (Review 2, D9)', () => {
      render(<CreateSchedulingRequestForm />);

      const slider = screen.getByLabelText(/Bán kính tìm kiếm điểm tham quan xung quanh/);
      expect((slider as HTMLInputElement).value).toBe('10');
      expect(screen.queryByText(/khá rộng/)).toBeNull();

      fireEvent.change(slider, { target: { value: '30' } });
      expect(screen.queryByText(/khá rộng/)).toBeNull();

      fireEvent.change(slider, { target: { value: '45' } });
      expect(screen.getByText(/Bán kính 45 km khá rộng/)).toBeDefined();
    });

    it('draws the exploration radius on a map that follows the slider when Mapbox is configured (D9)', async () => {
      vi.stubEnv('NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN', 'pk.test');
      try {
        render(<CreateSchedulingRequestForm />);
        expect(screen.queryByTestId('radius-map')).toBeNull();

        await chooseStartAndArea();
        expect(screen.getByTestId('radius-map').textContent).toBe(
          `${CHAM_MUSEUM.latitude},${CHAM_MUSEUM.longitude}:10`,
        );

        fireEvent.change(screen.getByLabelText(/Bán kính tìm kiếm điểm tham quan xung quanh/), {
          target: { value: '25' },
        });
        expect(screen.getByTestId('radius-map').textContent).toBe(
          `${CHAM_MUSEUM.latitude},${CHAM_MUSEUM.longitude}:25`,
        );
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it('shows no radius map without a Mapbox token', async () => {
      vi.stubEnv('NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN', '');
      try {
        render(<CreateSchedulingRequestForm />);
        await chooseStartAndArea();
        expect(screen.queryByTestId('radius-map')).toBeNull();
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it('allows restaurants in both the area picker and the must-see picker (Food Tour support)', async () => {
      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();
      expect(vi.mocked(placeSearchApi.searchSelectablePois)).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ excludeFoodAndDrink: true }),
      );

      openOptionalSection();
      await pickPlace(/Thêm địa điểm muốn ghé/, MY_KHE.name);
      expect(vi.mocked(placeSearchApi.searchSelectablePois)).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ excludeFoodAndDrink: true }),
      );
    });
  });

  /* ------------------------------------------------------------------ */
  /* [P1-2] Interests preference claim & payload truthfulness          */
  /* ------------------------------------------------------------------ */
  describe('[P1-2] Interests preference claim & payload truthfulness', () => {
    it('does NOT render editable experience interest tags or controls', () => {
      render(<CreateSchedulingRequestForm />);

      expect(screen.queryByText(/Sở thích & Chủ đề tham quan/i)).toBeNull();
      expect(screen.queryByRole('button', { name: /Ẩm thực/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Thiên nhiên/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Văn hóa & Lịch sử/i })).toBeNull();
    });

    it('pre-fills only supported transport from the saved server preferences', async () => {
      vi.spyOn(preferencesApi, 'getTravelPreferences').mockResolvedValueOnce({
        ok: true,
        data: {
          interests: [],
          preferredTransportMode: 'Car',
          travelPace: 'Relaxed',
          riskTolerance: null,
          foodPreferences: [],
          updatedAtUtc: null,
        },
      });

      render(<CreateSchedulingRequestForm />);

      expect(
        await screen.findByText(/TripMate đã tự động điền phương tiện từ sở thích du lịch đã lưu của bạn/i),
      ).toBeDefined();
      expect(screen.getByRole('button', { name: /Ô tô/i }).className).toContain('border-[#103B39]');
      expect((screen.getByLabelText(/Giờ xuất phát/i) as HTMLInputElement).value).toBe('08:00');
      expect((screen.getByLabelText(/Giờ kết thúc/i) as HTMLInputElement).value).toBe('16:00');
      expect(screen.queryByText(/sở thích trải nghiệm/i)).toBeNull();
    });

    it('does NOT include any invented interest fields in backend payload', async () => {
      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockResolvedValueOnce(mockSuccessResponse);

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(submitBtn);

      await waitFor(
        () => {
          expect(createSpy).toHaveBeenCalledTimes(1);
        },
        { timeout: 4000 },
      );

      const submittedPayload = createSpy.mock.calls[0][0];
      expect(submittedPayload).not.toHaveProperty('interests');
      expect(submittedPayload).not.toHaveProperty('interestTags');
      expect(submittedPayload).not.toHaveProperty('interestIds');
      expect(submittedPayload).not.toHaveProperty('preferenceTags');
    });

    it('does not read preferences from browser storage', () => {
      const getItem = vi.spyOn(Storage.prototype, 'getItem');
      vi.spyOn(preferencesApi, 'getTravelPreferences').mockResolvedValueOnce({ ok: false, kind: 'sessionExpired' });

      render(<CreateSchedulingRequestForm userId={789} />);

      expect(getItem).not.toHaveBeenCalledWith(expect.stringContaining('tripmate_travel_preferences'));
    });
  });

  /* ------------------------------------------------------------------ */
  /* [P1-3] Idempotency retry lifecycle tests                          */
  /* ------------------------------------------------------------------ */
  describe('[P1-3] Idempotency-Key retry semantics', () => {
    it('CASE A & B (FE-9): generates K1 on first submit and reuses exact same K1 across retries on network failure', async () => {
      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockRejectedValueOnce(new Error('Network disconnected'))
        .mockResolvedValueOnce(mockSuccessResponse);

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });

      // First submit -> fails with network error
      fireEvent.click(submitBtn);

      await waitFor(
        () => {
          expect(createSpy).toHaveBeenCalledTimes(1);
          expect(screen.getByText(/Không thể tạo lịch trình tối ưu/i)).toBeDefined();
        },
        { timeout: 4000 },
      );

      const firstKey = createSpy.mock.calls[0][1]?.idempotencyKey;
      expect(firstKey).toBeTruthy();

      // Re-query button after submission state reset and retry
      const retryBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(retryBtn);

      await waitFor(
        () => {
          expect(createSpy).toHaveBeenCalledTimes(2);
        },
        { timeout: 4000 },
      );

      const secondKey = createSpy.mock.calls[1][1]?.idempotencyKey;
      expect(secondKey).toBe(firstKey);
    }, 10000);

    it('CASE C: reuses exact same key K1 when retrying after a 500 server error', async () => {
      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockRejectedValueOnce({ status: 500, message: 'Internal Server Error' })
        .mockResolvedValueOnce(mockSuccessResponse);

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });

      // First attempt
      fireEvent.click(submitBtn);

      await waitFor(
        () => {
          expect(createSpy).toHaveBeenCalledTimes(1);
          expect(screen.getByText(/Internal Server Error/i)).toBeDefined();
        },
        { timeout: 4000 },
      );

      const firstKey = createSpy.mock.calls[0][1]?.idempotencyKey;

      // Re-query button after error state reset and retry
      const retryBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(retryBtn);

      await waitFor(
        () => {
          expect(createSpy).toHaveBeenCalledTimes(2);
        },
        { timeout: 4000 },
      );

      const retryKey = createSpy.mock.calls[1][1]?.idempotencyKey;
      expect(retryKey).toBe(firstKey);
    }, 10000);

    it('CASE D & E (FE-10): generates a new key K2 != K1 when user materially changes payload after failure', async () => {
      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce(mockSuccessResponse);

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });

      // First submit
      fireEvent.click(submitBtn);

      await waitFor(
        () => {
          expect(createSpy).toHaveBeenCalledTimes(1);
        },
        { timeout: 4000 },
      );

      const key1 = createSpy.mock.calls[0][1]?.idempotencyKey;

      // User changes budget materially
      openOptionalSection();
      const budgetInput = screen.getByLabelText(/Ngân sách dự kiến/i);
      fireEvent.change(budgetInput, { target: { value: '1500000' } });

      // Re-query submit button and submit updated payload
      const secondSubmitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(secondSubmitBtn);

      await waitFor(
        () => {
          expect(createSpy).toHaveBeenCalledTimes(2);
        },
        { timeout: 4000 },
      );

      const key2 = createSpy.mock.calls[1][1]?.idempotencyKey;
      expect(key2).toBeTruthy();
      expect(key2).not.toBe(key1);
    }, 10000);

    it('CASE F: generates a new key when transport mode is changed', async () => {
      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockRejectedValueOnce(new Error('Failed'))
        .mockResolvedValueOnce(mockSuccessResponse);

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(submitBtn);

      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1), { timeout: 4000 });
      await screen.findByText(/Không thể tạo lịch trình tối ưu/i);
      const key1 = createSpy.mock.calls[0][1]?.idempotencyKey;

      // Change transport to Car
      const carBtn = screen.getByRole('button', { name: /Ô tô \/ Taxi/i });
      fireEvent.click(carBtn);

      const retryBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(retryBtn);
      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(2), { timeout: 4000 });
      const key2 = createSpy.mock.calls[1][1]?.idempotencyKey;

      expect(key2).not.toBe(key1);
    }, 10000);

    it('CASE G: generates a new key when the exploration area is changed', async () => {
      const createSpy = vi
        .spyOn(schedulingApi, 'createSchedulingRequest')
        .mockRejectedValueOnce(new Error('Failed'))
        .mockResolvedValueOnce(mockSuccessResponse);

      render(<CreateSchedulingRequestForm />);
      await chooseStartAndArea();

      const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(submitBtn);

      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1), { timeout: 4000 });
      await screen.findByText(/Không thể tạo lịch trình tối ưu/i);
      const key1 = createSpy.mock.calls[0][1]?.idempotencyKey;

      // Explore around another place
      await pickPlace(/^Khu vực khám phá:/, MY_KHE.name);

      const retryBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
      fireEvent.click(retryBtn);
      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(2), { timeout: 4000 });
      const key2 = createSpy.mock.calls[1][1]?.idempotencyKey;

      expect(key2).not.toBe(key1);
    }, 10000);
  });

  /* ------------------------------------------------------------------ */
  /* Standard Form Validation & Submission Tests                        */
  /* ------------------------------------------------------------------ */
  it('computes live duration from start and end time', () => {
    render(<CreateSchedulingRequestForm />);

    setTimeRange('09:00', '12:15');

    expect(screen.getByText('3 giờ 15 phút')).toBeDefined();
    expect(screen.getByText(/09:00 → 12:15 · cùng ngày/i)).toBeDefined();
  });

  it('allows an overnight trip up to 16 hours when end time wraps past midnight', () => {
    render(<CreateSchedulingRequestForm />);

    setTimeRange('20:00', '12:00');

    expect(screen.getByText('16 giờ')).toBeDefined();
    expect(screen.getByText(/20:00 → 12:00 · sang ngày/i)).toBeDefined();
    expect(screen.queryByText('Lịch trình tối đa 16 giờ trong một ngày.')).toBeNull();
  });

  it('keeps end time valid by auto-shifting when start time moves past current end window', () => {
    render(<CreateSchedulingRequestForm />);

    // Default is 08:00 -> 16:00 (8h). Moving start to 19:30 makes 19:30 -> 16:00 = 20h30 (>16h),
    // so end time shifts forward by 8h to 03:30 instead of flashing a spurious error.
    fireEvent.change(screen.getByLabelText(/Giờ xuất phát/i), { target: { value: '19:30' } });

    expect((screen.getByLabelText(/Giờ kết thúc/i) as HTMLInputElement).value).toBe('03:30');
    expect(screen.getByText('8 giờ')).toBeDefined();
  });

  it('offers session presets and no multi-day preset', () => {
    render(<CreateSchedulingRequestForm />);

    expect(screen.getByRole('button', { name: /^Sáng\s+08:00–12:00/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /^Chiều\s+13:30–17:30/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /^Cả ngày\s+08:00–17:00/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /^Tối\s+17:30–21:30/i })).toBeDefined();
    expect(screen.queryByRole('button', { name: '2 ngày' })).toBeNull();
    expect(screen.queryByRole('button', { name: '3 ngày' })).toBeNull();
  });

  it.each([
    ['08:00', '08:45', 'Thời lượng tối thiểu là 1 giờ.'],
    ['08:00', '00:01', 'Lịch trình tối đa 16 giờ trong một ngày.'],
    ['08:00', '25:00', 'Nhập giờ kết thúc hợp lệ (HH:mm, VD: 16:00).'],
  ])('rejects range %s -> %s', (start, end, message) => {
    render(<CreateSchedulingRequestForm />);

    setTimeRange(start, end);

    expect(screen.getAllByText(message).length).toBeGreaterThan(0);
  });

  it('shows error if budget is zero or negative', async () => {
    render(<CreateSchedulingRequestForm />);
    await chooseStartAndArea();

    openOptionalSection();
    const budgetInput = screen.getByLabelText(/Ngân sách dự kiến/i);
    fireEvent.change(budgetInput, { target: { value: '-50000' } });

    const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Ngân sách dự kiến phải lớn hơn 0 VNĐ/i)).toBeDefined();
    });
  });

  it.each([
    ['100.5', /phải là số nguyên VNĐ/i],
    ['9999999999999', /tối đa 9\.999\.999\.999 VNĐ/i],
  ])('shows an inline budget error for %s before submitting (QA-09)', async (value, message) => {
    render(<CreateSchedulingRequestForm />);
    await chooseStartAndArea();

    openOptionalSection();
    fireEvent.change(screen.getByLabelText(/Ngân sách dự kiến/i), { target: { value } });

    expect(screen.getByText(message)).toBeDefined();
    // An invalid amount is not echoed in the summary chips.
    expect(screen.queryByText(/Ngân sách 9\.999/)).toBeNull();
  });

  it('scrolls to and focuses the first invalid field after validation fails', async () => {
    const scrollIntoView = vi.fn();
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });

    try {
      render(<CreateSchedulingRequestForm />);
      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));

      await waitFor(() => {
        expect(screen.getByText(/Vui lòng chọn điểm xuất phát/i)).toBeDefined();
        expect(document.activeElement).toBe(screen.getByText('Chọn điểm xuất phát').closest('button'));
        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
      });
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
        configurable: true,
        value: originalScrollIntoView,
      });
    }
  });

  it('moves focus to the error feedback when itinerary creation fails', async () => {
    vi.spyOn(schedulingApi, 'createSchedulingRequest').mockRejectedValueOnce({
      status: 500,
      message: 'Internal Server Error',
    });

    render(<CreateSchedulingRequestForm />);
    await chooseStartAndArea();
    fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));

    await waitFor(
      () => {
        expect(screen.getByText('Internal Server Error')).toBeDefined();
        expect(document.activeElement).toBe(document.getElementById('scheduling-feedback'));
      },
      { timeout: 4000 },
    );
  });

  it('submits form and calls onSuccess when API responds successfully', async () => {
    vi.spyOn(schedulingApi, 'createSchedulingRequest').mockResolvedValueOnce(mockSuccessResponse);
    const onSuccessMock = vi.fn();

    render(<CreateSchedulingRequestForm onSuccess={onSuccessMock} />);
    await chooseStartAndArea();

    const submitBtn = screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i });
    fireEvent.click(submitBtn);

    // ADR-002 (G3): no scripted progress steps before the request; the heading says what really runs.
    await waitFor(() => {
      expect(screen.getByText(/Đang tối ưu lịch trình cho bạn/i)).toBeDefined();
    });
    expect(screen.queryByText(/Chạy thuật toán thỏa mãn ràng buộc CSP/i)).toBeNull();
    expect(screen.queryByText(/Tính toán ma trận thời gian/i)).toBeNull();

    await waitFor(
      () => {
        expect(onSuccessMock).toHaveBeenCalledWith(mockSuccessResponse.data);
      },
      { timeout: 4000 },
    );
  });

  it('updates startAt and availableMinutes in BE payload when session preset chips are clicked', async () => {
    const createSpy = vi
      .spyOn(schedulingApi, 'createSchedulingRequest')
      .mockResolvedValue(mockSuccessResponse);

    render(<CreateSchedulingRequestForm />);
    await chooseStartAndArea();

    fireEvent.click(screen.getByRole('button', { name: /Sáng/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1), { timeout: 4000 });
    expect(createSpy.mock.calls[0][0].availableMinutes).toBe(240);
    expect(createSpy.mock.calls[0][0].startAt).toContain('T08:00:00+07:00');

    fireEvent.click(screen.getByRole('button', { name: /Cả ngày/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(2), { timeout: 4000 });
    expect(createSpy.mock.calls[1][0].availableMinutes).toBe(540);
    expect(createSpy.mock.calls[1][0].startAt).toContain('T08:00:00+07:00');
  });

  it('opens PlacePickerDialog pre-filled and searching when a quick destination chip is clicked', async () => {
    render(<CreateSchedulingRequestForm />);

    fireEvent.click(screen.getByRole('button', { name: 'Sơn Trà' }));
    const dialog = await screen.findByRole('dialog');
    const searchInput = within(dialog).getByRole('searchbox') as HTMLInputElement;

    expect(searchInput.value).toBe('Sơn Trà');
    await waitFor(() => {
      expect(vi.mocked(placeSearchApi.searchSelectablePois)).toHaveBeenCalledWith(
        // DN-01: the places' hours are those of the trip day, tomorrow by default.
        expect.objectContaining({ query: 'Sơn Trà', visitDate: getVietnamTomorrowDateString() }),
      );
    });
  });

  it('automatically opens optional preferences and shows validation error when an invalid budget is submitted while collapsed', async () => {
    render(<CreateSchedulingRequestForm />);
    await chooseStartAndArea();

    openOptionalSection();
    fireEvent.change(screen.getByLabelText(/Ngân sách dự kiến/i), { target: { value: '0' } });
    // Collapse section before submitting
    fireEvent.click(screen.getByRole('button', { name: /3\. Tùy chọn thêm/i }));
    expect(screen.queryByLabelText(/Ngân sách dự kiến/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));

    expect(await screen.findByText(/Ngân sách dự kiến phải lớn hơn 0 VNĐ/i)).toBeDefined();
    expect(screen.getByLabelText(/Ngân sách dự kiến/i)).toBeDefined();
  });

  it('allows changing departure and end time via inline time input popovers and sends updated startAt & availableMinutes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-01T01:00:00.000Z'));

    const createSpy = vi
      .spyOn(schedulingApi, 'createSchedulingRequest')
      .mockResolvedValueOnce(mockSuccessResponse);

    render(<CreateSchedulingRequestForm />);
    await chooseStartAndArea();

    expect(screen.queryByRole('button', { name: 'Chọn giờ' })).toBeNull();

    fireEvent.click(screen.getByLabelText(/Giờ xuất phát/i));
    const popover = screen.getByRole('region', { name: 'Bảng chọn giờ' });
    fireEvent.click(within(popover).getByRole('button', { name: '09:00' }));

    expect((screen.getByLabelText(/Giờ xuất phát/i) as HTMLInputElement).value).toBe('09:00');
    expect((screen.getByLabelText(/Giờ kết thúc/i) as HTMLInputElement).value).toBe('16:00');

    fireEvent.click(screen.getByLabelText(/Giờ xuất phát/i));
    const reopenedPopover = screen.getByRole('region', { name: 'Bảng chọn giờ' });
    fireEvent.change(within(reopenedPopover).getByLabelText('Chọn giờ'), { target: { value: '10' } });
    fireEvent.change(within(reopenedPopover).getByLabelText('Chọn phút'), { target: { value: '30' } });

    expect((screen.getByLabelText(/Giờ xuất phát/i) as HTMLInputElement).value).toBe('10:30');

    fireEvent.click(screen.getByLabelText(/Giờ kết thúc/i));
    const endPopover = screen.getByRole('region', { name: 'Bảng chọn giờ kết thúc' });
    fireEvent.click(within(endPopover).getByRole('button', { name: '18:00' }));
    expect((screen.getByLabelText(/Giờ kết thúc/i) as HTMLInputElement).value).toBe('18:00');

    fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
    await vi.advanceTimersByTimeAsync(0);

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy.mock.calls[0][0].startAt).toBe('2026-10-02T10:30:00+07:00');
    expect(createSpy.mock.calls[0][0].availableMinutes).toBe(450);
  });
});

describe('CreateSchedulingRequestForm pending explanation handoff (UC-10)', () => {
  const baseResponse = {
    success: true,
    messageCode: 'MSG30',
    message: 'Khởi tạo lịch trình thành công!',
    data: {
      schedulingRequestId: 11,
      itineraryId: 889,
      title: 'Lịch trình Đà Nẵng',
      status: 'OptimalGenerated',
      totalEstimatedCost: 650000,
      totalDurationMinutes: 480,
      items: [],
    },
  };

  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
  });

  async function submitWith(data: typeof baseResponse.data & { explanationPending?: boolean }) {
    vi.spyOn(schedulingApi, 'createSchedulingRequest').mockResolvedValueOnce({ ...baseResponse, data });
    const onSuccess = vi.fn();
    render(<CreateSchedulingRequestForm onSuccess={onSuccess} />);
    await chooseStartAndArea();
    fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled(), { timeout: 4000 });
  }

  it('registers the itinerary for a later refresh when the backend says the AI explanation is pending', async () => {
    await submitWith({ ...baseResponse.data, itineraryId: 889, explanationPending: true });

    const handoff = takeExplanationPending(889);

    expect(handoff).not.toBeNull();
    expect(handoff!.itineraryId).toBe(889);
  });

  it('registers nothing when the explanation is not pending', async () => {
    await submitWith({ ...baseResponse.data, itineraryId: 890, explanationPending: false });

    expect(takeExplanationPending(890)).toBeNull();
  });

  it('sends trimmed startLocationName capped at 200 chars from startPoint label', async () => {
    const createSpy = vi
      .spyOn(schedulingApi, 'createSchedulingRequest')
      .mockResolvedValueOnce(baseResponse)
      .mockResolvedValueOnce(baseResponse);

    render(<CreateSchedulingRequestForm />);
    await pickPlace(/Chọn điểm xuất phát/i, CHAM_MUSEUM.name);
    await pickPlace(/^Khu vực khám phá:/, MY_KHE.name);
    fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    expect(createSpy.mock.calls[0][0].startLocationName).toBe(CHAM_MUSEUM.name);

    cleanup();
    const longName = `  ${'A'.repeat(230)}  `;
    vi.mocked(placeSearchApi.searchSelectablePois).mockResolvedValue([
      { ...CHAM_MUSEUM, name: longName },
      MY_KHE,
    ]);
    try {
      render(<CreateSchedulingRequestForm />);
      await pickPlace(/Chọn điểm xuất phát/i, 'AAAAA');
      await pickPlace(/^Khu vực khám phá:/, MY_KHE.name);
      fireEvent.click(screen.getByRole('button', { name: /Tạo lịch trình tối ưu/i }));
      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(2));
      expect(createSpy.mock.calls[1][0].startLocationName).toBe('A'.repeat(200));
    } finally {
      vi.mocked(placeSearchApi.searchSelectablePois).mockResolvedValue([CHAM_MUSEUM, MY_KHE]);
    }
  });
});

describe('CreateSchedulingRequestForm — end-point search hint (QA-08)', () => {
  const END_HINT =
    'Điểm kết thúc cần là địa điểm có trong TripMate. Địa chỉ tự do hiện chỉ hỗ trợ ở Điểm xuất phát.';

  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.mocked(placeSearchApi.searchSelectablePois).mockResolvedValue([CHAM_MUSEUM, MY_KHE]);
  });

  async function searchWithNoResult(dialog: HTMLElement) {
    vi.mocked(placeSearchApi.searchSelectablePois).mockResolvedValue([]);
    fireEvent.change(within(dialog).getByRole('searchbox'), {
      target: { value: 'Sân bay Quốc tế Đà Nẵng' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tìm' }));
    await flush();
  }

  it('shows the hint in the end-point picker after a search with no result', async () => {
    render(<CreateSchedulingRequestForm />);
    await chooseStartAndArea();
    fireEvent.click(screen.getByLabelText(/Quay về điểm xuất phát khi kết thúc hành trình/));

    fireEvent.click(screen.getByRole('button', { name: /^Điểm kết thúc:/ }));
    const dialog = screen.getByRole('dialog');
    await searchWithNoResult(dialog);

    expect(within(dialog).getByText(END_HINT)).toBeDefined();
  });

  it('does not show the hint in the start-point picker', async () => {
    render(<CreateSchedulingRequestForm />);

    fireEvent.click(screen.getByRole('button', { name: /Chọn điểm xuất phát/i }));
    const dialog = screen.getByRole('dialog');
    await searchWithNoResult(dialog);

    expect(within(dialog).queryByText(END_HINT)).toBeNull();
  });
});
