import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getItineraryById,
  listMyItineraries,
  updateItineraryStops,
} from '@/features/scheduling/services/schedulingApi';
import { PoiItineraryBar } from './PoiItineraryBar';
import { useQuickAddItinerary } from './useQuickAddItinerary';

vi.mock('@/features/scheduling/services/schedulingApi', async () => {
  const actual = await vi.importActual<typeof import('@/features/scheduling/services/schedulingApi')>(
    '@/features/scheduling/services/schedulingApi',
  );
  return {
    ...actual,
    listMyItineraries: vi.fn(),
    getItineraryById: vi.fn(),
    updateItineraryStops: vi.fn(),
  };
});

function TestHarness({ token = 'tok' }: { token?: string }) {
  const itinerary = useQuickAddItinerary(token);
  return (
    <div>
      <button type="button" onClick={() => void itinerary.quickAddPoi({ id: 101, name: 'Đèo Hải Vân', city: 'Đà Nẵng' })}>
        Add 101
      </button>
      <button type="button" onClick={() => void itinerary.quickAddPoi({ id: 102, name: 'Cầu Rồng', city: 'Đà Nẵng' })}>
        Add 102
      </button>
      <span data-testid="in-trip">{Array.from(itinerary.addedPoiIds).join(',')}</span>
      <PoiItineraryBar itinerary={itinerary} defaultCity="Đà Nẵng" />
    </div>
  );
}

describe('useQuickAddItinerary + PoiItineraryBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  afterEach(cleanup);

  it('picks an itinerary once, adds the second POI in one click, and supports undo', async () => {
    vi.mocked(listMyItineraries).mockResolvedValue({
      items: [
        {
          itineraryId: 55,
          title: 'Đà Nẵng 2 ngày',
          tripId: 9,
          dayNo: 1,
          dayCount: 2,
          validFrom: '2026-12-18T08:00:00+07:00',
          stopCount: 2,
          previewStopNames: ['Bãi biển Mỹ Khê', 'Chùa Linh Ứng'],
          canManage: true,
          schedulingRequestId: 77,
          openNavigationSessionId: null,
          status: 'Planned',
        } as never,
        {
          itineraryId: 56,
          title: 'Đà Nẵng 2 ngày',
          tripId: 9,
          dayNo: 2,
          dayCount: 2,
          validFrom: '2026-12-19T08:00:00+07:00',
          stopCount: 1,
          previewStopNames: ['Chùa Cầu'],
          canManage: true,
          schedulingRequestId: 78,
          openNavigationSessionId: null,
          status: 'Planned',
        } as never,
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    });

    const stops: { poiId: number }[] = [];
    vi.mocked(getItineraryById).mockImplementation(async () => ({
      itineraryId: 55,
      title: 'Đà Nẵng 2 ngày',
      canManage: true,
      isNavigationInProgress: false,
      schedulingRequestId: 77,
      status: 'Planned',
      items: stops.map((stop, idx) => ({ kind: 'Visit', poiId: stop.poiId, sortOrder: idx + 1 })),
    } as never));

    vi.mocked(updateItineraryStops).mockImplementation(async (_id, nextStops) => {
      stops.length = 0;
      stops.push(...nextStops);
      return { itineraryId: 55 } as never;
    });

    render(<TestHarness />);

    // First POI opens grouped picker with search & stop cluster previews.
    fireEvent.click(screen.getByRole('button', { name: 'Add 101' }));
    await screen.findByText('Bãi biển Mỹ Khê → Chùa Linh Ứng');
    const searchInput = screen.getByLabelText('Tìm lịch trình');
    fireEvent.change(searchInput, { target: { value: 'my khe' } });
    expect(screen.queryByText('Chùa Cầu')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Ngày 1/ }));

    await screen.findByText(/Đã thêm “Đèo Hải Vân”/);
    expect(screen.getByTestId('in-trip').textContent).toBe('101');
    expect(listMyItineraries).toHaveBeenCalledTimes(1);

    // Second POI adds in 1 click without reopening picker.
    fireEvent.click(screen.getByRole('button', { name: 'Add 102' }));
    await screen.findByText(/Đã thêm “Cầu Rồng”/);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('in-trip').textContent).toBe('101,102');

    // Undo removes POI 102.
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    await screen.findByText(/Đã hoàn tác “Cầu Rồng”/);
    expect(screen.getByTestId('in-trip').textContent).toBe('101');
  });

  it('offers a direct /plan link when the traveler has no editable itineraries', async () => {
    vi.mocked(listMyItineraries).mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 20,
      totalCount: 0,
    });

    render(<TestHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Add 101' }));

    const link = await screen.findByRole('link', { name: /Tạo lịch trình mới/ });
    expect(link.getAttribute('href')).toBe('/plan?poiId=101&city=%C4%90%C3%A0+N%E1%BA%B5ng');
    await waitFor(() => expect(listMyItineraries).toHaveBeenCalledTimes(1));
  });
});
