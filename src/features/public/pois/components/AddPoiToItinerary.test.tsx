import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AddPoiToItinerary } from './AddPoiToItinerary';
import * as schedulingApi from '@/features/scheduling/services/schedulingApi';

type ItinerarySummaryItem = Awaited<ReturnType<typeof schedulingApi.listMyItineraries>>['items'][number];
type ItineraryDetailResult = Awaited<ReturnType<typeof schedulingApi.getItineraryById>>;

function summary(overrides: Partial<ItinerarySummaryItem> = {}): ItinerarySummaryItem {
  return {
    itineraryId: 1,
    schedulingRequestId: 1,
    title: 'Chuyến đi',
    version: 1,
    status: 'Draft',
    validFrom: null,
    validTo: null,
    canManage: true,
    stopCount: 0,
    openNavigationSessionId: null,
    ...overrides,
  };
}

describe('AddPoiToItinerary (P1-TM58-1: block finished/cancelled itineraries)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('excludes Completed and Cancelled itineraries from the selectable list', async () => {
    vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValue({
      items: [
        summary({ itineraryId: 1, title: 'Đang lên kế hoạch', status: 'Active' }),
        summary({ itineraryId: 2, title: 'Đã hoàn thành', status: 'Completed' }),
        summary({ itineraryId: 3, title: 'Đã hủy', status: 'Cancelled' }),
      ],
      page: 1, pageSize: 20, totalCount: 3,
    });

    render(<AddPoiToItinerary poiId={42} />);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm vào lịch trình' }));

    expect(await screen.findByRole('option', { name: 'Đang lên kế hoạch' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'Đã hoàn thành' })).toBeNull();
    expect(screen.queryByRole('option', { name: 'Đã hủy' })).toBeNull();
  });

  it('blocks saving when the detail re-check reveals a Completed itinerary and does not call updateItineraryStops', async () => {
    vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValue({
      items: [summary({ itineraryId: 5, title: 'Chuyến đi' })],
      page: 1, pageSize: 20, totalCount: 1,
    });
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValue({
      itineraryId: 5, schedulingRequestId: 1, canManage: true, isNavigationInProgress: false,
      status: 'Completed', items: [],
    } as unknown as ItineraryDetailResult);
    const save = vi.spyOn(schedulingApi, 'updateItineraryStops');

    render(<AddPoiToItinerary poiId={42} />);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm vào lịch trình' }));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Chọn lịch trình' }), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu địa điểm' }));

    expect(await screen.findByText('Lịch trình này hiện không thể chỉnh sửa.')).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  it('still allows saving an Active, manageable itinerary once the traveler confirms', async () => {
    vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValue({
      items: [summary({ itineraryId: 7, title: 'Chuyến đi hợp lệ', status: 'Active' })],
      page: 1, pageSize: 20, totalCount: 1,
    });
    const detail = {
      itineraryId: 7, schedulingRequestId: 1, canManage: true, isNavigationInProgress: false,
      status: 'Active', items: [],
    } as unknown as ItineraryDetailResult;
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValue(detail);
    const save = vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValue({ ...detail, itineraryId: 7 });

    render(<AddPoiToItinerary poiId={42} />);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm vào lịch trình' }));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Chọn lịch trình' }), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu địa điểm' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Sửa lịch đã chốt?' })).getByRole('button', { name: 'Lưu thay đổi' }));

    expect(await screen.findByText(/Đã thêm địa điểm\./)).toBeTruthy();
    expect(save).toHaveBeenCalledWith(7, [{ poiId: 42 }], { accessToken: undefined, requireCurrentVersion: true });
  });

  it('labels multi-day trip days as (Ngày k/N) and shows clear Vietnamese error on 422 trip.place_used_on_another_day (F6)', async () => {
    vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValue({
      items: [
        summary({
          itineraryId: 16,
          title: 'UAT B4',
          status: 'Active',
          tripId: 4,
          dayNo: 2,
          dayCount: 4,
        }),
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    });
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValue({
      itineraryId: 16,
      schedulingRequestId: 1,
      canManage: true,
      isNavigationInProgress: false,
      status: 'Active',
      items: [],
      tripId: 4,
      dayNo: 2,
      dayCount: 4,
    } as unknown as ItineraryDetailResult);
    vi.spyOn(schedulingApi, 'updateItineraryStops').mockRejectedValueOnce(
      new schedulingApi.TripPlaceUsedOnAnotherDayError(422, { poiId: 42, dayNo: 1 }),
    );

    render(<AddPoiToItinerary poiId={42} />);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm vào lịch trình' }));

    expect(await screen.findByRole('option', { name: 'UAT B4 (Ngày 2/4)' })).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Chọn lịch trình' }), {
      target: { value: '16' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu địa điểm' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Sửa lịch đã chốt?' })).getByRole('button', { name: 'Lưu thay đổi' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Ngày 1');
    expect(screen.queryByText('Đã thêm địa điểm.')).toBeNull();
  });
});

