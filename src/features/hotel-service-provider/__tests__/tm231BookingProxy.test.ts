import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proxyProviderWorkflow } from '../server/workflowProxy';

vi.mock('server-only', () => ({}));
const mocks = vi.hoisted(() => ({ fetchBackend: vi.fn(), sameOrigin: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'refresh-token' }) }) }));
vi.mock('@/lib/server/backend', () => ({ fetchBackend: mocks.fetchBackend }));
vi.mock('@/lib/server/adminSession', () => ({
  ADMIN_ACCESS_TOKEN_COOKIE: 'admin',
  isSameOriginRequest: mocks.sameOrigin,
  verifyAdminSessionFromCookies: vi.fn(),
}));

const origin = 'http://localhost:3000';
const KEY = '3f9d8a52-6b0e-4d0b-9a64-0f8a9c2a1111';
const VERSION = 'AAAAAAAAB9E=';

function session(role = 'ServiceProvider', mustChangePassword = false) {
  return Response.json({ success: true, data: { accessToken: 'access', role, status: 'Active', mustChangePassword } });
}

function backend(response: Response, role = 'ServiceProvider') {
  mocks.fetchBackend.mockImplementation(async (path: string) => (path.endsWith('/auth/web/refresh') ? session(role) : response.clone()));
}

