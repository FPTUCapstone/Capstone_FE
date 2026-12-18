import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => ({ status: 'authenticated', context: { userId: 10, role: 'Traveler', fullName: 'Mai', email: 'mai@x.vn', accessToken: 't' } }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));
vi.mock('./TravelServicesTabs', () => ({ TravelServicesTabs: () => null }));
vi.mock('@/features/stays/TravelerStays', () => ({ StayRequestList: () => null }));
vi.mock('./commercialServiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./commercialServiceApi')>()),
  listTravelerServiceBookings: vi.fn(),
  getTravelerServiceBooking: vi.fn(),
  answerServiceSuggestion: vi.fn(),
  commercialServiceRequest: vi.fn(),
}));
import { answerServiceSuggestion, commercialServiceRequest, listTravelerServiceBookings, type TravelerServiceBookingItem } from './commercialServiceApi';
import { TravelerServiceRequestsPage } from './TravelerServiceRequestsPage';

const rejected = (over: Partial<TravelerServiceBookingItem> = {}): TravelerServiceBookingItem => ({
  id: 41, requestCode: 'SR-41', serviceName: 'Bàn tối', status: 'Rejected', startsAt: '2026-12-25T12:00:00Z', quantity: 4,
  estimatedAmount: 800000, serviceCategory: 'Restaurant', providerName: 'Quán Biển', rejectionReason: 'Hết bàn 19:00',
  suggestedStartAtUtc: '2026-12-25T13:30:00Z', suggestionValidUntilUtc: '2026-12-24T10:00:00Z', suggestedAmount: 900000, ...over,
});

beforeEach(() => { vi.resetAllMocks(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Traveler answers a suggested time (restaurant)', () => {
  it('shows the suggested time with its deadline and accepts it once with one idempotency key', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([rejected()]);
    vi.mocked(answerServiceSuggestion).mockResolvedValue({ id: 42, requestCode: 'SR-42', status: 'Confirmed', estimatedAmount: 800000 });
    render(<TravelerServiceRequestsPage tab="Restaurant" />);
    expect(await screen.findByText(/Nhà cung cấp đề xuất 20:30/)).toBeDefined();
    expect(screen.getByText(/Đồng ý trước/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý giờ này' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('900.000');
    expect(dialog.textContent).toContain('+100.000');
    expect(answerServiceSuggestion).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý và tạo đơn mới' }));
    await waitFor(() => expect(answerServiceSuggestion).toHaveBeenCalledTimes(1));
    const [id, answer, key, expected] = vi.mocked(answerServiceSuggestion).mock.calls[0];
    expect([id, answer, expected]).toEqual([41, 'accept', 900000]);
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByText(/Đã tạo đơn mới SR-42/)).toBeDefined();
  });

  it('reuses the key when the first attempt failed, so a retry cannot book twice', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([rejected()]);
    vi.mocked(answerServiceSuggestion).mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ id: 42, requestCode: 'SR-42', status: 'Confirmed', estimatedAmount: 800000 });
    render(<TravelerServiceRequestsPage tab="Restaurant" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Đồng ý giờ này' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Đồng ý và tạo đơn mới' }));
    await waitFor(() => expect(answerServiceSuggestion).toHaveBeenCalledTimes(1));
    fireEvent.click(await screen.findByRole('button', { name: 'Đồng ý giờ này' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Đồng ý và tạo đơn mới' }));
    await waitFor(() => expect(answerServiceSuggestion).toHaveBeenCalledTimes(2));
    const keys = vi.mocked(answerServiceSuggestion).mock.calls.map((call) => call[2]);
    expect(keys[0]).toBe(keys[1]);
  });

  it('does not offer anything when the server reports no open suggestion', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([rejected({ suggestedStartAtUtc: null, suggestionValidUntilUtc: null })]);
    render(<TravelerServiceRequestsPage tab="Restaurant" />);
    expect(await screen.findByText(/Hết bàn 19:00/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Đồng ý giờ này' })).toBeNull();
  });
});

describe('Recorded no-show (restaurant)', () => {
  it('keeps the service record so the traveler can contest the no-show', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([rejected({ status: 'NoShow', rejectionReason: null,
      suggestedStartAtUtc: null, hasServiceUse: true })]);
    vi.mocked(commercialServiceRequest).mockResolvedValue([{ id: 41, name: 'Bàn tối', version: 'v', actions: ['contest'],
      state: { stage: 'NoShow', vehicle: false, restaurant: true, security: 0, balance: 800000, deduction: 0, bill: 0, entries: [] } }]);
    render(<TravelerServiceRequestsPage tab="Restaurant" />);
    expect(await screen.findByText('Đã ghi nhận khách không đến')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Phản đối ghi nhận vắng mặt' })).toBeDefined();
  });
});
