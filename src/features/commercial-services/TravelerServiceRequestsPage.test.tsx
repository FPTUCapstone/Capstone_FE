import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notifyServiceBookingRefresh } from './serviceBookingSync';

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => ({ status: 'authenticated', context: { userId: 10, role: 'Traveler', fullName: 'Mai', email: 'mai@x.vn', accessToken: 't' } }),
}));
const routerReplace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: routerReplace, push: vi.fn() }) }));
vi.mock('./TravelServicesTabs', () => ({ TravelServicesTabs: () => null }));
vi.mock('./ServiceChanges', () => ({
  ServiceChanges: ({ onChanged, refreshSignal }: { onChanged?: () => void; refreshSignal?: number | string }) => (
    <div>
      <span data-testid="changes-signal">{String(refreshSignal ?? 0)}</span>
      <button onClick={onChanged}>Apply change</button>
    </div>
  ),
}));
vi.mock('@/features/stays/TravelerStays', () => ({ StayRequestList: () => <p>Danh sách hỏi phòng</p> }));
vi.mock('./commercialServiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./commercialServiceApi')>()),
  commercialServiceRequest: vi.fn(),
  listTravelerServiceBookings: vi.fn(),
  getTravelerServiceBooking: vi.fn(),
  cancelTravelerServiceBooking: vi.fn(),
  syncTravelerServicePayment: vi.fn(),
  createTravelerServicePayment: vi.fn(),
  completeMockServicePayment: vi.fn(),
}));
import { CommercialServiceApiError, commercialServiceRequest, cancelTravelerServiceBooking, completeMockServicePayment, createTravelerServicePayment, getTravelerServiceBooking, listTravelerServiceBookings, resolveServiceCheckout, SERVICE_BOOKING_STATUS_LABELS, syncTravelerServicePayment, type TravelerServiceBookingItem } from './commercialServiceApi';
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
    expect(cancelTravelerServiceBooking).toHaveBeenCalledWith(31, 150000);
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
  it.each([['received', /Đã nhận/], ['dispute', /Báo chưa nhận/]] as const)('reviews only the displayed transfer using its version: %s', async (decision, name) => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    try {
      vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({ status: 'Cancelled', refundAmount: 300000, refundSettled: 200000, refundReported: 100000, refundVersion: 'v1', refundReference: 'FT-123', refundStatus: 'Pending' })]);
      render(<TravelerServiceRequestsPage tab="Vehicle" />);
      fireEvent.click(await screen.findByRole('button', { name }));
      await waitFor(() => expect(commercialServiceRequest).toHaveBeenCalledWith('/traveler/service-booking-requests/31/refund-review', {
        method: 'POST', body: JSON.stringify({ decision, version: 'v1' }),
      }));
      expect(confirm).toHaveBeenCalledOnce();
    } finally { confirm.mockRestore(); }
  });
});

