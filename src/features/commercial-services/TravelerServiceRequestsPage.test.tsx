import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => ({ status: 'authenticated', context: { userId: 10, role: 'Traveler', fullName: 'Mai', email: 'mai@x.vn', accessToken: 't' } }),
}));
vi.mock('./TravelServicesTabs', () => ({ TravelServicesTabs: () => null }));
vi.mock('@/features/stays/TravelerStays', () => ({ StayRequestList: () => <p>Danh sách hỏi phòng</p> }));
vi.mock('./commercialServiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./commercialServiceApi')>()),
  listTravelerServiceBookings: vi.fn(),
  cancelTravelerServiceBooking: vi.fn(),
  syncTravelerServicePayment: vi.fn(),
  createTravelerServicePayment: vi.fn(),
  completeMockServicePayment: vi.fn(),
}));
import { cancelTravelerServiceBooking, completeMockServicePayment, createTravelerServicePayment, listTravelerServiceBookings, resolveServiceCheckout, SERVICE_BOOKING_STATUS_LABELS, syncTravelerServicePayment, type TravelerServiceBookingItem } from './commercialServiceApi';
import { TravelerServiceRequestsPage } from './TravelerServiceRequestsPage';

const item = (over: Partial<TravelerServiceBookingItem> = {}): TravelerServiceBookingItem => ({
  id: 31, requestCode: 'SR-31', serviceName: 'Honda Vision', status: 'PendingConfirmation', startsAt: '2026-12-20T02:00:00Z', quantity: 1,
  estimatedAmount: 300000, serviceCategory: 'Vehicle', providerName: 'Hub xe', ...over,
});
const awaiting = (over: Partial<TravelerServiceBookingItem> = {}) => item({
  status: 'AwaitingPayment', paymentPolicy: 'Full', amountDueOnline: 300000, amountPaid: 0, paymentStatus: 'Unpaid', paymentDeadline: '2026-12-11T10:00:00Z',
  canCancel: true, cancelRefundAmount: 0, ...over,
});
beforeEach(() => { vi.resetAllMocks(); });
afterEach(() => cleanup());

describe('Traveler Web: prepaid service bookings (TM-231)', () => {
  it('labels the prepaid statuses in Vietnamese', () => {
    expect(SERVICE_BOOKING_STATUS_LABELS.AwaitingPayment).toBe('Chờ thanh toán');
    expect(SERVICE_BOOKING_STATUS_LABELS.PaymentExpired).toBe('Hết hạn thanh toán');
  });

  it('shows an awaiting-payment booking with the amount, the deadline and the payment actions', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([awaiting()]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    expect(await screen.findByText('Chờ thanh toán')).toBeDefined();
    expect(screen.getByText(/Cần thanh toán .*300\.000.* trước/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Thanh toán ngay' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Kiểm tra thanh toán' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Hủy yêu cầu' })).toBeDefined();
    expect(screen.queryByText(/ứng dụng TripMate/)).toBeNull();
  });

  it('shows a payment-expired booking as ended', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({ status: 'PaymentExpired', paymentPolicy: 'Full', amountDueOnline: 300000 })]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    expect(await screen.findByText('Hết hạn thanh toán')).toBeDefined();
    expect(screen.queryByText(/Cần thanh toán/)).toBeNull();
  });

  it.each([
    ['Pending', /Đối tác đang hoàn .*300\.000.* cho bạn/],
    ['Completed', /Đã hoàn .*300\.000/],
  ] as const)('shows a %s refund as a read-only line', async (refundStatus, text) => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({ status: 'Cancelled', amountPaid: 300000, paymentStatus: 'Paid', refundStatus, refundAmount: 300000 })]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    expect(await screen.findByText(text)).toBeDefined();
    expect(screen.queryByRole('button', { name: /hủy|thanh toán|hoàn|báo giá/i })).toBeNull();
  });

  it('shows nothing extra for a pay-at-venue booking and, with an older backend, cancels only while pending', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item(), item({ id: 32, requestCode: 'SR-32', status: 'Confirmed' })]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    await screen.findByText('SR-31');
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Hủy yêu cầu' })).toHaveLength(1));
    expect(screen.queryByText(/Cần thanh toán|Đối tác đang hoàn|Đã hoàn/)).toBeNull();
  });
});

