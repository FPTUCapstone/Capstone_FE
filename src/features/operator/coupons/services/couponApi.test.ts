import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthStorage } from '@/features/auth/session/authSession';
import { webRefresh } from '@/lib/authApi';
import { createCoupon, getEligibleCouponTours, listOperatorCoupons, listOperatorCouponsPaged, getOperatorCoupon, updateOperatorCoupon, setOperatorCouponActivation } from './couponApi';

const backendCoupon = {
  couponId: 31, ownerOperatorUserId: 101, code: 'TRIP10', name: 'Trip 10',
  discountType: 'Percentage', discountValue: 10, maxDiscountAmount: 50000,
  minOrderAmount: 100000, usageLimit: null, usageLimitPerUser: 1, usedCount: 2,
  validFromUtc: '2026-10-01T00:00:00Z', validToUtc: '2026-12-01T00:00:00Z',
  status: 'Active', createdAtUtc: '2026-09-01T00:00:00Z', updatedAtUtc: '2026-10-01T00:00:00Z',
  applicableTourIds: [4, 5],
};

vi.mock('@/features/auth/session/authSession', () => ({
  AuthStorage: { getAccessToken: vi.fn(), getSessionOwner: vi.fn(() => null) },
}));

vi.mock('@/lib/authApi', () => ({
  webRefresh: vi.fn(),
}));

