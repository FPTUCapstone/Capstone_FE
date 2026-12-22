import { webcrypto } from 'node:crypto';
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { AuthStorage } from '@/features/auth/session/authSession';
import { WorkspaceNotificationBell } from '@/features/notifications/WorkspaceNotificationBell';
import { ProviderStays } from '../ProviderStays';
import { StaffStayClaims } from '../StayOwnership';
import { ItineraryStays, StayDetail, StayRequestList } from '../TravelerStays';
import * as stayApi from '../stayApi';

const mock = vi.hoisted(() => ({
  push: vi.fn(),
  markRead: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mock.push }) }));
vi.mock('@/features/notifications/useNotificationInbox', () => ({
  useNotificationInbox: () => ({
    items: [{
      id: 5,
      type: 'StayInquiryResponded',
      title: 'Cơ sở phản hồi yêu cầu lưu trú',
      body: 'Xem phản hồi',
      relatedEntityType: 'StayInquiry',
      relatedEntityId: 101,
      createdAtUtc: '2026-11-29T00:00:00Z',
      isRead: false,
    }],
    unreadCount: 1,
    markRead: mock.markRead,
    refresh: vi.fn(),
  }),
}));

const facility: stayApi.StayFacility = {
  poiId: 367,
  name: 'Cơ sở thử nghiệm TM-77',
  address: 'Hội An',
  latitude: 15.8801,
  longitude: 108.338,
  description: 'Fixture QA',
  published: true,
  acceptingRequests: true,
};

const inquiry = (id: number, fields?: Partial<stayApi.StayInquiry>): stayApi.StayInquiry => ({
  id,
  poiId: facility.poiId,
  facilityName: `Yêu cầu mẫu ${id}`,
  itineraryId: 9,
  arrival: '2030-01-06',
  departure: '2030-01-07',
  guests: 2,
  contactName: 'Khách thử nghiệm',
  contact: 'traveler-a@example.test',
  note: null,
  canUseStartPoint: true,
  status: 'Sent',
  reply: null,
  ...fields,
});

function fillDates(arrival = '2030-01-06', departure = '2030-01-07') {
  fireEvent.change(screen.getByLabelText(/Ngày nhận dự kiến/i), { target: { value: arrival } });
  fireEvent.change(screen.getByLabelText(/Ngày trả dự kiến/i), { target: { value: departure } });
}

function sendButton() {
  return screen.getByRole('button', { name: /Gửi yêu cầu lưu trú/i });
}

function inputs() {
  return sendButton().closest('form')!;
}

function postCalls(api: MockInstance<typeof stayApi.stayRequest>) {
  return api.mock.calls.filter(([, init]) => init?.method === 'POST');
}

function postKey(call: [string, RequestInit?]) {
  return new Headers(call[1]?.headers).get('Idempotency-Key');
}

function acceptTraveler(userId: number, name: string, email: string) {
  AuthStorage.accept({
    userId,
    role: 'Traveler',
    fullName: name,
    email,
    status: 'Active',
    accessToken: `synthetic-test-access-token-${userId}`,
    accessTokenExpiresAtUtc: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  }, false);
}

