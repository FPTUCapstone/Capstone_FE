import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ViewSuggestedItineraryPage } from '../components/ViewSuggestedItineraryPage';
import * as schedulingApi from '../services/schedulingApi';
import { ItineraryDetailDto, ItineraryDetailItemDto } from '../types/schedulingTypes';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => ({
    status: 'authenticated',
    context: { userId: 1, role: 'Traveler', accessToken: 'token' },
  }),
}));

vi.mock('@/components/navigation/PublicNavigation', () => ({
  PublicNavigation: () => <nav />,
}));

function item(overrides: Partial<ItineraryDetailItemDto>): ItineraryDetailItemDto {
  return {
    itemId: 1,
    sequenceNo: 1,
    poiId: 1,
    poiName: 'A',
    category: 'Bảo tàng',
    kind: 'Visit',
    plannedArrival: '2026-10-20T08:00:00+07:00',
    plannedDeparture: '2026-10-20T09:00:00+07:00',
    travelDurationFromPreviousMinutes: null,
    stayDurationMinutes: 60,
    estimatedCost: 60000,
    costKind: 'AdmissionTicket',
    isMandatory: false,
    recommendationReason: null,
    isUnavailable: false,
    ...overrides,
  };
}

const itinerary: ItineraryDetailDto = {
  itineraryId: 789,
  schedulingRequestId: 55,
  title: 'Đà Nẵng một ngày',
  version: 1,
  status: 'Draft',
  validFrom: '2026-10-20T08:00:00+07:00',
  validTo: '2026-10-20T17:00:00+07:00',
  canManage: true,
  totalEstimatedCost: 120000,
  totalDurationMinutes: 480,
  transportMode: 'Motorbike',
  items: [
    item({ itemId: 11, sequenceNo: 1, poiId: 12, poiName: 'Bảo tàng Chăm', isMandatory: true }),
    item({
      itemId: 12,
      sequenceNo: 2,
      poiId: 88,
      poiName: 'Ngũ Hành Sơn',
      plannedArrival: '2026-10-20T09:22:00+07:00',
      plannedDeparture: '2026-10-20T11:00:00+07:00',
      travelDurationFromPreviousMinutes: 22,
      travelDistanceFromPreviousMeters: 9400,
      transportModeFromPrevious: 'Motorbike',
    }),
    item({
      itemId: 13,
      sequenceNo: 3,
      poiId: 35,
      poiName: 'Bãi biển Non Nước',
      plannedArrival: '2026-10-20T14:10:00+07:00',
      plannedDeparture: '2026-10-20T15:00:00+07:00',
      travelDurationFromPreviousMinutes: 10,
      travelDistanceFromPreviousMeters: 3000,
      transportModeFromPrevious: 'Motorbike',
    }),
  ],
};

const accepted: ItineraryDetailDto = { ...itinerary, status: 'Active' };
const draftVersion: ItineraryDetailDto = { ...itinerary, itineraryId: 789, version: 2, status: 'Draft' };
const WARNING = 'Lịch trình này đã được chấp nhận. Lưu thay đổi thì lịch trở về bản nháp và bạn cần chấp nhận lại.';
const REOPENED = 'Đã lưu. Lịch đang là bản nháp, hãy chấp nhận lại.';

async function renderLoaded(detail: ItineraryDetailDto) {
  vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValueOnce(detail);
  render(<ViewSuggestedItineraryPage itineraryId="789" />);
  await screen.findByText(detail.title!);
}

function switchLegToWalking() {
  fireEvent.click(screen.getByRole('button', { name: 'Đổi phương tiện đến Ngũ Hành Sơn' }));
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitemradio', { name: '🚶 Đi bộ' }));
}

describe('ViewSuggestedItineraryPage — editing an accepted itinerary (QA U01)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('warns before saving and saves nothing until confirmed', async () => {
    const update = vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValue(draftVersion);
    await renderLoaded(accepted);

    switchLegToWalking();

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(WARNING)).toBeDefined();
    expect(update).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByText(WARNING)).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });

  it('offers to accept again right after saving', async () => {
    vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValueOnce(draftVersion);
    const accept = vi
      .spyOn(schedulingApi, 'acceptItinerary')
      .mockResolvedValueOnce({ ...draftVersion, status: 'Active' });
    await renderLoaded(accepted);

    switchLegToWalking();
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Lưu thay đổi' }));

    const notice = (await screen.findByText(REOPENED)).closest('[role="status"]') as HTMLElement;
    fireEvent.click(within(notice).getByRole('button', { name: 'Chấp nhận lịch trình' }));

    await waitFor(() => expect(accept).toHaveBeenCalledWith(789));
    await waitFor(() => expect(screen.queryByText(REOPENED)).toBeNull());
  });

  it('keeps the notice after the undo button has gone', async () => {
    vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValueOnce(draftVersion);
    await renderLoaded(accepted);
    vi.useFakeTimers({ shouldAdvanceTime: true });

    switchLegToWalking();
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Lưu thay đổi' }));
    await screen.findByRole('button', { name: 'Hoàn tác' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });

    expect(screen.queryByRole('button', { name: 'Hoàn tác' })).toBeNull();
    expect(screen.getByText(REOPENED)).toBeDefined();
    vi.useRealTimers();
  });

  it('saves a draft edit without asking', async () => {
    const update = vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValueOnce(draftVersion);
    await renderLoaded(itinerary);

    switchLegToWalking();

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(WARNING)).toBeNull();
    expect(screen.queryByText(REOPENED)).toBeNull();
  });
});