describe('Traveler Web: confirmation slip after the provider accepts (TM-253)', () => {
  const slipFields: Partial<TravelerServiceBookingItem> = {
    providerContactPhone: '0905123456', providerContactEmail: 'hub@xe.vn',
    pickupOrArrivalInstructions: 'Nhận xe tại quầy lễ tân', cancellationPolicySummary: 'Hủy miễn phí trước 24 giờ',
    refundableDepositAmount: 500000, locationAddress: '12 Bạch Đằng, Hải Châu', locationLatitude: 16.0678, locationLongitude: 108.2208,
    contactName: 'Mai', contactPhone: '0911000111', specialRequest: 'Thêm mũ bảo hiểm',
  };

  it('shows the slip of a confirmed rental with contact, map, amounts and the deposit per vehicle', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({
      status: 'Confirmed', quantity: 2, estimatedAmount: 600000, amountPaid: 200000, ...slipFields,
    })]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    const slip = await screen.findByRole('region', { name: 'Phiếu xác nhận SR-31' });
    const s = within(slip);
    expect(s.getByRole('link', { name: '0905123456' }).getAttribute('href')).toBe('tel:0905123456');
    expect(s.getByRole('link', { name: 'Mở Google Maps' }).getAttribute('href')).toBe('https://www.google.com/maps/search/?api=1&query=16.0678,108.2208');
    expect(s.getByText('Nhận xe tại quầy lễ tân')).toBeDefined();
    expect(s.getByText(/Hủy miễn phí trước 24 giờ/)).toBeDefined();
    expect(s.getByText('Thêm mũ bảo hiểm')).toBeDefined();
    expect(s.getByText('Còn trả tại chỗ').nextElementSibling?.textContent).toMatch(/400\.000/);
    expect(s.getByText(/Tiền cọc hoàn lại \(trả khi nhận xe, 2 xe\)/).nextElementSibling?.textContent).toMatch(/1\.000\.000/);
    expect(s.getByText('Cần chuẩn bị khi nhận xe').nextElementSibling?.textContent).toMatch(/1\.400\.000/);
    expect(s.getByText(/không phải hóa đơn/)).toBeDefined();
    expect(s.getByRole('button', { name: 'In / Lưu PDF' })).toBeDefined();
  });

  it('excludes a duplicate transfer from the amount credited to the rental', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({
      status: 'Confirmed', amountPaid: 200000, refundAmount: 100000, refundStatus: 'Pending', ...slipFields,
    })]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    const slip = await screen.findByRole('region', { name: 'Phiếu xác nhận SR-31' });
    expect(within(slip).getByText('Còn trả tại chỗ').nextElementSibling?.textContent).toMatch(/200\.000/);
  });

  it('searches the map by the location label when the service has no POI', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({ status: 'Confirmed', fulfilmentLocationLabel: 'Hải Châu, Đà Nẵng' })]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    const slip = await screen.findByRole('region', { name: 'Phiếu xác nhận SR-31' });
    expect(within(slip).getByRole('link', { name: 'Mở Google Maps' }).getAttribute('href'))
      .toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Hải Châu, Đà Nẵng')}`);
  });

  it('distinguishes temporary holds from paid bookings', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([awaiting(slipFields)]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    const slip = await screen.findByRole('region', { name: 'Phiếu xác nhận SR-31' });
    expect(within(slip).getByText(/trước hạn để xác nhận đặt chỗ/)).toBeDefined();
  });

  it.each(['PendingConfirmation', 'Rejected', 'Expired', 'Cancelled'])('shows no slip for a %s booking', async (status) => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({ status })]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    await screen.findByText('SR-31');
    expect(screen.queryByRole('region', { name: /Phiếu xác nhận/ })).toBeNull();
  });

  it('prints only the slip', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({ status: 'Confirmed', ...slipFields })]);
    let printedWith: string | undefined;
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => { printedWith = document.documentElement.dataset.printSlip; });
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    fireEvent.click(await screen.findByRole('button', { name: 'In / Lưu PDF' }));
    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(printedWith).toBe('true');
    window.dispatchEvent(new Event('afterprint'));
    expect(document.documentElement.dataset.printSlip).toBeUndefined();
    printSpy.mockRestore();
  });

  it('gives the provider contact for a refund that is still pending', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({
      status: 'Cancelled', amountPaid: 300000, refundStatus: 'Pending', refundAmount: 300000, providerContactPhone: '0905123456',
    })]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    expect(await screen.findByText(/Liên hệ nhà cung cấp về khoản hoàn: 0905123456/)).toBeDefined();
  });
});