describe('Traveler Web: coming back from the payOS checkout (TM-231 acceptance F5)', () => {
  it('checks the payment once, confirms it and refreshes the list', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item()]);
    vi.mocked(syncTravelerServicePayment).mockResolvedValue({ bookingId: 31, status: 'Confirmed', paymentStatus: 'Paid', amountPaid: 300000 } as never);
    render(<TravelerServiceRequestsPage tab="Vehicle" paymentReturn={{ result: 'return', bookingId: 31 }} />);
    expect(await screen.findByText(/Thanh toán thành công/)).toBeDefined();
    expect(syncTravelerServicePayment).toHaveBeenCalledTimes(1);
    expect(syncTravelerServicePayment).toHaveBeenCalledWith(31);
    await waitFor(() => expect(listTravelerServiceBookings).toHaveBeenCalledTimes(2));
  });

  it('does not claim success when payOS has not confirmed the payment yet', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item()]);
    vi.mocked(syncTravelerServicePayment).mockResolvedValue({ bookingId: 31, status: 'AwaitingPayment', paymentStatus: 'Unpaid', amountPaid: 0 } as never);
    render(<TravelerServiceRequestsPage tab="Vehicle" paymentReturn={{ result: 'return', bookingId: 31 }} />);
    expect(await screen.findByText(/Chưa nhận được xác nhận thanh toán/)).toBeDefined();
    expect(screen.queryByText(/Thanh toán thành công/)).toBeNull();
  });

  it('shows the failure when the payment check itself fails, and still lists the requests', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item()]);
    vi.mocked(syncTravelerServicePayment).mockRejectedValue(new Error('Hệ thống thanh toán chưa phản hồi.'));
    render(<TravelerServiceRequestsPage tab="Vehicle" paymentReturn={{ result: 'return', bookingId: 31 }} />);
    expect(await screen.findByText(/Chưa kiểm tra được thanh toán/)).toBeDefined();
    expect(await screen.findByText('Honda Vision')).toBeDefined();
  });

  it('only says the payment was cancelled when the payer cancels at payOS, without checking anything', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item()]);
    render(<TravelerServiceRequestsPage tab="Vehicle" paymentReturn={{ result: 'cancelled', bookingId: 31 }} />);
    expect(await screen.findByText(/Bạn đã hủy thanh toán/)).toBeDefined();
    expect(syncTravelerServicePayment).not.toHaveBeenCalled();
  });

  it('shows no payment notice on a normal visit', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item()]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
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
    render(<TravelerServiceRequestsPage tab="stays" />);
    expect(await screen.findByText('Phòng Deluxe')).toBeDefined();
    expect(listTravelerServiceBookings).toHaveBeenCalledWith(expect.objectContaining({ category: 'Hotel' }));
    expect(screen.getByRole('heading', { name: 'Đặt phòng' })).toBeDefined();
    expect(screen.getByText('Danh sách hỏi phòng')).toBeDefined();
    expect(screen.getByText('Lưu trú', { selector: 'span' })).toBeDefined();
    expect(screen.queryByText('Nhà hàng', { selector: 'span' })).toBeNull();
    expect(screen.getByText('Số phòng')).toBeDefined();
    expect(screen.queryByText('Số khách / suất')).toBeNull();
  });

  it('keeps the stays tab to the inquiry list while there is no hotel booking', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([]);
    render(<TravelerServiceRequestsPage tab="stays" />);
    expect(screen.getByText('Danh sách hỏi phòng')).toBeDefined();
    await waitFor(() => expect(listTravelerServiceBookings).toHaveBeenCalled());
    expect(screen.queryByRole('heading', { name: 'Đặt phòng' })).toBeNull();
    expect(screen.queryByText(/Chưa có yêu cầu/)).toBeNull();
  });

  it('reports the payOS outcome on the default stays tab, where the return URL lands', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([]);
    vi.mocked(syncTravelerServicePayment).mockResolvedValue({ bookingId: 41, status: 'Confirmed', paymentStatus: 'Paid', amountPaid: 900000 } as never);
    render(<TravelerServiceRequestsPage tab="stays" paymentReturn={{ result: 'return', bookingId: 41 }} />);
    expect(await screen.findByText(/Thanh toán thành công/)).toBeDefined();
    expect(syncTravelerServicePayment).toHaveBeenCalledWith(41);
  });
});