describe('ViewSuggestedItineraryPage — every save path of an accepted itinerary asks first (QA-11)', () => {
  const ASK = 'Sửa lịch đã chốt?';
  const restaurant = {
    poiId: 501,
    name: 'Bếp Hến',
    category: 'Food & Drink',
    thumbnailUrl: null,
    address: null,
    costKind: 'AverageSpend' as const,
    estimatedCost: 120000,
    distanceFromPreviousMeters: 1800,
    detourMinutes: 12,
    distanceSource: 'Road' as const,
    estimatedArrival: '2026-10-20T11:10:00+07:00',
    openAtArrival: true,
    closesAt: '21:00',
    fitsItinerary: true,
    unfitReason: null,
    unfitPoiId: null,
    overflowMinutes: null,
    overflowVnd: null,
    tripadvisor: null,
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  /** Each path: how the traveler reaches the save, from a loaded itinerary. */
  const paths: Array<{ name: string; arrange?: () => void; trigger: () => Promise<void> | void }> = [
    {
      name: 'reorder ("Lưu thứ tự mới")',
      trigger: () => {
        if (!screen.queryByRole('button', { name: 'Lưu thứ tự mới' })) {
          fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa thứ tự/ }));
          fireEvent.click(screen.getByRole('button', { name: 'Di chuyển Bãi biển Non Nước lên' }));
        }
        fireEvent.click(screen.getByRole('button', { name: 'Lưu thứ tự mới' }));
      },
    },
    {
      name: 'add a restaurant',
      arrange: () => {
        vi.spyOn(schedulingApi, 'getItinerarySuggestions').mockResolvedValue({
          itineraryId: 789,
          kind: 'Food',
          searchRadiusKm: 15,
          items: [restaurant],
        });
      },
      trigger: async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Chọn quán' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Chọn Bếp Hến' }));
      },
    },
    {
      name: 'replace a place',
      arrange: () => {
        vi.spyOn(schedulingApi, 'getItinerarySuggestions').mockResolvedValue({
          itineraryId: 789,
          kind: 'Replace',
          searchRadiusKm: 15,
          items: [{ ...restaurant, poiId: 600, name: 'Chùa Linh Ứng', costKind: 'AdmissionTicket' as const }],
        });
      },
      trigger: async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Thao tác với Ngũ Hành Sơn' }));
        fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Thay địa điểm' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Chọn Chùa Linh Ứng' }));
      },
    },
    {
      name: 'remove a place',
      trigger: () => {
        fireEvent.click(screen.getByRole('button', { name: 'Thao tác với Ngũ Hành Sơn' }));
        fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Bỏ khỏi lịch' }));
        fireEvent.click(
          within(screen.getByRole('dialog', { name: 'Vì sao bạn bỏ điểm này?' })).getByRole('button', {
            name: 'Không thích',
          }),
        );
      },
    },
    {
      name: 'change a stay ("Xếp lại lịch")',
      trigger: () => {
        fireEvent.change(screen.getByLabelText('Thời gian dừng tại Ngũ Hành Sơn (phút)'), {
          target: { value: '45' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Xếp lại lịch' }));
      },
    },
  ];

  it.each(paths)('$name: asks, saves nothing on Hủy, saves once on confirm', async ({ arrange, trigger }) => {
    arrange?.();
    const update = vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValue(draftVersion);
    await renderLoaded(accepted);

    await trigger();
    const dialog = await screen.findByRole('dialog', { name: ASK });
    expect(within(dialog).getByText(WARNING)).toBeDefined();
    expect(update).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('dialog', { name: ASK })).toBeNull();
    expect(update).not.toHaveBeenCalled();

    await trigger();
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: ASK })).getByRole('button', { name: 'Lưu thay đổi' }),
    );
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
  });

  it.each(paths)('$name: a draft itinerary saves without asking', async ({ arrange, trigger }) => {
    arrange?.();
    const update = vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValue(draftVersion);
    await renderLoaded(itinerary);

    await trigger();

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog', { name: ASK })).toBeNull();
  });
});
