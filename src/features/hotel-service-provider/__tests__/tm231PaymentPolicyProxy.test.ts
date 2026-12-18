import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proxyProviderPaymentPolicy } from '../server/workflowProxy';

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
const policy = { serviceId: 7, paymentPolicy: 'PayAtVenue', depositPercent: null, channelStatus: 'Ready', onlinePaymentAvailable: true };

function backend(response: Response, role = 'ServiceProvider') {
  mocks.fetchBackend.mockImplementation(async (path: string) => (path.endsWith('/auth/web/refresh')
    ? Response.json({ success: true, data: { accessToken: 'access', role, status: 'Active', mustChangePassword: false } })
    : response.clone()));
}
const forwarded = () => mocks.fetchBackend.mock.calls.find(([path]) => !String(path).endsWith('/auth/web/refresh'));
const put = (body: unknown, id = '7') => proxyProviderPaymentPolicy(new Request(`${origin}/api/provider/commercial-services/${id}/payment-policy`, {
  method: 'PUT', headers: { 'Content-Type': 'application/json', origin }, body: JSON.stringify(body),
}), id);

describe('TM-231 payment policy proxy', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.sameOrigin.mockReturnValue(true);
  });

  it('reads the policy of one service and wraps it in the workflow envelope', async () => {
    backend(Response.json(policy));
    const response = await proxyProviderPaymentPolicy(new Request(`${origin}/x`), '7');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, data: policy });
    expect(forwarded()![0]).toBe('/api/v1/provider/commercial-services/7/payment-policy');
  });

  it.each(['PayAtVenue', 'Full'])('forwards only the policy %s', async (paymentPolicy) => {
    backend(Response.json({ ...policy, paymentPolicy }));
    expect((await put({ paymentPolicy, depositPercent: 30, extra: 'x' })).status).toBe(200);
    const [path, init] = forwarded()!;
    expect(path).toBe('/api/v1/provider/commercial-services/7/payment-policy');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ paymentPolicy });
  });

  it.each([{ paymentPolicy: 'Deposit', depositPercent: 30 }, { paymentPolicy: 'Deposit' }, { paymentPolicy: 'Later' }, { paymentPolicy: '' }, { paymentPolicy: 5 }, {}])(
    'rejects %j before reaching the backend (the percentage deposit is retired)', async (body) => {
      backend(Response.json(policy));
      expect((await put(body)).status).toBe(400);
      expect(forwarded()).toBeUndefined();
    });

  it('requires a numeric id, the right method, same origin and a Service Provider session', async () => {
    backend(Response.json(policy));
    expect((await put({ paymentPolicy: 'Full' }, '7/../8')).status).toBe(400);
    expect((await proxyProviderPaymentPolicy(new Request(`${origin}/x`, { method: 'POST' }), '7')).status).toBe(405);
    mocks.sameOrigin.mockReturnValue(false);
    expect((await put({ paymentPolicy: 'Full' })).status).toBe(403);
    mocks.sameOrigin.mockReturnValue(true);
    backend(Response.json(policy), 'TourOperator');
    expect((await put({ paymentPolicy: 'Full' })).status).toBe(403);
    expect((await proxyProviderPaymentPolicy(new Request(`${origin}/x`), '7')).status).toBe(403);
    expect(forwarded()).toBeUndefined();
  });

  it('keeps the channel error and hides backend details', async () => {
    backend(Response.json({ errorCode: 'ServiceBooking.ChannelNotReady', detail: 'internal' }, { status: 409 }));
    const response = await put({ paymentPolicy: 'Full' });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ errorCode: 'ServiceBooking.ChannelNotReady' });
  });
});