describe('Traveler Web: paying an accepted request through payOS (TM-231 C1/C2)', () => {
  const assign = vi.fn();
  beforeEach(() => { vi.stubGlobal('location', { ...window.location, assign }); assign.mockReset(); });
  afterEach(() => vi.unstubAllGlobals());
  const link = (checkoutUrl: string) => ({ bookingId: 31, checkoutUrl, amountVnd: 300000, expiresAt: '', paymentDeadline: '' });

  it('opens the payOS checkout once, even when the button is pressed twice', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([awaiting()]);
    vi.mocked(createTravelerServicePayment).mockResolvedValue(link('https://pay.payos.vn/web/abc'));
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    const pay = await screen.findByRole('button', { name: 'Thanh toán ngay' });
    fireEvent.click(pay);
    fireEvent.click(pay);
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://pay.payos.vn/web/abc'));
    expect(createTravelerServicePayment).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Thanh toán thành công/)).toBeNull();
  });

  it('says why the link could not be created and reloads the booking', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValueOnce([awaiting()]).mockResolvedValue([item({ status: 'PaymentExpired' })]);
    vi.mocked(createTravelerServicePayment).mockRejectedValue(new Error('Đã quá hạn thanh toán cho yêu cầu này.'));
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Thanh toán ngay' }));
    expect(await screen.findByText('Hết hạn thanh toán')).toBeDefined();
    expect(screen.getByRole('alert').textContent).toContain('Đã quá hạn thanh toán');
    expect(assign).not.toHaveBeenCalled();
  });

  it('refuses to open a link that is not HTTPS', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([awaiting()]);
    vi.mocked(createTravelerServicePayment).mockResolvedValue(link('javascript:alert(1)'));
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Thanh toán ngay' }));
    expect(await screen.findByText(/Liên kết thanh toán không hợp lệ/)).toBeDefined();
    expect(assign).not.toHaveBeenCalled();
  });

  it('settles the local Mock link in place', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([awaiting()]);
    vi.mocked(createTravelerServicePayment).mockResolvedValue(link('http://localhost:3000/checkout/mock?bookingId=31'));
    vi.mocked(completeMockServicePayment).mockResolvedValue({ bookingId: 31, status: 'Confirmed', paymentStatus: 'Paid', amountPaid: 300000 });
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Thanh toán ngay' }));
    expect(await screen.findByText(/Thanh toán thành công/)).toBeDefined();
    expect(assign).not.toHaveBeenCalled();
  });

  it('never claims a confirmed booking when the money arrived too late and is being refunded', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([awaiting()]);
    vi.mocked(syncTravelerServicePayment).mockResolvedValue({ bookingId: 31, status: 'Cancelled', paymentStatus: 'Unpaid', amountPaid: 300000, refundStatus: 'Pending' });
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Kiểm tra thanh toán' }));
    expect(await screen.findByText(/Nhà cung cấp sẽ hoàn tiền cho bạn/)).toBeDefined();
    expect(screen.queryByText(/Thanh toán thành công/)).toBeNull();
  });

  it('only recognises HTTPS pages and the local Mock page as checkouts', () => {
    expect(resolveServiceCheckout('https://pay.payos.vn/web/a')).toEqual({ kind: 'external', url: 'https://pay.payos.vn/web/a' });
    expect(resolveServiceCheckout('http://127.0.0.1:3000/checkout/mock?x=1')).toEqual({ kind: 'mock' });
    expect(resolveServiceCheckout('http://evil.test/checkout/mock')).toBeNull();
    expect(resolveServiceCheckout('')).toBeNull();
  });
});

describe('Traveler Web: cancelling with the refund the server quotes (TM-231 D1/D2)', () => {
  const paid = (over: Partial<TravelerServiceBookingItem> = {}) => item({
    status: 'Confirmed', paymentPolicy: 'Full', amountDueOnline: 300000, amountPaid: 300000, paymentStatus: 'Paid', canCancel: true, cancelRefundAmount: 150000, ...over,
  });

  it('shows the refund before cancelling a paid booking and the real refund after', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([paid()]);
    vi.mocked(cancelTravelerServiceBooking).mockResolvedValue({ id: 31, requestCode: 'SR-31', status: 'Cancelled', estimatedAmount: 300000, refundAmount: 150000, refundStatus: 'Pending' });
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Hủy đặt chỗ' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/bạn được hoàn .*150\.000/)).toBeDefined();
    expect(cancelTravelerServiceBooking).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận hủy' }));
    expect(await screen.findByText(/Đã hủy SR-31\. Nhà cung cấp sẽ hoàn .*150\.000/)).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('warns that nothing is refunded inside 24 hours', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([paid({ cancelRefundAmount: 0 })]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Hủy đặt chỗ' }));
    expect(within(screen.getByRole('dialog')).getByText('bạn không được hoàn tiền')).toBeDefined();
  });

  it('keeps the booking when the traveler changes their mind', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([paid()]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Hủy đặt chỗ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Giữ lại' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(cancelTravelerServiceBooking).not.toHaveBeenCalled();
  });

  it('offers no cancel once the service has started, and explains a provider cancellation', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([
      paid({ canCancel: false }),
      item({ id: 32, requestCode: 'SR-32', status: 'Cancelled', cancelledBy: 'Provider', cancellationReason: 'Xe hỏng', canCancel: false }),
    ]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    expect(await screen.findByText(/Đã hủy bởi nhà cung cấp\. Lý do: Xe hỏng/)).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Hủy/ })).toBeNull();
  });
});
