import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

describe('quick add into an accepted itinerary (QA-11)', () => {
  const ASK = 'Sửa lịch đã chốt?';
  const WARNING =
    'Lịch trình này đã được chấp nhận. Lưu thay đổi thì lịch trở về bản nháp và bạn cần chấp nhận lại.';

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  afterEach(cleanup);

  /** One itinerary (id 55). Saving into it makes version 56, which is a Draft. */
  function arrange(initialStatus: 'Active' | 'Draft') {
    vi.mocked(listMyItineraries).mockResolvedValue({
      items: [
        {
          itineraryId: 55,
          title: 'Đà Nẵng 2 ngày',
          tripId: 9,
          dayNo: 1,
          dayCount: 2,
          validFrom: '2026-12-18T08:00:00+07:00',
          stopCount: 0,
          previewStopNames: [],
          canManage: true,
          schedulingRequestId: 77,
          openNavigationSessionId: null,
          status: initialStatus,
        } as never,
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    });
    const stops: { poiId: number }[] = [];
    let saved = false;
    vi.mocked(getItineraryById).mockImplementation(async () => ({
      itineraryId: saved ? 56 : 55,
      title: 'Đà Nẵng 2 ngày',
      canManage: true,
      isNavigationInProgress: false,
      schedulingRequestId: 77,
      status: saved ? 'Draft' : initialStatus,
      items: stops.map((stop, idx) => ({ kind: 'Visit', poiId: stop.poiId, sortOrder: idx + 1 })),
    } as never));
    vi.mocked(updateItineraryStops).mockImplementation(async (_id, nextStops) => {
      stops.length = 0;
      stops.push(...nextStops);
      saved = true;
      return { itineraryId: 56 } as never;
    });
  }

  async function pickItineraryFor(button: string) {
    fireEvent.click(screen.getByRole('button', { name: button }));
    fireEvent.click(await screen.findByRole('button', { name: /Ngày 1/ }));
  }

  it('asks first and saves nothing while the question is open', async () => {
    arrange('Active');
    render(<TestHarness />);

    await pickItineraryFor('Add 101');

    const dialog = await screen.findByRole('dialog', { name: ASK });
    expect(within(dialog).getByText(WARNING)).toBeTruthy();
    expect(updateItineraryStops).not.toHaveBeenCalled();
  });

  it('saves nothing on Hủy, keeps the chosen itinerary, and asks again next time', async () => {
    arrange('Active');
    render(<TestHarness />);
    await pickItineraryFor('Add 101');

    fireEvent.click(within(await screen.findByRole('dialog', { name: ASK })).getByRole('button', { name: 'Hủy' }));

    expect(screen.queryByRole('dialog', { name: ASK })).toBeNull();
    expect(updateItineraryStops).not.toHaveBeenCalled();
    expect(screen.getByText('Đang thêm vào:')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Add 101' }));
    expect(await screen.findByRole('dialog', { name: ASK })).toBeTruthy();
  });

  it('saves once on confirm and says the plan is a draft again, with the bar link to it', async () => {
    arrange('Active');
    render(<TestHarness />);
    await pickItineraryFor('Add 101');

    fireEvent.click(within(await screen.findByRole('dialog', { name: ASK })).getByRole('button', { name: 'Lưu thay đổi' }));

    expect(
      await screen.findByText('Đã thêm “Đèo Hải Vân”. Lịch trình đã về bản nháp, hãy mở để chấp nhận lại.'),
    ).toBeTruthy();
    expect(updateItineraryStops).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'Xem lịch trình →' })).toBeTruthy();
  });

  it('does not ask again for the next place, because the saved version is a draft', async () => {
    arrange('Active');
    render(<TestHarness />);
    await pickItineraryFor('Add 101');
    fireEvent.click(within(await screen.findByRole('dialog', { name: ASK })).getByRole('button', { name: 'Lưu thay đổi' }));
    await screen.findByText(/Đã thêm “Đèo Hải Vân”/);

    fireEvent.click(screen.getByRole('button', { name: 'Add 102' }));

    expect(await screen.findByText('Đã thêm “Cầu Rồng”')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: ASK })).toBeNull();
    expect(updateItineraryStops).toHaveBeenCalledTimes(2);
  });

  it('adds to a draft itinerary without asking and keeps the plain message', async () => {
    arrange('Draft');
    render(<TestHarness />);

    await pickItineraryFor('Add 101');

    const message = await screen.findByText(/Đã thêm “Đèo Hải Vân”/);
    expect(screen.queryByRole('dialog', { name: ASK })).toBeNull();
    expect(message.textContent).not.toContain('bản nháp');
    expect(updateItineraryStops).toHaveBeenCalledTimes(1);
  });
});
