import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProviderBookingService } from '../services/providerBookingService';
import { WorkflowError } from '../services/workflowClient';
import { hotelProviderVi } from '../resources/vi';

const wire = {
  id: 9, requestCode: 'SR-9', serviceId: 2, serviceName: 'Hotel', option: null,
  requestedDate: '2026-12-20', requestedTime: '14:00:00', quantity: 1,
  travelerName: 'An', status: 'AwaitingPayment', submittedAtUtc: '2026-12-09T00:00:00Z', rowVersion: 'AAAAAAAB=',
  estimatedAmount: 2400000, responseDeadlineUtc: '2026-12-10T00:00:00Z',
  outcomeAvailableAtUtc: '2026-12-21T17:00:00Z', autoCompleteAtUtc: '2026-12-24T17:00:00Z',
  paymentPolicy: 'Full', amountDueOnline: 2400000, amountPaid: 0, paymentStatus: 'Unpaid',
  paymentDeadlineUtc: '2026-12-10T10:00:00Z', refundStatus: 'None', refundAmount: 0,
};

afterEach(() => vi.unstubAllGlobals());

function respond(data: unknown) {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ success: true, data }));
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

describe('TM-231 provider booking model', () => {
  it('keeps the no-show time separate from the completion window on lists and details', async () => {
    const timing = {
      outcomeAvailableAtUtc: wire.outcomeAvailableAtUtc, autoCompleteAtUtc: wire.autoCompleteAtUtc,
      noShowAvailableAtUtc: '2026-12-21T05:00:00Z', serviceCategory: 'Hotel', useStage: 'Ready',
    };
    const item = { ...wire, ...timing, status: 'Confirmed' };
    respond({ items: [item], totalCount: 1, pageNumber: 1, pageSize: 20 });
    expect((await ProviderBookingService.fetchBookingRequests({})).items[0]).toMatchObject(timing);
    respond(item);
    expect(await ProviderBookingService.getBookingRequestById('9')).toMatchObject(timing);
  });

  it('parses the payment, cancellation and refund fields of a detail', async () => {
    respond({
      ...wire, status: 'Cancelled', paymentStatus: 'Paid', amountPaid: 2400000, cancelledBy: 'Provider',
      cancellationReason: 'Hết phòng', cancelledAtUtc: '2026-12-11T01:00:00Z',
      refundStatus: 'Pending', refundAmount: 2400000, refundReference: null,
    });
    expect(await ProviderBookingService.getBookingRequestById('9')).toMatchObject({
      status: 'Cancelled', paymentPolicy: 'Full', amountDueOnline: 2400000, amountPaid: 2400000, paymentStatus: 'Paid',
      paymentDeadlineUtc: '2026-12-10T10:00:00Z', cancelledBy: 'Provider', cancellationReason: 'Hết phòng',
      cancelledAtUtc: '2026-12-11T01:00:00Z', refundStatus: 'Pending', refundAmount: 2400000,
    });
  });

  it.each(['AwaitingPayment', 'PaymentExpired'])('accepts the %s status in a list', async status => {
    respond({ items: [{ ...wire, status }], totalCount: 1, pageNumber: 1, pageSize: 20 });
    expect((await ProviderBookingService.fetchBookingRequests()).items[0].status).toBe(status);
  });

  it('keeps rejecting an unknown status', async () => {
    respond({ items: [{ ...wire, status: 'Refunded' }], totalCount: 1, pageNumber: 1, pageSize: 20 });
    await expect(ProviderBookingService.fetchBookingRequests()).rejects.toThrow();
  });

  it('treats a backend without payment fields as a pay-at-venue booking', async () => {
    const legacy: Record<string, unknown> = { ...wire, status: 'Confirmed' };
    for (const key of ['paymentPolicy', 'amountDueOnline', 'amountPaid', 'paymentStatus', 'paymentDeadlineUtc', 'refundStatus', 'refundAmount']) delete legacy[key];
    respond(legacy);
    expect(await ProviderBookingService.getBookingRequestById('9')).toMatchObject({
      paymentPolicy: 'PayAtVenue', amountDueOnline: 0, amountPaid: 0, paymentStatus: 'Unpaid', refundStatus: 'None', refundAmount: 0,
    });
  });

  it.each([
    ['paymentPolicy', 'Installments'], ['paymentStatus', 'Half'], ['refundStatus', 'Done'], ['amountPaid', -1],
    ['refundAmount', '10'], ['amountDueOnline', 'free'], ['cancelledBy', 'Admin'],
  ])('rejects an invalid %s (%s)', async (field, value) => {
    respond({ ...wire, [field]: value });
    await expect(ProviderBookingService.getBookingRequestById('9')).rejects.toThrow();
  });
});

