import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStayOffer, offerErrorText, stayOfferStatus, withdrawStayOffer, StayRequestError, type ServiceOffer } from '../stayApi';

afterEach(() => vi.unstubAllGlobals());
const offer: ServiceOffer = {
  id: 3, stayInquiryId: 12, serviceId: 5, serviceName: 'Deluxe', startsAtUtc: '2026-12-20T07:00:00Z', endsAtUtc: '2026-12-22T05:00:00Z',
  quantity: 2, totalPrice: 2400000, note: null, status: 'Open', expiresAtUtc: '2026-12-10T03:00:00Z', serviceBookingId: null,
  paymentPolicy: 'Full', depositPercent: null, amountDueOnline: 2400000,
};
function respond(body: unknown, status = 200) {
  const fetcher = vi.fn().mockImplementation(async () => Response.json(body, { status }));
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

describe('TM-231 stay offer client', () => {
  it('creates an offer through the provider proxy with a trimmed note', async () => {
    const fetcher = respond(offer);
    const result = await createStayOffer(12, { serviceId: 5, quantity: 2, totalPrice: 2400000, note: '  Bữa sáng ' });
    expect(result).toEqual(offer);
    expect(fetcher.mock.calls[0][0]).toBe('/api/provider/stays/inquiries/12/offers');
    expect(fetcher.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ serviceId: 5, quantity: 2, totalPrice: 2400000, note: 'Bữa sáng' });
  });

  it('omits an empty note and withdraws through the offers route', async () => {
    const fetcher = respond({ ...offer, status: 'Withdrawn' });
    await createStayOffer(12, { serviceId: 5, quantity: 1, totalPrice: 1000000, note: '   ' });
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ serviceId: 5, quantity: 1, totalPrice: 1000000 });
    expect((await withdrawStayOffer(3)).status).toBe('Withdrawn');
    expect(fetcher.mock.calls[1][0]).toBe('/api/provider/stays/offers/3/withdraw');
    expect(fetcher.mock.calls[1][1].method).toBe('POST');
  });

  it('labels every offer status in Vietnamese', () => {
    expect(stayOfferStatus).toEqual({ Open: 'Đang hiệu lực', Accepted: 'Đã được chấp nhận', Expired: 'Đã hết hạn', Withdrawn: 'Đã rút' });
  });

  it.each([
    ['ServiceOffer.ServiceMismatch', 'phòng'],
    ['ServiceBooking.ChannelNotReady', 'kênh thanh toán'],
    ['ServiceBooking.AmountTooSmall', '2.000'],
    ['ServiceOffer.NotOpen', 'báo giá'],
    ['ServiceOffer.Expired', 'báo giá'],
    ['Stay.Conflict', 'liên hệ'],
    ['Stay.InvalidInput', 'giá'],
  ])('explains %s in Vietnamese', async (code, fragment) => {
    respond({ errorCode: code }, 409);
    const error = await createStayOffer(12, { serviceId: 5, quantity: 1, totalPrice: 1000000 }).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(StayRequestError);
    expect(offerErrorText(error).toLowerCase()).toContain(fragment);
  });

  it('falls back to the request error message for an unknown failure', () => {
    expect(offerErrorText(new StayRequestError('Không thể tải dữ liệu lưu trú.', 500))).toBe('Không thể tải dữ liệu lưu trú.');
    expect(offerErrorText(new Error('boom'))).toBe('Không thể xử lý báo giá. Vui lòng thử lại.');
  });
});
