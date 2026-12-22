import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MyItinerariesPage, formatSchedule } from '../components/MyItinerariesPage';
import * as schedulingApi from '../services/schedulingApi';
import type { ItinerarySummaryDto } from '../services/schedulingApi';
import * as chatGroupApi from '@/features/traveler/groups/services/chatGroupApi';
import * as directChatApi from '@/features/traveler/groups/services/directChatApi';
import * as itinerarySharesApi from '@/features/traveler/groups/services/itinerarySharesApi';
import * as travelGroupApi from '@/features/traveler/groups/services/travelGroupApi';

const mocks = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: mocks.replace }),
}));

const mockUseWebSession = vi.fn();
vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => mockUseWebSession(),
}));

vi.mock('@/components/navigation/PublicNavigation', () => ({
  PublicNavigation: () => <nav data-testid="public-navigation" />,
}));

const traveler = {
  status: 'authenticated',
  context: {
    userId: 1,
    email: 'traveler@tripmate.vn',
    fullName: 'Nguyen Van A',
    role: 'Traveler',
    status: 'Active',
    accessToken: 'traveler-token',
  },
};

function trip(overrides: Partial<ItinerarySummaryDto> = {}): ItinerarySummaryDto {
  return {
    itineraryId: 101,
    schedulingRequestId: 55,
    title: 'Đà Nẵng một ngày',
    version: 1,
    status: 'Active',
    validFrom: '2099-10-15T01:00:00Z',
    validTo: '2099-10-15T05:00:00Z',
    canManage: true,
    stopCount: 4,
    openNavigationSessionId: null,
    transportMode: 'Motorbike',
    previewStopNames: ['Bảo tàng Chăm', 'Cầu Rồng', 'Chùa Linh Ứng'],
    ...overrides,
  };
}

