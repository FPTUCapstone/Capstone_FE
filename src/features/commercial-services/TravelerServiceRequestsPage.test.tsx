import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => ({ status: 'authenticated', context: { userId: 10, role: 'Traveler', fullName: 'Mai', email: 'mai@x.vn', accessToken: 't' } }),
}));
vi.mock('./TravelServicesTabs', () => ({ TravelServicesTabs: () => null }));
vi.mock('./commercialServiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./commercialServiceApi')>()),
  listTravelerServiceBookings: vi.fn(),
  cancelTravelerServiceBooking: vi.fn(),
  syncTravelerServicePayment: vi.fn(),
}));
import { listTravelerServiceBookings, SERVICE_BOOKING_STATUS_LABELS, syncTravelerServicePayment, type TravelerServiceBookingItem } from './commercialServiceApi';
import { TravelerServiceRequestsPage } from './TravelerServiceRequestsPage';

const item = (over: Partial<TravelerServiceBookingItem> = {}): TravelerServiceBookingItem => ({
  id: 31, requestCode: 'SR-31', serviceName: 'Honda Vision', status: 'PendingConfirmation', startsAt: '2026-12-20T02:00:00Z', quantity: 1,
  estimatedAmount: 300000, serviceCategory: 'Vehicle', providerName: 'Hub xe', ...over,
});
beforeEach(() => { vi.resetAllMocks(); });
afterEach(() => cleanup());

describe('Traveler Web: prepaid service bookings, read-only (TM-231 D-1)', () => {
  it('labels the prepaid statuses in Vietnamese', () => {
    expect(SERVICE_BOOKING_STATUS_LABELS.AwaitingPayment).toBe('Chờ thanh toán');
    expect(SERVICE_BOOKING_STATUS_LABELS.PaymentExpired).toBe('Hết hạn thanh toán');
  });

  it('shows an awaiting-payment booking with the amount and deadline but no payment, cancel or offer action', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({
      status: 'AwaitingPayment', paymentPolicy: 'Full', amountDueOnline: 300000, amountPaid: 0, paymentStatus: 'Unpaid', paymentDeadline: '2026-12-11T10:00:00Z',
    })]);
    render(<TravelerServiceRequestsPage />);
    expect(await screen.findByText('Chờ thanh toán')).toBeDefined();
    expect(screen.getByText(/Cần thanh toán .*300\.000.* trước/)).toBeDefined();
    expect(screen.getByText(/ứng dụng TripMate/)).toBeDefined();
    expect(screen.queryByRole('button', { name: /hủy|thanh toán|hoàn|báo giá/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /thanh toán/i })).toBeNull();
  });

  it('shows a payment-expired booking as ended', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({ status: 'PaymentExpired', paymentPolicy: 'Full', amountDueOnline: 300000 })]);
    render(<TravelerServiceRequestsPage />);
    expect(await screen.findByText('Hết hạn thanh toán')).toBeDefined();
    expect(screen.queryByText(/Cần thanh toán/)).toBeNull();
  });

  it.each([
    ['Pending', /Đối tác đang hoàn .*300\.000.* cho bạn/],
    ['Completed', /Đã hoàn .*300\.000/],
  ] as const)('shows a %s refund as a read-only line', async (refundStatus, text) => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({ status: 'Cancelled', amountPaid: 300000, paymentStatus: 'Paid', refundStatus, refundAmount: 300000 })]);
    render(<TravelerServiceRequestsPage />);
    expect(await screen.findByText(text)).toBeDefined();
    expect(screen.queryByRole('button', { name: /hủy|thanh toán|hoàn|báo giá/i })).toBeNull();
  });

  it('shows nothing extra for a pay-at-venue booking and keeps cancel only while pending', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item(), item({ id: 32, requestCode: 'SR-32', status: 'Confirmed' })]);
    render(<TravelerServiceRequestsPage />);
    await screen.findByText('SR-31');
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Hủy yêu cầu' })).toHaveLength(1));
    expect(screen.queryByText(/Cần thanh toán|Đối tác đang hoàn|Đã hoàn/)).toBeNull();
  });
});

describe('Traveler Web: coming back from the payOS checkout (TM-231 acceptance F5)', () => {
  it('checks the payment once, confirms it and refreshes the list', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item()]);
    vi.mocked(syncTravelerServicePayment).mockResolvedValue({ bookingId: 31, status: 'Confirmed', paymentStatus: 'Paid', amountPaid: 300000 } as never);
    render(<TravelerServiceRequestsPage paymentReturn={{ result: 'return', bookingId: 31 }} />);
    expect(await screen.findByText(/Thanh toán thành công/)).toBeDefined();
    expect(syncTravelerServicePayment).toHaveBeenCalledTimes(1);
    expect(syncTravelerServicePayment).toHaveBeenCalledWith(31);
    await waitFor(() => expect(listTravelerServiceBookings).toHaveBeenCalledTimes(2));
  });

  it('does not claim success when payOS has not confirmed the payment yet', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item()]);
    vi.mocked(syncTravelerServicePayment).mockResolvedValue({ bookingId: 31, status: 'AwaitingPayment', paymentStatus: 'Unpaid', amountPaid: 0 } as never);
    render(<TravelerServiceRequestsPage paymentReturn={{ result: 'return', bookingId: 31 }} />);
    expect(await screen.findByText(/Chưa nhận được xác nhận thanh toán/)).toBeDefined();
    expect(screen.queryByText(/Thanh toán thành công/)).toBeNull();
  });

  it('shows the failure when the payment check itself fails, and still lists the requests', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item()]);
    vi.mocked(syncTravelerServicePayment).mockRejectedValue(new Error('Hệ thống thanh toán chưa phản hồi.'));
    render(<TravelerServiceRequestsPage paymentReturn={{ result: 'return', bookingId: 31 }} />);
    expect(await screen.findByText(/Chưa kiểm tra được thanh toán/)).toBeDefined();
    expect(await screen.findByText('Honda Vision')).toBeDefined();
  });

  it('only says the payment was cancelled when the payer cancels at payOS, without checking anything', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item()]);
    render(<TravelerServiceRequestsPage paymentReturn={{ result: 'cancelled', bookingId: 31 }} />);
    expect(await screen.findByText(/Bạn đã hủy thanh toán/)).toBeDefined();
    expect(syncTravelerServicePayment).not.toHaveBeenCalled();
  });

  it('shows no payment notice on a normal visit', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item()]);
    render(<TravelerServiceRequestsPage />);
    expect(await screen.findByText('Honda Vision')).toBeDefined();
    expect(syncTravelerServicePayment).not.toHaveBeenCalled();
    expect(screen.queryByText(/Thanh toán thành công|Bạn đã hủy thanh toán|Chưa nhận được/)).toBeNull();
  });
});

describe('Traveler Web: hotel bookings created from an accepted offer (TM-231 acceptance)', () => {
  it('labels a hotel booking as lodging, not as a restaurant', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({
      serviceCategory: 'Hotel', serviceName: 'Phòng Deluxe', providerName: 'Khách sạn Sông Hàn', endsAt: '2026-12-22T05:00:00Z',
    })]);
    render(<TravelerServiceRequestsPage />);
    expect(await screen.findByText('Phòng Deluxe')).toBeDefined();
    expect(screen.getByText('Lưu trú', { selector: 'span' })).toBeDefined();
    expect(screen.queryByText('Nhà hàng', { selector: 'span' })).toBeNull();
    expect(screen.getByText('Số phòng')).toBeDefined();
    expect(screen.queryByText('Số khách / suất')).toBeNull();
  });
});
