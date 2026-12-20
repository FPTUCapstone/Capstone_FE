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