describe('MyItinerariesPage (/itineraries)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseWebSession.mockReturnValue(traveler);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('lists the traveler trips with in-progress, shared markers, route preview, and zero material icons', async () => {
    const list = vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValueOnce({
      items: [
        trip({ openNavigationSessionId: 900 }),
        trip({
          itineraryId: 102,
          title: 'Generated itinerary - 15 Oct 2099',
          status: 'Draft',
          canManage: false,
          stopCount: 5,
          transportMode: 'Car',
          previewStopNames: ['Phố cổ Hội An', 'Chùa Cầu', 'Bảo tàng Hội An'],
        }),
      ],
      page: 1,
      pageSize: 20,
      totalCount: 2,
    });

    const { container } = render(<MyItinerariesPage />);

    await waitFor(() => expect(screen.getByText('Đà Nẵng một ngày')).toBeDefined());
    expect(list).toHaveBeenCalledWith(1, 20, { accessToken: 'traveler-token', groupTrips: true });
    expect(screen.getByText('Đang diễn ra trên app')).toBeDefined();
    expect(screen.getByText('Được chia sẻ')).toBeDefined();
    expect(screen.getByText(/5 điểm tham quan/)).toBeDefined();
    expect(screen.getByText('Mới tạo')).toBeDefined();
    expect(screen.getByText('Phố cổ Hội An – Chùa Cầu')).toBeDefined();
    expect(
      screen.getByText('Tiếp theo: Bảo tàng Hội An · +2 điểm khác'),
    ).toBeDefined();
    expect(screen.getAllByText(/4g/)).toHaveLength(2);
    expect(screen.getByText(/Ô tô/)).toBeDefined();
    expect(
      screen.getByRole('link', { name: /Đà Nẵng một ngày/ }).getAttribute('href'),
    ).toBe('/itinerary/101');
    expect(screen.queryByRole('button', { name: /Xem thêm/ })).toBeNull();
    expect(container.querySelectorAll('main .material-symbols-outlined')).toHaveLength(0);
  });

  it('lets the status filter pills wrap instead of scrolling sideways with a hidden scrollbar (QA-07)', async () => {
    vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValueOnce({
      items: [trip()],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    });

    render(<MyItinerariesPage />);

    const pills = await screen.findByRole('group', { name: 'Lọc lịch trình theo trạng thái' });
    const classes = pills.className.split(/\s+/);
    expect(classes).toContain('flex-wrap');
    expect(classes).not.toContain('overflow-x-auto');
    expect(classes).not.toContain('flex-nowrap');
  });

  it('shows the cost and how late a trip is on its card (QA 2026-12-18, BUG-22)', async () => {
    vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValueOnce({
      items: [
        trip({ itineraryId: 111, totalEstimatedCost: 350000, lateMinutes: 80 }),
        trip({ itineraryId: 112, status: 'Draft', totalEstimatedCost: 0, lateMinutes: 0 }),
        trip({ itineraryId: 113, status: 'Draft' }),
      ],
      page: 1,
      pageSize: 20,
      totalCount: 3,
    });

    render(<MyItinerariesPage />);

    expect(await screen.findByText(/Dự kiến 350\.000 VNĐ/)).toBeDefined();
    expect(screen.getAllByText(/Dự kiến|Miễn phí/)).toHaveLength(2);
    expect(screen.getByText('Trễ 1 giờ 20 phút')).toBeDefined();
    expect(screen.getAllByText(/^Trễ/)).toHaveLength(1);
  });

  it('separates confirmed upcoming trips from recent drafts in priority mode', async () => {
    vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValueOnce({
      items: [
        trip({ itineraryId: 201, title: 'Chuyến đã chốt', status: 'Active' }),
        trip({ itineraryId: 202, title: 'Bản nháp mới nhất', status: 'Draft' }),
        trip({ itineraryId: 203, title: 'Bản nháp cũ hơn', status: 'Draft' }),
      ],
      page: 1,
      pageSize: 20,
      totalCount: 3,
    });

    render(<MyItinerariesPage />);

    await waitFor(() => expect(screen.getByText('Chuyến đã chốt')).toBeDefined());
    expect(screen.getByText('Chuyến sắp tới · Đã chốt (1)')).toBeDefined();
    expect(screen.getByText('Bản nháp gần đây (2)')).toBeDefined();
    expect(screen.getAllByText('Mới tạo')).toHaveLength(1);
  });

  it('filters by status pill and searches by stop name or #ID with reset', async () => {
    vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValueOnce({
      items: [
        trip({
          itineraryId: 301,
          title: 'Tour Đà Nẵng',
          status: 'Active',
          previewStopNames: ['Bảo tàng Chăm'],
        }),
        trip({
          itineraryId: 302,
          title: 'Bản nháp Hội An',
          status: 'Draft',
          canManage: false,
          previewStopNames: ['Chùa Cầu'],
        }),
      ],
      page: 1,
      pageSize: 20,
      totalCount: 2,
    });

    render(<MyItinerariesPage />);

    await waitFor(() => expect(screen.getByText('Tour Đà Nẵng')).toBeDefined());

    fireEvent.click(screen.getByRole('button', { name: 'Bản nháp (1)' }));
    expect(screen.queryByText('Tour Đà Nẵng')).toBeNull();
    expect(screen.getByText('Bản nháp Hội An')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Tất cả (2)' }));
    const searchInput = screen.getByLabelText('Tìm theo điểm đến hoặc #ID');
    fireEvent.change(searchInput, { target: { value: 'Chùa Cầu' } });
    expect(screen.queryByText('Tour Đà Nẵng')).toBeNull();
    expect(screen.getByText('Bản nháp Hội An')).toBeDefined();

    fireEvent.change(searchInput, { target: { value: '#301' } });
    expect(screen.getByText('Tour Đà Nẵng')).toBeDefined();
    expect(screen.queryByText('Bản nháp Hội An')).toBeNull();

    fireEvent.change(searchInput, { target: { value: 'Không tồn tại' } });
    expect(screen.getByText('Không tìm thấy lịch trình phù hợp')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(screen.getByText('Tour Đà Nẵng')).toBeDefined();
    expect(screen.getByText('Bản nháp Hội An')).toBeDefined();
  });

  it('re-fetches with sort=newest when switching the sort dropdown', async () => {
    const list = vi
      .spyOn(schedulingApi, 'listMyItineraries')
      .mockResolvedValueOnce({
        items: [trip({ itineraryId: 10, title: 'Lịch Active', status: 'Active' })],
        page: 1,
        pageSize: 20,
        totalCount: 1,
      })
      .mockResolvedValueOnce({
        items: [trip({ itineraryId: 99, title: 'Lịch vừa tạo', status: 'Draft' })],
        page: 1,
        pageSize: 20,
        totalCount: 1,
      });

    render(<MyItinerariesPage />);

    await waitFor(() => expect(screen.getByText('Lịch Active')).toBeDefined());

    fireEvent.click(screen.getByRole('combobox', { name: 'Sắp xếp lịch trình' }));
    fireEvent.click(screen.getByRole('option', { name: /Mới tạo nhất/ }));

    await waitFor(() => expect(screen.getByText('Lịch vừa tạo')).toBeDefined());
    expect(list).toHaveBeenLastCalledWith(1, 20, {
      accessToken: 'traveler-token',
      sort: 'newest',
      groupTrips: true,
    });
    expect(screen.getByText('Mới tạo')).toBeDefined();
  });

  it('loads the next page on demand', async () => {
    const list = vi
      .spyOn(schedulingApi, 'listMyItineraries')
      .mockResolvedValueOnce({ items: [trip()], page: 1, pageSize: 20, totalCount: 2 })
      .mockResolvedValueOnce({
        items: [trip({ itineraryId: 103, title: 'Sơn Trà buổi chiều' })],
        page: 2,
        pageSize: 20,
        totalCount: 2,
      });

    render(<MyItinerariesPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Xem thêm chuyến đi/ }));

    await waitFor(() => expect(screen.getByText('Sơn Trà buổi chiều')).toBeDefined());
    expect(list).toHaveBeenLastCalledWith(2, 20, { accessToken: 'traveler-token', groupTrips: true });
    expect(screen.getByText('Đà Nẵng một ngày')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Xem thêm/ })).toBeNull();
  });

  it('shows an empty state with a link to plan a trip', async () => {
    vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValueOnce({
      items: [],
      page: 1,
      pageSize: 20,
      totalCount: 0,
    });

    render(<MyItinerariesPage />);

    await waitFor(() => expect(screen.getByText(/Bạn chưa có chuyến đi nào/)).toBeDefined());
    expect(screen.getByRole('link', { name: /Lập lịch trình mới/ }).getAttribute('href')).toBe(
      '/plan',
    );
  });

  it('shows the error and retries', async () => {
    vi.spyOn(schedulingApi, 'listMyItineraries')
      .mockRejectedValueOnce(
        new schedulingApi.ItineraryHttpError(500, 'Không thể tải danh sách chuyến đi.', 'server.error'),
      )
      .mockResolvedValueOnce({ items: [trip()], page: 1, pageSize: 20, totalCount: 1 });

    render(<MyItinerariesPage />);

    await waitFor(() => expect(screen.getByRole('alert')).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.getByText('Đà Nẵng một ngày')).toBeDefined());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('redirects a guest to sign in with returnUrl', () => {
    mockUseWebSession.mockReturnValue({ status: 'unauthenticated', context: null });
    const list = vi.spyOn(schedulingApi, 'listMyItineraries');

    const { container } = render(<MyItinerariesPage />);

    expect(container.firstChild).toBeNull();
    expect(mocks.replace).toHaveBeenCalledWith('/sign-in?returnUrl=%2Fitineraries');
    expect(list).not.toHaveBeenCalled();
  });

  it('redirects a tour operator to the partner dashboard', () => {
    mockUseWebSession.mockReturnValue({
      status: 'authenticated',
      context: { ...traveler.context, role: 'TourOperator' },
    });

    render(<MyItinerariesPage />);

    expect(mocks.replace).toHaveBeenCalledWith('/partner');
  });

  it('does not render redundant messages or join-group buttons on the itineraries header', async () => {
    vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValueOnce({
      items: [trip()],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    });

    render(<MyItinerariesPage />);

    await waitFor(() => expect(screen.getByText('Đà Nẵng một ngày')).toBeDefined());

    expect(screen.queryByRole('button', { name: /Tham gia nhóm/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Tin nhắn/ })).toBeNull();
  });

  it('renders grouped multi-day trips with day count & date span (no 60g) and single-day group slices with Ngày k/N', async () => {
    vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValueOnce({
      items: [
        trip({
          itineraryId: 501,
          tripId: 12,
          dayNo: 1,
          dayCount: 4,
          title: 'Đà Nẵng 4 ngày 3 đêm',
          status: 'Active',
          validFrom: '2099-12-15T01:00:00+00:00',
          validTo: '2099-12-18T13:00:00+00:00',
          stopCount: 16,
        }),
        trip({
          itineraryId: 502,
          tripId: 13,
          dayNo: 2,
          dayCount: 4,
          canManage: false,
          title: 'Chuyến nhóm bạn',
          status: 'Draft',
          validFrom: '2099-12-16T01:00:00+00:00',
          validTo: '2099-12-16T05:00:00+00:00',
          stopCount: 5,
        }),
      ],
      page: 1,
      pageSize: 20,
      totalCount: 2,
    });

    const { container } = render(<MyItinerariesPage />);

    await waitFor(() => expect(screen.getByText('Đà Nẵng 4 ngày 3 đêm')).toBeDefined());
    expect(screen.getByText('4 ngày')).toBeDefined();
    expect(screen.getByText(/15\/12 – 18\/12/)).toBeDefined();
    expect(screen.queryByText(/84g/)).toBeNull();
    expect(screen.getByText('Ngày 2/4')).toBeDefined();
    expect(screen.getByText(/4g/)).toBeDefined();
    expect(container.querySelectorAll('main .material-symbols-outlined')).toHaveLength(0);
  });

  it('groups draft itineraries by date (18/12 then 17/12), supports date search, and expands day clusters inside the card', async () => {
    vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValueOnce({
      items: [
        trip({
          itineraryId: 601,
          tripId: 61,
          dayNo: 1,
          dayCount: 2,
          title: 'Lịch Đà Nẵng 18/12',
          status: 'Draft',
          validFrom: '2099-12-18T01:00:00Z',
          validTo: '2099-12-19T10:00:00Z',
          stopCount: 5,
        }),
        trip({
          itineraryId: 602,
          title: 'Lịch nháp 17/12',
          status: 'Draft',
          validFrom: '2099-12-17T01:00:00Z',
          validTo: '2099-12-17T05:00:00Z',
          stopCount: 3,
        }),
      ],
      page: 1,
      pageSize: 20,
      totalCount: 2,
    });

    vi.spyOn(schedulingApi, 'getTripById').mockResolvedValueOnce({
      tripId: 61,
      title: 'Lịch Đà Nẵng 18/12',
      startDate: '2099-12-18',
      dayCount: 2,
      timeZoneId: 'Asia/Ho_Chi_Minh',
      budgetVnd: null,
      lodging: null,
      unplacedPlaces: [],
      days: [
        { dayNo: 1, date: '2099-12-18', itineraryId: 601, schedulingRequestId: 1, status: 'Draft', validFrom: null, validTo: null, lateMinutes: 0, totalEstimatedCost: 0, stopCount: 2 },
        { dayNo: 2, date: '2099-12-19', itineraryId: 603, schedulingRequestId: 2, status: 'Draft', validFrom: null, validTo: null, lateMinutes: 0, totalEstimatedCost: 0, stopCount: 1 },
      ],
    });

    vi.spyOn(schedulingApi, 'getItineraryById')
      .mockResolvedValueOnce({
        itineraryId: 601,
        items: [
          { kind: 'Visit', poiName: 'Bãi biển Mỹ Khê' },
          { kind: 'Visit', poiName: 'Chùa Linh Ứng' },
        ],
      } as never)
      .mockResolvedValueOnce({
        itineraryId: 603,
        items: [{ kind: 'Visit', poiName: 'Chùa Cầu' }],
      } as never);

    render(<MyItinerariesPage />);

    await waitFor(() => expect(screen.getByText('Ngày 18/12')).toBeDefined());
    expect(screen.getByText('Ngày 17/12')).toBeDefined();

    // Expand multi-day breakdown right inside the card.
    fireEvent.click(screen.getByRole('button', { name: /2 ngày/ }));
    expect(await screen.findByText('Bãi biển Mỹ Khê → Chùa Linh Ứng')).toBeDefined();
    expect(screen.getByText('Chùa Cầu')).toBeDefined();

    // Search by date filters to 17/12 only.
    const searchInput = screen.getByLabelText('Tìm theo điểm đến hoặc #ID');
    fireEvent.change(searchInput, { target: { value: '17/12' } });
    expect(screen.getByText('Lịch nháp 17/12')).toBeDefined();
    expect(screen.queryByText('Lịch Đà Nẵng 18/12')).toBeNull();
  });

  describe('delete and share (DN-04)', () => {
    const listOf = (items: ItinerarySummaryDto[]) =>
      vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValueOnce({
        items, page: 1, pageSize: 20, totalCount: items.length,
      });

    it('offers delete only on the owner\'s single-day drafts', async () => {
      listOf([
        trip({ itineraryId: 301, title: 'Nháp của tôi', status: 'Draft' }),
        trip({ itineraryId: 302, title: 'Nháp được chia sẻ', status: 'Draft', canManage: false }),
        trip({ itineraryId: 303, title: 'Chuyến đã chốt', status: 'Active' }),
        trip({ itineraryId: 304, title: 'Ngày 1 chuyến dài', status: 'Draft', tripId: 9, dayNo: 1, dayCount: 2 }),
      ]);

      render(<MyItinerariesPage />);

      await screen.findByText('Nháp của tôi');
      expect(screen.getAllByRole('button', { name: /^Xóa bản nháp/ })).toHaveLength(1);
      expect(screen.getByRole('button', { name: 'Xóa bản nháp Nháp của tôi' })).toBeDefined();
    });

    it('deletes a draft after confirmation and takes it off the list', async () => {
      listOf([
        trip({ itineraryId: 301, title: 'Nháp của tôi', status: 'Draft' }),
        trip({ itineraryId: 303, title: 'Chuyến đã chốt', status: 'Active' }),
      ]);
      const remove = vi.spyOn(schedulingApi, 'deleteDraftItinerary').mockResolvedValueOnce(undefined);

      render(<MyItinerariesPage />);
      fireEvent.click(await screen.findByRole('button', { name: 'Xóa bản nháp Nháp của tôi' }));
      expect(remove).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }));

      await waitFor(() => expect(screen.queryByText('Nháp của tôi')).toBeNull());
      expect(remove).toHaveBeenCalledWith(301, { accessToken: 'traveler-token' });
      expect(screen.getByText('Chuyến đã chốt')).toBeDefined();
    });

    it('keeps the draft and shows why when the delete is refused', async () => {
      listOf([trip({ itineraryId: 301, title: 'Nháp của tôi', status: 'Draft' })]);
      vi.spyOn(schedulingApi, 'deleteDraftItinerary').mockRejectedValueOnce(
        new schedulingApi.ItineraryHttpError(422, 'Chỉ xóa được bản nháp chưa gắn với chuyến đi.', 'itinerary.invalid_state'),
      );

      render(<MyItinerariesPage />);
      fireEvent.click(await screen.findByRole('button', { name: 'Xóa bản nháp Nháp của tôi' }));
      fireEvent.click(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }));

      expect(await screen.findByText('Chỉ xóa được bản nháp chưa gắn với chuyến đi.')).toBeDefined();
      fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
      expect(screen.getByText('Nháp của tôi')).toBeDefined();
    });

    it('shares an owned itinerary into a chosen conversation', async () => {
      listOf([
        trip({ itineraryId: 301, title: 'Nháp của tôi', status: 'Draft' }),
        trip({ itineraryId: 302, title: 'Nháp được chia sẻ', status: 'Draft', canManage: false }),
      ]);
      vi.spyOn(travelGroupApi, 'fetchGroupConversations').mockResolvedValueOnce({ items: [], nextBeforeGroupId: null });
      vi.spyOn(chatGroupApi, 'fetchChatGroupConversations').mockResolvedValueOnce({
        items: [{
          groupId: 7, groupName: 'Hội đi biển', memberCount: 3, hostUserId: 1,
          lastMessage: null, lastMessageAtUtc: null, unreadCount: 0,
        }],
        nextBeforeGroupId: null,
      });
      vi.spyOn(directChatApi, 'fetchDirectConversations').mockRejectedValueOnce(new Error('offline'));
      const share = vi.spyOn(itinerarySharesApi, 'shareItinerary')
        .mockResolvedValueOnce({ shareId: '00000000-0000-4000-8000-000000000001', messageId: 5 });

      render(<MyItinerariesPage />);
      await screen.findByText('Nháp của tôi');
      expect(screen.getAllByRole('button', { name: /^Chia sẻ / })).toHaveLength(1);
      fireEvent.click(screen.getByRole('button', { name: 'Chia sẻ Nháp của tôi' }));
      fireEvent.click(await screen.findByLabelText(/Hội đi biển/));
      fireEvent.click(screen.getByRole('button', { name: 'Gửi bản sao vào cuộc trò chuyện' }));

      expect(await screen.findByText(/Đã gửi bản sao lịch trình vào/)).toBeDefined();
      expect(share).toHaveBeenCalledWith(expect.objectContaining({
        itineraryId: 301, conversationKind: 'chat_group', conversationId: 7,
      }));
    });
  });
});

describe('formatSchedule', () => {
  it('shows one date for a same-day trip', () => {
    expect(formatSchedule('2026-10-15T01:00:00Z', '2026-10-15T05:00:00Z')).toMatch(
      /15\/10.*08:00–12:00$/,
    );
  });

  it('shows both dates for a trip that crosses midnight', () => {
    const label = formatSchedule('2026-10-15T13:00:00Z', '2026-10-16T02:00:00Z');
    expect(label).toMatch(/15\/10.*20:00 – .*16\/10.*09:00$/);
  });

  it('returns null without a start', () => {
    expect(formatSchedule(null, null)).toBeNull();
  });
});