describe('Traveler Web: slip title, amounts and missing place (TM-253 review §1, §2)', () => {
  it.each([
    ['AwaitingPayment', 'Giữ chỗ chờ thanh toán'],
    ['Confirmed', 'Phiếu xác nhận dịch vụ'],
    ['Completed', 'Dịch vụ đã hoàn tất'],
  ])('titles a %s slip "%s"', async (status, title) => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({ status })]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    const slip = await screen.findByRole('region', { name: 'Phiếu xác nhận SR-31' });
    expect(within(slip).getByRole('heading', { name: title })).toBeDefined();
  });

  it('does not count the unpaid online part as due on site', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([awaiting({
      paymentPolicy: 'Deposit', estimatedAmount: 600000, amountDueOnline: 180000,
    })]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    const s = within(await screen.findByRole('region', { name: 'Phiếu xác nhận SR-31' }));
    expect(s.getByText(/Cần thanh toán online/).nextElementSibling?.textContent).toMatch(/180\.000/);
    expect(s.getByText('Còn trả tại chỗ').nextElementSibling?.textContent).toMatch(/420\.000/);
  });

  it('does not claim the on-site part was collected once the booking is completed', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({ status: 'Completed', estimatedAmount: 300000 })]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    const s = within(await screen.findByRole('region', { name: 'Phiếu xác nhận SR-31' }));
    expect(s.queryByText('Còn trả tại chỗ')).toBeNull();
    expect(s.getByText('Phần thanh toán tại chỗ (ngoài TripMate)')).toBeDefined();
  });

  it('leaves out the place and the map link when the booking has no place at all', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([item({ status: 'Confirmed' })]);
    render(<TravelerServiceRequestsPage tab="Vehicle" />);
    const s = within(await screen.findByRole('region', { name: 'Phiếu xác nhận SR-31' }));
    expect(s.queryByText('Địa điểm nhận xe')).toBeNull();
    expect(s.queryByRole('link', { name: 'Mở Google Maps' })).toBeNull();
  });
});