describe('TM-231 provider mutations', () => {
  it('cancels with a trimmed reason, the row version and a reusable key', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(Response.json({ success: true, data: { ...wire, status: 'Cancelled' } }));
    vi.stubGlobal('fetch', fetcher);
    const payload = { reason: 'Hết phòng', rowVersion: wire.rowVersion };
    await expect(ProviderBookingService.cancelBooking('9', payload)).rejects.toThrow();
    await ProviderBookingService.cancelBooking('9', payload);
    expect(fetcher.mock.calls[1][0]).toBe('/api/provider/service-booking-requests/9/cancel');
    expect(fetcher.mock.calls[1][1].method).toBe('POST');
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual(payload);
    expect(fetcher.mock.calls[1][1].headers['Idempotency-Key']).toBe(fetcher.mock.calls[0][1].headers['Idempotency-Key']);
  });

  it('confirms a refund through its own endpoint', async () => {
    const fetcher = respond({ ...wire, status: 'Cancelled', refundStatus: 'Completed', refundReference: 'FT-1' });
    const result = await ProviderBookingService.confirmRefund('9', { reference: 'FT-1', rowVersion: wire.rowVersion });
    expect(fetcher.mock.calls[0][0]).toBe('/api/provider/service-booking-requests/9/refund-confirmation');
    expect(result).toMatchObject({ refundStatus: 'Completed', refundReference: 'FT-1' });
  });

  it('releases the key after a definitive rejection so a corrected retry gets a new one', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ errorCode: 'ServiceBooking.RefundNotPending' }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ success: true, data: wire }));
    vi.stubGlobal('fetch', fetcher);
    const payload = { reference: 'FT-2', rowVersion: wire.rowVersion };
    await expect(ProviderBookingService.confirmRefund('9', payload)).rejects.toMatchObject({ status: 409 });
    await ProviderBookingService.confirmRefund('9', payload);
    expect(fetcher.mock.calls[1][1].headers['Idempotency-Key']).not.toBe(fetcher.mock.calls[0][1].headers['Idempotency-Key']);
  });
});

describe('TM-231 error messages', () => {
  it.each([
    ['ServiceBooking.ChannelNotReady', 'kênh thanh toán'],
    ['ServiceBooking.PaymentWindowTooShort', '30 phút'],
    ['ServiceBooking.RefundNotPending', 'khoản hoàn'],
    ['ServiceBooking.AmountTooSmall', '2.000'],
    ['ServiceOffer.ServiceMismatch', 'phòng'],
    ['ServiceOffer.NotOpen', 'báo giá'],
    ['ServiceOffer.Expired', 'báo giá'],
    ['ServiceProviderRequest.VersionConflict', 'tải lại'],
    ['ServiceProviderRequest.InvalidState', 'trạng thái'],
  ])('%s has its own Vietnamese message', (code, fragment) => {
    const message = new WorkflowError(code, 409).message;
    expect(message.toLowerCase()).toContain(fragment);
    expect(message).not.toBe(hotelProviderVi.messages.MSG127);
  });
});