function post(operation: 'cancel' | 'refund-confirmation' | 'decision', body: unknown, { key = KEY, id = '9' } = {}) {
  return proxyProviderWorkflow(new Request(`${origin}/api/provider/service-booking-requests/${id}/${operation}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin, ...(key ? { 'Idempotency-Key': key } : {}) },
    body: JSON.stringify(body),
  }), id, operation);
}

const forwarded = () => mocks.fetchBackend.mock.calls.find(([path]) => !String(path).endsWith('/auth/web/refresh'));

describe('TM-231 provider cancel and refund proxy', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.sameOrigin.mockReturnValue(true);
  });

  it('forwards a trimmed cancellation reason with the row version and the key', async () => {
    backend(Response.json({ id: 9, status: 'Cancelled' }));
    const response = await post('cancel', { reason: '  Hết phòng  ', rowVersion: VERSION, extra: 'ignored' });
    expect(response.status).toBe(200);
    const [path, init] = forwarded()!;
    expect(path).toBe('/api/v1/provider/service-booking-requests/9/cancel');
    expect(init.method).toBe('POST');
    expect(init.headers['Idempotency-Key']).toBe(KEY);
    expect(JSON.parse(init.body)).toEqual({ reason: 'Hết phòng', rowVersion: VERSION });
  });

  it('forwards a suggested time with a rejection only, normalised to UTC', async () => {
    backend(Response.json({ id: 9, status: 'Rejected' }));
    await post('decision', { decision: 'Rejected', reason: ' Hết bàn ', rowVersion: VERSION, suggestedStartsAt: '2026-12-25T20:30:00+07:00' });
    expect(JSON.parse(forwarded()![1].body)).toEqual({ decision: 'Rejected', reason: 'Hết bàn', rowVersion: VERSION, suggestedStartsAt: '2026-12-25T13:30:00.000Z' });

    vi.resetAllMocks();
    mocks.sameOrigin.mockReturnValue(true);
    backend(Response.json({ id: 9, status: 'Confirmed' }));
    await post('decision', { decision: 'Confirmed', rowVersion: VERSION, suggestedStartsAt: '2026-12-25T13:30:00Z' });
    expect(JSON.parse(forwarded()![1].body)).toEqual({ decision: 'Confirmed', rowVersion: VERSION });
  });

  it('forwards a trimmed refund reference', async () => {
    backend(Response.json({ id: 9, refundStatus: 'Completed' }));
    expect((await post('refund-confirmation', { reference: ' FT-1 ', rowVersion: VERSION })).status).toBe(200);
    const [path, init] = forwarded()!;
    expect(path).toBe('/api/v1/provider/service-booking-requests/9/refund-confirmation');
    expect(JSON.parse(init.body)).toEqual({ reference: 'FT-1', rowVersion: VERSION });
  });

  it.each([
    ['cancel', { reason: '', rowVersion: VERSION }],
    ['cancel', { reason: '   ', rowVersion: VERSION }],
    ['cancel', { rowVersion: VERSION }],
    ['cancel', { reason: 'x'.repeat(1001), rowVersion: VERSION }],
    ['cancel', { reason: 12, rowVersion: VERSION }],
    ['cancel', { reason: 'ok', rowVersion: 'not base64!' }],
    ['cancel', { reason: 'ok' }],
    ['refund-confirmation', { reference: '', rowVersion: VERSION }],
    ['refund-confirmation', { reference: 'r'.repeat(101), rowVersion: VERSION }],
    ['refund-confirmation', { reference: 5, rowVersion: VERSION }],
    ['refund-confirmation', { reference: 'FT-1' }],
  ] as const)('rejects %s with %j before reaching the backend', async (operation, body) => {
    backend(Response.json({}));
    expect((await post(operation, body)).status).toBe(400);
    expect(forwarded()).toBeUndefined();
  });

  it('accepts the boundary lengths 1000 and 100', async () => {
    backend(Response.json({ id: 9 }));
    expect((await post('cancel', { reason: 'x'.repeat(1000), rowVersion: VERSION })).status).toBe(200);
    expect((await post('refund-confirmation', { reference: 'r'.repeat(100), rowVersion: VERSION })).status).toBe(200);
  });

  it('requires a same-origin request, a GUID key, the POST method and a numeric id', async () => {
    backend(Response.json({}));
    mocks.sameOrigin.mockReturnValue(false);
    expect((await post('cancel', { reason: 'ok', rowVersion: VERSION })).status).toBe(403);
    mocks.sameOrigin.mockReturnValue(true);
    expect((await post('cancel', { reason: 'ok', rowVersion: VERSION }, { key: '' })).status).toBe(400);
    expect((await post('cancel', { reason: 'ok', rowVersion: VERSION }, { key: 'not-a-guid' })).status).toBe(400);
    expect((await post('cancel', { reason: 'ok', rowVersion: VERSION }, { id: '9/../1' })).status).toBe(400);
    expect((await proxyProviderWorkflow(new Request(`${origin}/x`, { method: 'GET' }), '9', 'cancel')).status).toBe(405);
    expect(forwarded()).toBeUndefined();
  });

  it.each(['Traveler', 'Staff', 'TourOperator'])('refuses a %s session', async (role) => {
    backend(Response.json({}), role);
    expect((await post('cancel', { reason: 'ok', rowVersion: VERSION })).status).toBe(403);
    expect(forwarded()).toBeUndefined();
  });

  it.each([
    ['ServiceBooking.RefundNotPending', 409],
    ['ServiceBooking.ChannelNotReady', 409],
    ['ServiceBooking.PaymentWindowTooShort', 422],
    ['ServiceBooking.AmountTooSmall', 422],
    ['ServiceOffer.ServiceMismatch', 409],
    ['ServiceOffer.NotOpen', 409],
    ['ServiceOffer.Expired', 409],
    ['ServiceProviderRequest.VersionConflict', 409],
  ])('keeps the safe error code %s', async (errorCode, status) => {
    backend(Response.json({ errorCode, detail: 'internal details' }, { status }));
    const response = await post('refund-confirmation', { reference: 'FT-1', rowVersion: VERSION });
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ errorCode });
  });
});

describe('TM-231 prepaid outcome proxy', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.sameOrigin.mockReturnValue(true);
  });

  const outcome = (body: unknown) => proxyProviderWorkflow(new Request(`${origin}/api/provider/service-booking-requests/9/outcome`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', origin, 'Idempotency-Key': KEY }, body: JSON.stringify(body),
  }), '9', 'outcome');

  it('lets a Completed outcome through without an amount so the backend bills a prepaid booking on its price', async () => {
    backend(Response.json({ id: 9, status: 'Completed' }));
    expect((await outcome({ outcome: 'Completed', rowVersion: VERSION })).status).toBe(200);
    expect(JSON.parse(forwarded()![1].body)).toEqual({ outcome: 'Completed', rowVersion: VERSION });
  });

  it('still forwards a positive amount and rejects a zero, negative or non-numeric one', async () => {
    backend(Response.json({ id: 9 }));
    expect((await outcome({ outcome: 'Completed', actualAmount: 250000, rowVersion: VERSION })).status).toBe(200);
    expect(JSON.parse(forwarded()![1].body)).toEqual({ outcome: 'Completed', actualAmount: 250000, rowVersion: VERSION });
    mocks.fetchBackend.mockClear();
    backend(Response.json({ id: 9 }));
    for (const actualAmount of [0, -1, '100', null]) {
      expect((await outcome({ outcome: 'Completed', actualAmount, rowVersion: VERSION })).status).toBe(400);
    }
    expect(forwarded()).toBeUndefined();
  });
});