describe('AddPoiToItinerary — asks before saving into an accepted itinerary (QA-11)', () => {
  const WARNING =
    'Lịch trình này đã được chấp nhận. Lưu thay đổi thì lịch trở về bản nháp và bạn cần chấp nhận lại.';

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function openWith(status: 'Active' | 'Draft', items: unknown[] = []) {
    vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValue({
      items: [summary({ itineraryId: 7, title: 'Chuyến đi', status })],
      page: 1, pageSize: 20, totalCount: 1,
    });
    const detail = {
      itineraryId: 7, schedulingRequestId: 1, canManage: true, isNavigationInProgress: false,
      status, items,
    } as unknown as ItineraryDetailResult;
    vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValue(detail);
    const save = vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValue({ ...detail, itineraryId: 8, status: 'Draft' });

    render(<AddPoiToItinerary poiId={42} />);
    fireEvent.click(screen.getByRole('button', { name: 'Thêm vào lịch trình' }));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Chọn lịch trình' }), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu địa điểm' }));
    return save;
  }

  it('shows the confirmation and saves nothing while it is open', async () => {
    const save = await openWith('Active');

    const dialog = await screen.findByRole('dialog', { name: 'Sửa lịch đã chốt?' });
    expect(within(dialog).getByText(WARNING)).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  it('saves nothing when the traveler cancels, and keeps the choice', async () => {
    const save = await openWith('Active');

    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Sửa lịch đã chốt?' })).getByRole('button', { name: 'Hủy' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(save).not.toHaveBeenCalled();
    expect((screen.getByRole('combobox', { name: 'Chọn lịch trình' }) as HTMLSelectElement).value).toBe('7');
    expect(screen.getByRole('button', { name: 'Lưu địa điểm' })).toBeTruthy();
  });

  it('saves once on confirm and says the plan is a draft again, with a link to it', async () => {
    const save = await openWith('Active');

    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Sửa lịch đã chốt?' })).getByRole('button', { name: 'Lưu thay đổi' }));

    const notice = await screen.findByRole('status');
    expect(notice.textContent).toContain('Đã thêm địa điểm. Lịch trình đã về bản nháp, hãy mở để chấp nhận lại.');
    expect(within(notice).getByRole('link', { name: 'Xem lịch trình đã cập nhật' }).getAttribute('href')).toBe('/itinerary/8');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(7, [{ poiId: 42 }], { accessToken: undefined, requireCurrentVersion: true });
  });

  it('saves a draft without asking and keeps the plain message', async () => {
    const save = await openWith('Draft');

    const notice = await screen.findByRole('status');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(notice.textContent).toContain('Đã thêm địa điểm.');
    expect(notice.textContent).not.toContain('bản nháp');
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('does not ask when the place is already in the itinerary', async () => {
    const save = await openWith('Active', [{ kind: 'Visit', poiId: 42 }]);

    expect(await screen.findByText('Địa điểm này đã có trong lịch trình.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });
});
