import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ServiceBookingRequestsView } from '../components/w103/ServiceBookingRequestsView';
import { ProviderBookingService } from '../services/providerBookingService';
import { ProviderCategoryProvider } from '../components/common/ProviderCategoryContext';
import { ProviderLocaleProvider } from '../components/common/ProviderLocaleContext';
import { testBooking } from './testBooking';
const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
const { search } = vi.hoisted(() => ({ search: { value: '' } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }), useSearchParams: () => new URLSearchParams(search.value) }));
vi.mock('../services/providerBookingService', () => ({ ProviderBookingService: { fetchBookingRequests: vi.fn() } }));
beforeEach(() => { search.value = ''; vi.clearAllMocks(); vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({ items: [testBooking], totalCount: 41, page: 1, pageSize: 20 }); });
describe('UC78 applied request filters', () => {
  it('waits for Search and preserves applied filters when paging', async () => {
    render(<ServiceBookingRequestsView />);
    await screen.findAllByText('SR-9');
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'An' } });
    // Typing alone must not refetch the list (the 1-row call is the pending-count badge, not the list).
    const listCalls = () => vi.mocked(ProviderBookingService.fetchBookingRequests).mock.calls.filter(([filters]) => filters?.pageSize !== 1);
    expect(listCalls()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /^Search$/i }));
    await waitFor(() => expect(ProviderBookingService.fetchBookingRequests).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: 'An', page: 1 })));
    fireEvent.change(search, { target: { value: 'unapplied' } });
    fireEvent.click(await screen.findByRole('button', { name: /Next page/i }));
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
    expect(await screen.findByText(/3 request\(s\) are waiting/i)).toBeDefined();
    expect(screen.getByLabelText('3 pending requests')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Review pending requests/i }));
    await waitFor(() =>
      expect(ProviderBookingService.fetchBookingRequests).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'PendingConfirmation' })
      )
    );
    await waitFor(() => expect(screen.queryByText(/3 request\(s\) are waiting/i)).toBeNull());
  });
  it.each([
    ['Hotel', '/provider/stays', /Manage your stay listing/i, /Manage Services & Photos/i],
    ['Restaurant', '/provider/services', /Manage Services & Photos/i, /Manage your stay listing/i],
  ])('points the empty state of a %s provider to the right workspace', async (category, href, present, absent) => {
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    render(<ProviderCategoryProvider category={category}><ServiceBookingRequestsView /></ProviderCategoryProvider>);
    const link = await screen.findByRole('link', { name: present });
    expect(link.getAttribute('href')).toBe(href);
    expect(screen.queryByRole('link', { name: absent })).toBeNull();
  });
  it.each([
    ['Hotel', /once your stay listing is open to requests/i],
    ['Restaurant', /once your services are active and have published availability/i],
  ])('tells a %s provider with no requests yet where requests will come from, not that filters match nothing', async (category, subtitle) => {
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    render(<ProviderCategoryProvider category={category}><ServiceBookingRequestsView /></ProviderCategoryProvider>);
    expect(await screen.findByRole('heading', { name: 'No booking requests yet' })).toBeDefined();
    expect(screen.getByText(subtitle)).toBeDefined();
    expect(screen.queryByText(/match your current filter/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Reset filters/i })).toBeNull();
  });
  it('keeps the no-match message and reset action when an applied filter returns nothing', async () => {
    render(<ServiceBookingRequestsView />);
    await screen.findAllByText('SR-9');
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'nobody' } });
    fireEvent.click(screen.getByRole('button', { name: /^Search$/i }));
    expect(await screen.findByRole('heading', { name: 'No Booking Requests Found' })).toBeDefined();
    expect(screen.getByText(/match your current filter/i)).toBeDefined();
    expect(screen.queryByText('No booking requests yet')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Reset filters/i }));
    await waitFor(() => expect(ProviderBookingService.fetchBookingRequests).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: '', page: 1 })));
  });
  it('shows the Vietnamese no-requests-yet copy in the default provider locale', async () => {
    window.localStorage.clear();
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    render(<ProviderLocaleProvider defaultLocale="vi"><ProviderCategoryProvider category="Restaurant"><ServiceBookingRequestsView /></ProviderCategoryProvider></ProviderLocaleProvider>);
    expect(await screen.findByRole('heading', { name: 'Chưa có yêu cầu đặt dịch vụ nào' })).toBeDefined();
    expect(screen.getByText('Yêu cầu của khách sẽ hiện ở đây khi dịch vụ của bạn đang hoạt động và đã mở lịch trống.')).toBeDefined();
    expect(screen.queryByText(/bộ lọc hiện tại/)).toBeNull();
  });
  it('renders retrieval errors and allows retry', async () => {
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockRejectedValueOnce(new Error('offline'));
    render(<ServiceBookingRequestsView />);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    await screen.findAllByText('SR-9');
  });
  describe('prepaid statuses (TM-231 S3)', () => {
    it.each([
      ['AwaitingPayment', 'Awaiting payment'],
      ['PaymentExpired', 'Payment expired'],
    ])('lists %s as a status filter option', async (_status, label) => {
      render(<ServiceBookingRequestsView />);
      await screen.findAllByText('SR-9');
      fireEvent.click(screen.getByRole('combobox', { name: /Status/i }));
      expect(screen.getByRole('option', { name: new RegExp(label, 'i') })).toBeDefined();
    });
    it.each(['AwaitingPayment', 'PaymentExpired'])('accepts ?status=%s from the address and asks the service for it', async (status) => {
      search.value = `status=${status}`;
      render(<ServiceBookingRequestsView />);
      await screen.findAllByText('SR-9');
      await waitFor(() => expect(ProviderBookingService.fetchBookingRequests).toHaveBeenCalledWith(expect.objectContaining({ status })));
    });
    it.each([
      ['AwaitingPayment', 'Awaiting payment'],
      ['PaymentExpired', 'Payment expired'],
    ])('renders a %s row with its own badge', async (status, label) => {
      vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({ items: [{ ...testBooking, status } as never], totalCount: 1, page: 1, pageSize: 20 });
      render(<ServiceBookingRequestsView />);
      await screen.findAllByText('SR-9');
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    });
  });
});
