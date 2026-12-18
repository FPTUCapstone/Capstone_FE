import { afterEach, describe, expect, it, vi } from 'vitest';
import { PaymentPolicyService } from '../services/paymentPolicyService';
import { StaffRefundService } from '../services/staffRefundService';

afterEach(() => vi.unstubAllGlobals());

const policy = { serviceId: 7, paymentPolicy: 'PayAtVenue', depositPercent: null, channelStatus: 'Ready', onlinePaymentAvailable: true };
const refund = {
  bookingId: 9, requestCode: 'SR-9', serviceId: 7, serviceName: 'Deluxe', providerName: 'Biển Xanh', status: 'Cancelled',
  cancelledBy: 'Provider', amountPaid: 2400000, refundAmount: 2400000, pendingSinceUtc: '2026-12-01T03:00:00Z', daysPending: 9,
};
function respond(data: unknown) {
  const fetcher = vi.fn().mockImplementation(async () => Response.json({ success: true, data }));
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

describe('TM-231 payment policy service', () => {
  it('reads the policy of a service', async () => {
    const fetcher = respond(policy);
    expect(await PaymentPolicyService.get(7)).toEqual(policy);
    expect(fetcher.mock.calls[0][0]).toBe('/api/provider/commercial-services/7/payment-policy');
  });

  it.each(['PayAtVenue', 'Full'] as const)('updates to %s with a body that has only the policy', async (paymentPolicy) => {
    const fetcher = respond({ ...policy, paymentPolicy });
    expect((await PaymentPolicyService.update(7, paymentPolicy)).paymentPolicy).toBe(paymentPolicy);
    expect(fetcher.mock.calls[0][1].method).toBe('PUT');
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ paymentPolicy });
  });

  it('keeps a legacy Deposit policy readable', async () => {
    respond({ ...policy, paymentPolicy: 'Deposit', depositPercent: 30 });
    expect(await PaymentPolicyService.get(7)).toMatchObject({ paymentPolicy: 'Deposit', depositPercent: 30 });
  });

  it.each([
    { paymentPolicy: 'Later' }, { onlinePaymentAvailable: 'yes' }, { serviceId: 0 }, { channelStatus: 5 }, { depositPercent: 'x' }, { depositPercent: 120 },
  ])('rejects a malformed response %j', async (patch) => {
    respond({ ...policy, ...patch });
    await expect(PaymentPolicyService.get(7)).rejects.toThrow();
  });

  it('surfaces the channel conflict as a workflow error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ errorCode: 'ServiceBooking.ChannelNotReady' }, { status: 409 })));
    await expect(PaymentPolicyService.update(7, 'Full')).rejects.toMatchObject({ status: 409, message: expect.stringContaining('payOS') });
  });
});

describe('TM-231 Staff refund service', () => {
  it('lists with exact query names', async () => {
    const fetcher = respond({ items: [refund], totalCount: 1, pageNumber: 2, pageSize: 20 });
    const result = await StaffRefundService.list({ olderThanDays: 3, page: 2 });
    expect(fetcher.mock.calls[0][0]).toBe('/api/admin/service-bookings/refunds?olderThanDays=3&pageNumber=2&pageSize=20');
    expect(result).toEqual({ items: [refund], totalCount: 1, page: 2, pageSize: 20 });
  });

  it('sends no olderThanDays when unset and keeps 0 when chosen', async () => {
    const fetcher = respond({ items: [], totalCount: 0, pageNumber: 1, pageSize: 20 });
    await StaffRefundService.list({});
    await StaffRefundService.list({ olderThanDays: 0 });
    expect(fetcher.mock.calls[0][0]).toBe('/api/admin/service-bookings/refunds?pageNumber=1&pageSize=20');
    expect(fetcher.mock.calls[1][0]).toContain('olderThanDays=0');
  });

  it.each([
    { bookingId: 0 }, { requestCode: 5 }, { status: 5 }, { cancelledBy: 'Admin' }, { amountPaid: -1 }, { refundAmount: '10' },
    { pendingSinceUtc: 5 }, { daysPending: -1 }, { daysPending: 1.5 },
  ])('rejects a malformed row %j', async (patch) => {
    respond({ items: [{ ...refund, ...patch }], totalCount: 1, pageNumber: 1, pageSize: 20 });
    await expect(StaffRefundService.list({})).rejects.toThrow();
  });

  it('accepts a refund that was not cancelled (a duplicate payment) with no cancelledBy', async () => {
    const duplicate: Partial<typeof refund> = { ...refund };
    delete duplicate.cancelledBy;
    respond({ items: [{ ...duplicate, status: 'Confirmed' }], totalCount: 1, pageNumber: 1, pageSize: 20 });
    expect((await StaffRefundService.list({})).items[0].cancelledBy).toBeUndefined();
  });

  it('rejects a malformed page', async () => {
    respond({ items: 'none', totalCount: 1, pageNumber: 1, pageSize: 20 });
    await expect(StaffRefundService.list({})).rejects.toThrow();
  });
});
