import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ServiceBookingRequestsView } from '../components/w103/ServiceBookingRequestsView';
import { ProviderBookingService } from '../services/providerBookingService';
import { ProviderCategoryProvider } from '../components/common/ProviderCategoryContext';
import { testBooking } from './testBooking';
const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }), useSearchParams: () => new URLSearchParams() }));
vi.mock('../services/providerBookingService', () => ({ ProviderBookingService: { fetchBookingRequests: vi.fn() } }));
beforeEach(() => { vi.clearAllMocks(); vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({ items: [testBooking], totalCount: 41, page: 1, pageSize: 20 }); });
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
  it('renders retrieval errors and allows retry', async () => {
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockRejectedValueOnce(new Error('offline'));
    render(<ServiceBookingRequestsView />);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    await screen.findAllByText('SR-9');
  });
});
