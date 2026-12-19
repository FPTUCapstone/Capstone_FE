import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ServiceBookingRequestsView } from '../components/w103/ServiceBookingRequestsView';
import { ProviderBookingService } from '../services/providerBookingService';
import { ProviderCategoryProvider } from '../components/common/ProviderCategoryContext';
import { testBooking } from './testBooking';
const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
const { search } = vi.hoisted(() => ({ search: { value: '' } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }), useSearchParams: () => new URLSearchParams(search.value) }));
vi.mock('../services/providerBookingService', () => ({ ProviderBookingService: { fetchBookingRequests: vi.fn() } }));
beforeEach(() => { search.value = ''; vi.clearAllMocks(); vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({ items: [testBooking], totalCount: 41, page: 1, pageSize: 20 }); });
describe('UC78 applied request filters', () => {
  it.each([
    { outcomeAvailableAtUtc: undefined },
    { outcomeAvailableAtUtc: '2099-01-01T17:00:00Z' },
    { useStage: 'Active' },
    { useStage: 'Ready', serviceCategory: 'Restaurant' },
  ])('does not offer completion based on a past pickup date %o', async fields => {
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({
      items: [{ ...testBooking, status: 'Confirmed', ...fields }], totalCount: 1, page: 1, pageSize: 20,
    });
    render(<ServiceBookingRequestsView />);
    await screen.findAllByText('SR-9');
    expect(screen.queryByText(/^Ghi nhận KQ$/)).toBeNull();
    expect(screen.getAllByText('Sẵn sàng ghi nhận KQ')).toHaveLength(1);
  });

  it('offers completion for a legacy booking inside the server window', async () => {
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({
      items: [{ ...testBooking, status: 'Confirmed' }], totalCount: 1, page: 1, pageSize: 20,
    });
    render(<ServiceBookingRequestsView />);
    expect((await screen.findAllByText(/^Ghi nhận KQ$/)).length).toBeGreaterThan(0);
  });

  it('waits for Search and preserves applied filters when paging', async () => {
    render(<ServiceBookingRequestsView />);
    await screen.findAllByText('SR-9');
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'An' } });
    // Typing alone must not refetch the list (the 1-row call is the pending-count badge, not the list).
    const listCalls = () => vi.mocked(ProviderBookingService.fetchBookingRequests).mock.calls.filter(([filters]) => filters?.pageSize !== 1);
    expect(listCalls()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /^Tìm kiếm$/i }));
    await waitFor(() => expect(ProviderBookingService.fetchBookingRequests).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: 'An', page: 1 })));
    fireEvent.change(search, { target: { value: 'unapplied' } });
    fireEvent.click(await screen.findByRole('button', { name: /Trang sau/i }));
    await waitFor(() => expect(ProviderBookingService.fetchBookingRequests).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: 'An', page: 2 })));
  });
  it('shows the pending count on its tab and a reminder banner that switches to the pending filter', async () => {
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockImplementation(async (filters) =>
      filters?.pageSize === 1
        ? { items: [], totalCount: 3, page: 1, pageSize: 1 }
        : { items: [testBooking], totalCount: 1, page: 1, pageSize: 20 }
    );
    render(<ServiceBookingRequestsView />);
    await screen.findAllByText('SR-9');
    expect(await screen.findByText(/Có 3 yêu cầu đang chờ bạn xác nhận/i)).toBeDefined();
    expect(screen.getByLabelText('3 yêu cầu chờ xác nhận')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Xem yêu cầu chờ xác nhận/i }));
    await waitFor(() =>
      expect(ProviderBookingService.fetchBookingRequests).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'PendingConfirmation' })
      )
    );
    await waitFor(() => expect(screen.queryByText(/Có 3 yêu cầu đang chờ bạn xác nhận/i)).toBeNull());
  });
  it.each([
    ['Hotel', '/provider/stays', /Quản lý thông tin lưu trú/i, /Tạo \/ Chỉnh sửa dịch vụ & ảnh/i],
    ['Restaurant', '/provider/services', /Tạo \/ Chỉnh sửa dịch vụ & ảnh/i, /Quản lý thông tin lưu trú/i],
  ])('points the empty state of a %s provider to the right workspace', async (category, href, present, absent) => {
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    render(<ProviderCategoryProvider category={category}><ServiceBookingRequestsView /></ProviderCategoryProvider>);
    const link = await screen.findByRole('link', { name: present });
    expect(link.getAttribute('href')).toBe(href);
    expect(screen.queryByRole('link', { name: absent })).toBeNull();
  });
  it.each([
    ['Hotel', /khi thông tin lưu trú của bạn đang mở nhận yêu cầu/i],
    ['Restaurant', /khi dịch vụ của bạn đang hoạt động và đã mở lịch trống/i],
  ])('tells a %s provider with no requests yet where requests will come from, not that filters match nothing', async (category, subtitle) => {
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    render(<ProviderCategoryProvider category={category}><ServiceBookingRequestsView /></ProviderCategoryProvider>);
    const heading = await screen.findByRole('heading', { name: 'Chưa có yêu cầu đặt dịch vụ nào' });
    expect(screen.getByText(subtitle)).toBeDefined();
    expect(screen.queryByText(/phù hợp với điều kiện tìm kiếm hoặc bộ lọc hiện tại/i)).toBeNull();
    // The empty-state panel must not offer a filter reset (the toolbar reset icon is a separate control).
    expect(within(heading.parentElement as HTMLElement).queryByRole('button', { name: /Đặt lại bộ lọc/i })).toBeNull();
  });
  it('keeps the no-match message and reset action when an applied filter returns nothing', async () => {
    render(<ServiceBookingRequestsView />);
    await screen.findAllByText('SR-9');
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'nobody' } });
    fireEvent.click(screen.getByRole('button', { name: /^Tìm kiếm$/i }));
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy yêu cầu đặt dịch vụ nào' })).toBeDefined();
    expect(screen.getByText(/phù hợp với điều kiện tìm kiếm hoặc bộ lọc hiện tại/i)).toBeDefined();
    expect(screen.queryByText('Chưa có yêu cầu đặt dịch vụ nào')).toBeNull();
    const emptyHeading = screen.getByRole('heading', { name: 'Không tìm thấy yêu cầu đặt dịch vụ nào' });
    fireEvent.click(within(emptyHeading.parentElement as HTMLElement).getByRole('button', { name: /Đặt lại bộ lọc/i }));
    await waitFor(() => expect(ProviderBookingService.fetchBookingRequests).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: '', page: 1 })));
  });
  it('shows the Vietnamese no-requests-yet copy', async () => {
    window.localStorage.clear();
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    render(<ProviderCategoryProvider category="Restaurant"><ServiceBookingRequestsView /></ProviderCategoryProvider>);
    expect(await screen.findByRole('heading', { name: 'Chưa có yêu cầu đặt dịch vụ nào' })).toBeDefined();
    expect(screen.getByText('Yêu cầu của khách sẽ hiện ở đây khi dịch vụ của bạn đang hoạt động và đã mở lịch trống.')).toBeDefined();
    expect(screen.queryByText(/bộ lọc hiện tại/)).toBeNull();
  });
  it('renders retrieval errors and allows retry', async () => {
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockRejectedValueOnce(new Error('offline'));
    render(<ServiceBookingRequestsView />);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));
    await screen.findAllByText('SR-9');
  });
  describe('prepaid statuses (TM-231 S3)', () => {
    it.each([
      ['AwaitingPayment', 'Chờ thanh toán'],
      ['PaymentExpired', 'Hết hạn thanh toán'],
    ])('lists %s as a status filter option', async (_status, label) => {
      render(<ServiceBookingRequestsView />);
      await screen.findAllByText('SR-9');
      fireEvent.click(screen.getByRole('combobox', { name: /Trạng thái yêu cầu/i }));
      expect(screen.getByRole('option', { name: new RegExp(label, 'i') })).toBeDefined();
    });
    it.each(['AwaitingPayment', 'PaymentExpired'])('accepts ?status=%s from the address and asks the service for it', async (status) => {
      search.value = `status=${status}`;
      render(<ServiceBookingRequestsView />);
      await screen.findAllByText('SR-9');
      await waitFor(() => expect(ProviderBookingService.fetchBookingRequests).toHaveBeenCalledWith(expect.objectContaining({ status })));
    });
    it.each([
      ['AwaitingPayment', 'Chờ thanh toán'],
      ['PaymentExpired', 'Hết hạn thanh toán'],
    ])('renders a %s row with its own badge', async (status, label) => {
      vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({ items: [{ ...testBooking, status } as never], totalCount: 1, page: 1, pageSize: 20 });
      render(<ServiceBookingRequestsView />);
      await screen.findAllByText('SR-9');
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    });
  });
});