describe('Traveler Web: opening a booking from a notification (TM-253 review §4)', () => {
  beforeEach(() => routerReplace.mockReset());

  it('replaces the old service record after a guest-only change', async () => {
    const stay = item({ status: 'Confirmed', serviceCategory: 'Hotel', hasServiceUse: true, guests: 3 });
    vi.mocked(listTravelerServiceBookings).mockResolvedValueOnce([stay]).mockResolvedValue([{ ...stay, guests: 4 }]);
    const record = (guests: number) => [{ id: 31, version: String(guests), actions: [],
      state: { stage: 'Ready', guests, entries: [], balance: 0, security: 0 } }];
    vi.mocked(commercialServiceRequest).mockResolvedValueOnce(record(3)).mockResolvedValue(record(4));
    render(<TravelerServiceRequestsPage tab="stays" />);
    await screen.findAllByText('3 khách lưu trú');
    fireEvent.click(await screen.findByText('Apply change'));
    await screen.findAllByText('4 khách lưu trú');
    await waitFor(() => expect(screen.queryAllByText('3 khách lưu trú')).toHaveLength(0));
    expect(commercialServiceRequest).toHaveBeenCalledTimes(2);
  });

  it('lets travelers leave the focused tab and retries an offline notification', async () => {
    vi.mocked(listTravelerServiceBookings).mockRejectedValueOnce(new TypeError('Offline')).mockResolvedValue([item()]);
    vi.mocked(getTravelerServiceBooking).mockRejectedValueOnce(new TypeError('Offline')).mockResolvedValue(item());
    const page = render(<TravelerServiceRequestsPage tab="Vehicle" focusBookingId={31} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tải lại yêu cầu #31' }));
    await waitFor(() => expect(getTravelerServiceBooking).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('SR-31')).toBeDefined();
    page.rerender(<TravelerServiceRequestsPage tab="stays" />);
    expect(routerReplace).not.toHaveBeenCalled();
  });

  it('shows the booking first and highlights it even when it is not on the first page', async () => {
    const other = item({ id: 50, requestCode: 'SR-50' });
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([other]);
    vi.mocked(getTravelerServiceBooking).mockResolvedValue(item({ id: 42, requestCode: 'SR-42', status: 'Confirmed' }));
    render(<TravelerServiceRequestsPage tab="Vehicle" focusBookingId={42} />);
    const code = await screen.findByText('SR-42');
    const card = code.closest('article');
    expect(card?.getAttribute('aria-current')).toBe('true');
    expect(card?.id).toBe('service-booking-42');
    expect(screen.getAllByRole('article').map((a) => a.id)).toEqual(['service-booking-42', 'service-booking-50']);
    expect(routerReplace).not.toHaveBeenCalled();
  });

  it('moves to the tab of the booking', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([]);
    vi.mocked(getTravelerServiceBooking).mockResolvedValue(item({ id: 42, requestCode: 'SR-42', serviceCategory: 'Restaurant' }));
    render(<TravelerServiceRequestsPage tab="stays" focusBookingId={42} />);
    await waitFor(() => expect(routerReplace).toHaveBeenCalledWith('/services/requests?tab=Restaurant&booking=42', { scroll: false }));
  });

  it('says the booking was not found when it belongs to someone else', async () => {
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([]);
    vi.mocked(getTravelerServiceBooking).mockRejectedValue(new CommercialServiceApiError('Not found', 404));
    render(<TravelerServiceRequestsPage tab="Vehicle" focusBookingId={99} />);
    expect(await screen.findByText(/Không tìm thấy yêu cầu #99/)).toBeDefined();
    expect(screen.queryByText('SR-99')).toBeNull();
  });

  it('auto-refreshes booking, ServiceOps, and ServiceChanges when a realtime notification arrives for the displayed booking', async () => {
    const before = item({
      id: 240,
      requestCode: 'SR-240',
      status: 'Confirmed',
      serviceCategory: 'Hotel',
      serviceName: 'Phòng Standard Giường Đôi',
      estimatedAmount: 650000,
      hasServiceUse: true,
    });
    const after = { ...before, serviceName: 'Phòng Deluxe Hướng Sông Hàn', estimatedAmount: 3300000 };
    vi.mocked(getTravelerServiceBooking).mockResolvedValueOnce(before).mockResolvedValue(after);
    vi.mocked(listTravelerServiceBookings).mockResolvedValueOnce([before]).mockResolvedValue([after]);
    vi.mocked(commercialServiceRequest)
      .mockResolvedValueOnce([{ id: 240, name: before.serviceName, version: 'v1', actions: [], state: { stage: 'Ready', entries: [], balance: 650000, security: 300000 } }])
      .mockResolvedValue([{ id: 240, name: after.serviceName, version: 'v2', actions: [], state: { stage: 'Ready', entries: [], balance: 3300000, security: 500000 } }]);

    render(<TravelerServiceRequestsPage tab="stays" focusBookingId={240} />);
    expect(await screen.findByRole('heading', { name: 'Phòng Standard Giường Đôi' })).toBeDefined();
    expect(screen.getByTestId('changes-signal').textContent).toBe('0');

    await act(async () => {
      notifyServiceBookingRefresh(240, 'notification-realtime');
    });

    expect(await screen.findByRole('heading', { name: 'Phòng Deluxe Hướng Sông Hàn' })).toBeDefined();
    expect(screen.getByTestId('changes-signal').textContent).toBe('1');
    expect(commercialServiceRequest).toHaveBeenCalledTimes(2);
  });

  it('reloads both booking list and ServiceChanges when clicking manual refresh in ServiceOps', async () => {
    const stay = item({ id: 240, requestCode: 'SR-240', status: 'Confirmed', serviceCategory: 'Hotel', hasServiceUse: true });
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([stay]);
    vi.mocked(commercialServiceRequest).mockResolvedValue([
      { id: 240, name: 'Phòng Deluxe', version: 'v1', actions: [], state: { stage: 'Ready', entries: [], balance: 3300000, security: 500000 } },
    ]);

    render(<TravelerServiceRequestsPage tab="stays" />);
    fireEvent.click(await screen.findByRole('button', { name: /Tải lại trạng thái/ }));

    await waitFor(() => expect(listTravelerServiceBookings).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('changes-signal').textContent).toBe('1');
  });
});

describe('Traveler Web: split tabs, compact multi-card list, and clean addresses', () => {
  it('splits confirmation slip, service ops, and changes into tabs with live ops attention shortcut', async () => {
    const stay = item({
      id: 240,
      requestCode: 'SR-240',
      status: 'Confirmed',
      serviceCategory: 'Hotel',
      hasServiceUse: true,
      locationAddress: '137 Nguyễn Du, Hải Châu, Đà Nẵng 550000, Việt Nam',
      cancellationPolicySummary: 'Nhận phòng từ 14:00.',
    });
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([stay]);
    vi.mocked(commercialServiceRequest).mockResolvedValue([
      {
        id: 240,
        name: stay.serviceName,
        version: 'v1',
        actions: ['agree', 'dispute'],
        state: { stage: 'Condition', entries: [], balance: 3300000, security: 500000 },
      },
    ]);

    render(<TravelerServiceRequestsPage tab="stays" />);

    const slip = await screen.findByRole('region', { name: 'Phiếu xác nhận SR-240' });
    expect(slip.textContent).toContain('137 Nguyễn Du, Hải Châu, Đà Nẵng, Việt Nam');
    expect(slip.textContent).not.toContain('550000');

    const tablist = screen.getByRole('tablist', { name: 'Chi tiết SR-240' });
    const opsTab = within(tablist).getByRole('tab', { name: /Biên bản dịch vụ/ });
    const changesTab = within(tablist).getByRole('tab', { name: /Thay đổi đơn/ });

    // Policy details toggle cleanly on demand
    const policyToggle = within(slip).getByRole('button', { name: /Chính sách hủy, trả trễ & lưu ý/ });
    expect(policyToggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(policyToggle);
    expect(policyToggle.getAttribute('aria-expanded')).toBe('true');

    // Switching tabs via attention shortcut waits for ServiceOps load and reveals Biên bản dịch vụ
    expect(slip.parentElement?.className).not.toContain('hidden');
    fireEvent.click(await screen.findByRole('button', { name: /Mở Biên bản dịch vụ/ }));
    expect(opsTab.textContent).toContain('Cần xử lý');
    expect(opsTab.getAttribute('aria-selected')).toBe('true');
    expect(slip.parentElement?.className).toContain('hidden');

    fireEvent.click(changesTab);
    expect(changesTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('changes-signal')).toBeDefined();
  });

  it('keeps secondary cards collapsed when multiple bookings exist and filters by status', async () => {
    const focused = item({
      id: 242,
      requestCode: 'SR-242',
      status: 'AwaitingPayment',
      serviceCategory: 'Hotel',
      amountDueOnline: 2600000,
      estimatedAmount: 2600000,
      paymentPolicy: 'Full',
      canCancel: true,
    });
    const second = item({
      id: 240,
      requestCode: 'SR-240',
      status: 'Confirmed',
      serviceCategory: 'Hotel',
      hasServiceUse: true,
    });
    vi.mocked(getTravelerServiceBooking).mockResolvedValue(focused);
    vi.mocked(listTravelerServiceBookings).mockResolvedValue([focused, second]);
    vi.mocked(commercialServiceRequest).mockResolvedValue([
      { id: 240, name: second.serviceName, version: 'v1', actions: [], state: { stage: 'Ready', entries: [], balance: 0, security: 0 } },
    ]);

    render(<TravelerServiceRequestsPage tab="stays" focusBookingId={242} />);

    // Focused SR-242 is expanded, SR-240 is collapsed by default
    expect(await screen.findByRole('region', { name: 'Phiếu xác nhận SR-242' })).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Phiếu xác nhận SR-240' })).toBeNull();

    const secondCard = document.getElementById('service-booking-240')!;
    fireEvent.click(within(secondCard).getByRole('button', { name: /Xem phiếu & chi tiết/ }));
    expect(await within(secondCard).findByRole('region', { name: 'Phiếu xác nhận SR-240' })).toBeDefined();

    // Filter chips narrow visible cards cleanly
    const filterGroup = screen.getByRole('group', { name: 'Lọc trạng thái đơn' });
    fireEvent.click(within(filterGroup).getByRole('button', { name: /Đã xác nhận/ }));
    expect(document.getElementById('service-booking-242')).toBeNull();
    expect(document.getElementById('service-booking-240')).not.toBeNull();
  });
});