describe('TM-77 Web acceptance probes', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    vi.stubGlobal('crypto', webcrypto);
    mock.push.mockClear();
    mock.markRead.mockReset().mockResolvedValue(true);
    acceptTraveler(1, 'Khách A', 'traveler-a@example.test');
  });

  afterEach(() => {
    cleanup();
    AuthStorage.clear();
    vi.unstubAllGlobals();
  });

  it('blocks duplicate in-flight clicks and preserves the key on same-page retry after a lost response', async () => {
    let fail!: (reason: Error) => void;
    const pending = new Promise((_, reject) => { fail = reject; });
    const api = vi.spyOn(stayApi, 'stayRequest')
      .mockResolvedValueOnce(facility).mockReturnValueOnce(pending)
      .mockResolvedValueOnce(inquiry(101));
    render(<StayDetail poiId={facility.poiId} itineraryId={9} />);
    await screen.findByRole('heading', { name: facility.name });
    fillDates();
    const form = inputs();
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    await waitFor(() => expect(postCalls(api)).toHaveLength(1));
    await act(async () => fail(new Error('timeout synthetic')));
    expect(screen.getByRole('alert').textContent).toContain('Không thể xử lý yêu cầu lưu trú.');
    fireEvent.click(sendButton());
    await screen.findByText(/Yêu cầu #101/i);
    const [first, retry] = postCalls(api);
    expect(postKey(first)).toBeTruthy();
    expect(postKey(retry)).toEqual(postKey(first));
    expect(retry[1]?.body).toBe(first[1]?.body);
  });

  it('keeps the same key on reload after the response was lost', async () => {
    const api = vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce(facility)
      .mockRejectedValueOnce(new Error('timeout synthetic'))
      .mockResolvedValueOnce(facility).mockResolvedValueOnce(inquiry(102));
    const original = render(<StayDetail poiId={facility.poiId} itineraryId={9} />);
    await screen.findByRole('heading', { name: facility.name });
    fillDates();
    fireEvent.click(sendButton());
    await screen.findByText('Không thể xử lý yêu cầu lưu trú. Vui lòng thử lại.');
    original.unmount();
    render(<StayDetail poiId={facility.poiId} itineraryId={9} />);
    await screen.findByRole('heading', { name: facility.name });
    fillDates();
    fireEvent.click(sendButton());
    await screen.findByText(/Yêu cầu #102/i);
    const [first, retry] = postCalls(api);
    expect(retry[1]?.body).toEqual(first[1]?.body);
    expect(postKey(retry)).toEqual(postKey(first));
    expect(JSON.stringify(localStorage)).not.toContain('traveler-a@example.test');
  });

  it('blocks same-day dates and malformed contact before an inquiry reaches the API', async () => {
    const api = vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce(facility);
    render(<StayDetail poiId={facility.poiId} />);
    await screen.findByRole('heading', { name: facility.name });
    fillDates('2030-01-06', '2030-01-06');
    fireEvent.submit(inputs());
    await screen.findByText(/Ngày trả.*sau ngày nhận/i);
    fillDates();
    fireEvent.change(screen.getByLabelText(/Email hoặc số điện thoại/i), { target: { value: 'abc' } });
    fireEvent.submit(inputs());
    await screen.findByText(/Vui lòng nhập email hoặc số điện thoại hợp lệ/i);
    expect(postCalls(api)).toHaveLength(0);
  });

  it('loads older traveler requests and filters on the server before pagination', async () => {
    const firstPage = Array.from({ length: 30 }, (_, offset) => inquiry(100 - offset));
    const api = vi.spyOn(stayApi, 'stayRequest').mockImplementation(async (path) =>
      path.includes('beforeId') || path.includes('status=Replied')
        ? [inquiry(70, { status: 'Replied' })] : firstPage);
    render(<StayRequestList />);
    await screen.findByRole('heading', { name: 'Yêu cầu mẫu 71' });
    fireEvent.click(screen.getByRole('button', { name: /Xem thêm yêu cầu/i }));
    await screen.findByRole('heading', { name: 'Yêu cầu mẫu 70' });
    expect(api.mock.calls.map(([path]) => path)).toContain('/traveler/stay-inquiries?beforeId=71');
    fireEvent.click(screen.getByRole('button', { name: 'Cơ sở đã phản hồi' }));
    await screen.findByRole('heading', { name: 'Yêu cầu mẫu 70' });
    expect(screen.queryByRole('heading', { name: 'Yêu cầu mẫu 71' })).toBeNull();
    expect(api.mock.calls.map(([path]) => path)).toContain('/traveler/stay-inquiries?status=Replied');
  });

  it('fills a vacancy in the pending Staff queue from the next older page', async () => {
    const firstPage = Array.from({ length: 30 }, (_, offset) => ({
      id: 100 - offset,
      facilityName: `Cơ sở chờ duyệt ${100 - offset}`,
      applicant: 'Người đại diện QA',
      email: 'staff-claim@example.test',
      evidence: 'Dữ liệu kiểm thử',
      status: 'Pending',
      reviewNote: null,
    }));
    const api = vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce({ ...firstPage[0], status: 'Rejected' })
      .mockResolvedValueOnce([{ ...firstPage[0], id: 70, facilityName: 'Cơ sở chờ duyệt 70' }]);
    render(<StaffStayClaims />);
    const claim = (await screen.findByRole('heading', { name: 'Cơ sở chờ duyệt 100' })).closest('form')!;
    await screen.findByRole('heading', { name: 'Cơ sở chờ duyệt 71' });
    fireEvent.change(claim.querySelector('select')!, { target: { value: 'reject' } });
    fireEvent.change(claim.querySelector('textarea')!, { target: { value: 'Không đủ giấy tờ' } });
    fireEvent.submit(claim);
    await screen.findByRole('heading', { name: 'Cơ sở chờ duyệt 70' });
    expect(screen.queryByRole('heading', { name: 'Cơ sở chờ duyệt 100' })).toBeNull();
    expect(api.mock.calls.map(([path]) => path)).toEqual([
      '/api/admin/stay-ownership-claims', '/api/admin/stay-ownership-claims/100/review',
      '/api/admin/stay-ownership-claims?beforeId=71',
    ]);
  });

  it('allows the Hotel Operator to load older inquiries with a beforeId cursor', async () => {
    const firstPage = Array.from({ length: 30 }, (_, offset) => inquiry(100 - offset));
    const api = vi.spyOn(stayApi, 'stayRequest').mockImplementation(async (path) => {
      if (path === '/api/provider/stays/listings') return [];
      if (path.includes('?beforeId=')) return [inquiry(70)];
      return firstPage;
    });
    render(<ProviderStays />);
    await screen.findByText('Yêu cầu mẫu 71');
    fireEvent.click(screen.getByRole('button', { name: 'Xem thêm yêu cầu' }));
    await screen.findByText('Yêu cầu mẫu 70');
    expect(api.mock.calls.map(([path]) => path)).toContain('/api/provider/stays/inquiries?beforeId=71');
  });

  it('clears the prior inquiry immediately when opening another and keeps it hidden after a 404', async () => {
    let deny!: (error: Error) => void;
    const next = new Promise<never>((_, reject) => { deny = reject; });
    vi.spyOn(stayApi, 'stayRequest').mockImplementation((path) => {
      if (path === '/api/provider/commercial-services/manage') return Promise.resolve([]);
      if (path.endsWith('/101')) return Promise.resolve(inquiry(101));
      return next;
    });
    const view = render(<ProviderStays requestId={101} />);
    await screen.findByText('traveler-a@example.test');

    view.rerender(<ProviderStays requestId={102} />);
    expect(screen.queryByText('traveler-a@example.test')).toBeNull();
    await act(async () => deny(new stayApi.StayRequestError('Không tìm thấy dữ liệu.', 404)));
    expect(screen.getByRole('alert').textContent).toContain('Không tìm thấy dữ liệu.');
    expect(screen.queryByText('traveler-a@example.test')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Gửi phản hồi' })).toBeNull();
  });

  it('requests the provider status before pagination and retains it on the next page', async () => {
    const api = vi.spyOn(stayApi, 'stayRequest').mockImplementation(async (path) => {
      if (path.endsWith('/listings')) return [];
      if (path.includes('beforeId=41')) return [inquiry(40, { status: 'Replied' })];
      if (path.includes('status=Replied')) {
        return Array.from({ length: 30 }, (_, offset) => inquiry(70 - offset, { status: 'Replied' }));
      }
      return Array.from({ length: 30 }, (_, offset) => inquiry(100 - offset));
    });
    render(<ProviderStays />);
    await screen.findByText('Yêu cầu mẫu 100');
    fireEvent.click(screen.getByRole('button', { name: 'Cơ sở đã phản hồi' }));
    await screen.findByText('Yêu cầu mẫu 70');
    expect(screen.queryByText('Yêu cầu mẫu 100')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Xem thêm yêu cầu' }));
    await screen.findByText('Yêu cầu mẫu 40');
    expect(api.mock.calls.map(([path]) => path)).toContain('/api/provider/stays/inquiries?status=Replied&beforeId=41');
  });

  it('lists additional verified properties using the property ID as cursor', async () => {
    const api = vi.spyOn(stayApi, 'stayRequest').mockImplementation(async (path) => {
      if (path.endsWith('/listings')) {
        return Array.from({ length: 30 }, (_, index) => ({
          ...facility, poiId: 100 - index, name: `Cơ sở ${100 - index}`,
        }));
      }
      if (path.endsWith('/listings?beforeId=71')) return [{ ...facility, poiId: 70, name: 'Cơ sở 70' }];
      return [];
    });
    render(<ProviderStays />);
    fireEvent.click(screen.getByRole('tab', { name: 'Hồ sơ cơ sở lưu trú' }));
    await screen.findByText('Cơ sở 71');
    fireEvent.click(screen.getByRole('button', { name: 'Xem thêm cơ sở' }));
    await screen.findByText('Cơ sở 70');
    expect(api.mock.calls.map(([path]) => path)).toContain('/api/provider/stays/listings?beforeId=71');
  });

  it('requires a Traveler session on a fresh private inquiry link', async () => {
    const api = vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce({} as stayApi.StayInquiry);
    AuthStorage.clear();
    const refresh = vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    try {
      render(<StayRequestList requestId={101} />);
      expect((await screen.findByRole('link', { name: 'Đăng nhập Du khách' })).getAttribute('href'))
        .toBe('/sign-in?returnUrl=%2Fstays%2Frequests%3FrequestId%3D101');
      expect(api).not.toHaveBeenCalled();
    } finally {
      refresh.unstubAllGlobals();
    }
  });

  it('hides old details immediately when the current Traveler logs out', async () => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce(inquiry(101));
    render(<StayRequestList requestId={101} />);
    await screen.findByText('traveler-a@example.test');
    act(() => AuthStorage.clear());
    expect(screen.getByRole('link', { name: 'Đăng nhập Du khách' })).toBeTruthy();
    expect(screen.queryByText('traveler-a@example.test')).toBeNull();
  });

  it('loads only the next Traveler\'s inquiries on account switch', async () => {
    const api = vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce(inquiry(101))
      .mockResolvedValueOnce(inquiry(101, { contact: 'traveler-b@example.test' }));
    render(<StayRequestList requestId={101} />);
    await screen.findByText('traveler-a@example.test');
    act(() => acceptTraveler(2, 'Khách B', 'traveler-b@example.test'));
    expect(screen.queryByText('traveler-a@example.test')).toBeNull();
    await screen.findByText('traveler-b@example.test');
    expect(api).toHaveBeenCalledTimes(2);
  });

  it('offers the independent start action for a stay that stopped accepting inquiries', async () => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce({ ...facility, acceptingRequests: false });
    render(<StayDetail poiId={facility.poiId} />);
    await screen.findByRole('heading', { name: facility.name });
    expect(screen.queryByRole('button', { name: /Gửi yêu cầu lưu trú/i })).toBeNull();
    expect(screen.getAllByRole('link', { name: /Dùng làm điểm xuất phát/i })[0].getAttribute('href'))
      .toBe('/plan?stayPoiId=367');
  });

  it('lists stay suggestions without the postal code in the address (QA-22)', async () => {
    vi.spyOn(stayApi, 'stayRequest')
      .mockResolvedValueOnce([{ ...facility, address: '5 Trần Phú, Hải Châu, Đà Nẵng, 550000, Việt Nam' }])
      .mockResolvedValueOnce([]);
    render(<ItineraryStays itineraryId={9} defaultExpanded />);
    expect(await screen.findByText('5 Trần Phú, Hải Châu, Đà Nẵng, Việt Nam')).toBeDefined();
    expect(screen.queryByText(/550000/)).toBeNull();
  });

  it('removes private request content from the itinerary after logout', async () => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce([]).mockResolvedValueOnce([inquiry(101)]);
    render(<ItineraryStays itineraryId={9} />);
    await screen.findByText('Yêu cầu mẫu 101');
    expect(screen.getByRole('link', { name: 'Chi tiết yêu cầu' }).getAttribute('href'))
      .toBe('/stays/requests?requestId=101&itineraryId=9');
    act(() => AuthStorage.clear());
    expect(screen.queryByText('Yêu cầu mẫu 101')).toBeNull();
  });

  it.each([[95, 181], [0, 0]])('does not offer a start action at %s,%s', async (latitude, longitude) => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce({ ...facility, latitude, longitude });
    render(<StayDetail poiId={facility.poiId} />);
    await screen.findByRole('heading', { name: facility.name });
    expect(screen.queryByRole('link', { name: /Dùng làm điểm xuất phát/i })).toBeNull();
  });

  it.each([
    ['Traveler', '/stays/requests?requestId=101'],
    ['ServiceProvider', '/provider/stays?requestId=101'],
  ] as const)('marks the inquiry notice read and opens its detail for %s', async (role, destination) => {
    render(<WorkspaceNotificationBell role={role} />);
    fireEvent.click(screen.getByRole('button', { name: 'Thông báo' }));
    fireEvent.click(screen.getByRole('button', { name: /Cơ sở phản hồi yêu cầu lưu trú/ }));
    await waitFor(() => expect(mock.push).toHaveBeenCalledWith(destination));
    expect(mock.markRead).toHaveBeenCalledWith(5);
    expect(mock.markRead.mock.invocationCallOrder[0]).toBeLessThan(mock.push.mock.invocationCallOrder[0]);
  });
});