describe('couponApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('loads eligible tours with the in-memory bearer token', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue('access-token');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([
      { tourId: 1, title: 'Da Nang highlights', destination: 'Da Nang', basePrice: 500000 },
    ]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getEligibleCouponTours()).resolves.toEqual([
      { id: 1, title: 'Da Nang highlights', destination: 'Da Nang', basePrice: 500000 },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/operator\/coupons\/eligible-tours$/),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer access-token' }) }),
    );
  });

  it('omits cap for a flat coupon and sends trimmed campaign name', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue('access-token');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ couponId: 3, code: 'FLAT100' }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    await createCoupon({
      code: 'flat100', name: '  Flat 100k promo  ', discountType: 'Flat', discountValue: 100000,
      minOrderAmount: 200000, usageLimit: null, usageLimitPerUser: null,
      validFromUtc: '2026-10-05T00:00:00Z', validToUtc: '2026-10-06T00:00:00Z', applicableTourIds: [1],
    });

    const body = JSON.parse(fetchMock.mock.calls[0][1].body) as Record<string, unknown>;
    expect(body).toEqual(expect.objectContaining({ code: 'FLAT100', name: 'Flat 100k promo', discountType: 'Flat' }));
    expect(body).not.toHaveProperty('maxDiscountAmount');
  });

  it('reads coupon error codes from RFC 7807 extensions', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue('access-token');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      title: 'This coupon code already exists.',
      extensions: { errorCode: 'coupon.code_conflict' },
    }), { status: 409 })));

    await expect(createCoupon({
      code: 'TRIP10', name: 'Trip 10', discountType: 'Flat', discountValue: 100000,
      minOrderAmount: 0, usageLimit: null, usageLimitPerUser: null,
      validFromUtc: '2026-10-05T00:00:00Z', validToUtc: '2026-10-06T00:00:00Z', applicableTourIds: [1],
    })).rejects.toMatchObject({ status: 409, code: 'coupon.code_conflict' });
  });

  it('loads and validates owned coupon responses with the bearer token', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue('access-token');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([backendCoupon]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(listOperatorCoupons()).resolves.toEqual([backendCoupon]);
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/\/operator\/coupons$/),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer access-token' }) }));

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(backendCoupon), { status: 200 }));
    await expect(getOperatorCoupon('31')).resolves.toEqual(backendCoupon);
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/operator\/coupons\/31$/);
  });

  it('rejects malformed coupon records and invalid IDs without a request', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue('access-token');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([{ ...backendCoupon, usedCount: '2' }]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(listOperatorCoupons()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    await expect(getOperatorCoupon('TRIP10')).rejects.toMatchObject({ code: 'INVALID_ID' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('serializes the full update including null limits and maps usage conflict', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue('access-token');
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(backendCoupon), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ errorCode: 'coupon.usage_conflict' }), { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);
    const input = {
      name: 'Trip 10', discountType: 'Percentage' as const, discountValue: 12,
      maxDiscountAmount: 50000, minOrderAmount: 100000, usageLimit: null,
      usageLimitPerUser: null, validFromUtc: backendCoupon.validFromUtc,
      validToUtc: backendCoupon.validToUtc, applicableTourIds: [4, 5],
    };
    await expect(updateOperatorCoupon('31', input)).resolves.toEqual(backendCoupon);
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual(input);
    await expect(updateOperatorCoupon('31', input)).rejects.toMatchObject({ status: 409, code: 'coupon.usage_conflict' });
  });

  it('keeps activation separate and validates its response', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue('access-token');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...backendCoupon, status: 'Disabled' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(setOperatorCouponActivation('31', false)).resolves.toMatchObject({ status: 'Disabled' });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/operator\/coupons\/31\/deactivate$/);
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
  });

  it('keeps safe field errors from a validation problem response', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue('access-token');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      title: 'One or more validation errors occurred.',
      errors: { Name: ['Name must not exceed 120 characters.'] },
    }), { status: 400 })));

    await expect(updateOperatorCoupon('31', {
      name: 'N'.repeat(121), discountType: 'Percentage', discountValue: 10,
      maxDiscountAmount: 50000, minOrderAmount: 0, usageLimit: null,
      usageLimitPerUser: 1, validFromUtc: backendCoupon.validFromUtc,
      validToUtc: backendCoupon.validToUtc, applicableTourIds: [4],
    })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { Name: 'Giá trị không hợp lệ.' },
    });
  });

  it('refreshes and retries createCoupon once when the backend returns 401', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue('stale-token');
    vi.mocked(AuthStorage.getSessionOwner).mockReturnValue({
      userId: 101, role: 'TourOperator', expiresAtUtc: '2026-12-01T00:00:00Z',
    });
    vi.mocked(webRefresh).mockResolvedValueOnce({
      userId: 101, email: 'op@test.dev', fullName: 'Operator', role: 'TourOperator',
      status: 'Active', applicationStatus: 'Approved', applicationUnresolved: false,
      accessToken: 'fresh-token', accessTokenExpiresAtUtc: '2026-12-01T01:00:00Z',
    });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ couponId: 8, code: 'TRIP10' }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(createCoupon({
      code: 'TRIP10', name: 'Summer Promo', discountType: 'Flat', discountValue: 50000,
      minOrderAmount: 100000, usageLimit: null, usageLimitPerUser: null,
      validFromUtc: '2026-12-01T00:00:00Z', validToUtc: '2026-12-10T00:00:00Z', applicableTourIds: [1],
    })).resolves.toEqual({ couponId: 8, code: 'TRIP10' });

    expect(webRefresh).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1].headers).toEqual(
      expect.objectContaining({ Authorization: 'Bearer fresh-token' }),
    );
  });

  it('refreshes proactively before sending createCoupon when token expired but session owner exists', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue(null);
    vi.mocked(AuthStorage.getSessionOwner).mockReturnValue({
      userId: 101, role: 'TourOperator', expiresAtUtc: '2026-12-01T00:00:00Z',
    });
    vi.mocked(webRefresh).mockResolvedValueOnce({
      userId: 101, email: 'op@test.dev', fullName: 'Operator', role: 'TourOperator',
      status: 'Active', applicationStatus: 'Approved', applicationUnresolved: false,
      accessToken: 'renewed-token', accessTokenExpiresAtUtc: '2026-12-01T01:00:00Z',
    });
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ couponId: 9, code: 'TRIP20' }), { status: 201 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(createCoupon({
      code: 'TRIP20', name: 'Autumn Promo', discountType: 'Flat', discountValue: 50000,
      minOrderAmount: 100000, usageLimit: null, usageLimitPerUser: null,
      validFromUtc: '2026-12-01T00:00:00Z', validToUtc: '2026-12-10T00:00:00Z', applicableTourIds: [1],
    })).resolves.toEqual({ couponId: 9, code: 'TRIP20' });

    expect(webRefresh).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].headers).toEqual(
      expect.objectContaining({ Authorization: 'Bearer renewed-token' }),
    );
  });

  it('surfaces transient refresh failure (503) without reporting session expired', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue('stale-token');
    vi.mocked(AuthStorage.getSessionOwner).mockReturnValue({
      userId: 101, role: 'TourOperator', expiresAtUtc: '2026-12-01T00:00:00Z',
    });
    vi.mocked(webRefresh).mockRejectedValueOnce({ status: 503, code: 'SERVER_ERROR', message: 'Unavailable' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 })));

    await expect(createCoupon({
      code: 'TRIP10', name: 'Summer Promo', discountType: 'Flat', discountValue: 50000,
      minOrderAmount: 100000, usageLimit: null, usageLimitPerUser: null,
      validFromUtc: '2026-12-01T00:00:00Z', validToUtc: '2026-12-10T00:00:00Z', applicableTourIds: [1],
    })).rejects.toMatchObject({ status: 503, code: 'NETWORK' });
  });

  it('surfaces 401 when refresh definitively rejects the session', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue('stale-token');
    vi.mocked(AuthStorage.getSessionOwner).mockReturnValue({
      userId: 101, role: 'TourOperator', expiresAtUtc: '2026-12-01T00:00:00Z',
    });
    vi.mocked(webRefresh).mockRejectedValueOnce({ status: 401, code: 'AUTH_TOKEN_INVALID', message: 'Expired' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 })));

    await expect(createCoupon({
      code: 'TRIP10', name: 'Summer Promo', discountType: 'Flat', discountValue: 50000,
      minOrderAmount: 100000, usageLimit: null, usageLimitPerUser: null,
      validFromUtc: '2026-12-01T00:00:00Z', validToUtc: '2026-12-10T00:00:00Z', applicableTourIds: [1],
    })).rejects.toMatchObject({ status: 401, code: 'AUTH_REQUIRED' });
  });

  it('loads paged coupons with status, search, and tab counts from /paged endpoint', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue('access-token');
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({
      items: [backendCoupon],
      page: 2,
      pageSize: 10,
      totalCount: 15,
      totalPages: 2,
      tabCounts: { all: 20, active: 15, scheduled: 2, inactive: 1, expired: 2 },
      totalRedemptions: 88,
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const page = await listOperatorCouponsPaged({ status: 'Active', search: 'TRIP', page: 2, pageSize: 10 });
    expect(page.totalCount).toBe(15);
    expect(page.totalPages).toBe(2);
    expect(page.totalRedemptions).toBe(88);
    expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(/\/operator\/coupons\/paged\?page=2&pageSize=10&status=Active&search=TRIP$/);
  });

  it('falls back to legacy array endpoint when /paged returns 404', async () => {
    vi.mocked(AuthStorage.getAccessToken).mockReturnValue('access-token');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ title: 'Not Found' }), { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([backendCoupon]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const page = await listOperatorCouponsPaged({ page: 1, pageSize: 10 });
    expect(page.items).toHaveLength(1);
    expect(page.totalCount).toBe(1);
    expect(page.totalPages).toBe(1);
    expect(page.totalRedemptions).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
