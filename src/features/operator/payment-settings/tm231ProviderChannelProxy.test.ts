import { beforeEach, describe, expect, it, vi } from 'vitest';
const { cookiesMock, backend, adminSession } = vi.hoisted(() => ({ cookiesMock: vi.fn(), backend: vi.fn(), adminSession: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: cookiesMock }));
vi.mock('@/lib/server/backend', () => ({ fetchBackend: backend }));
vi.mock('@/lib/server/adminSession', async (load) => ({ ...await load<object>(), verifyAdminSessionFromCookies: adminSession }));
import { proxyPaymentChannel } from './paymentChannelProxy';

const origin = 'http://localhost:3001';
const request = (method = 'GET', body?: unknown, suffix = '') => new Request(`${origin}/api/provider/payment-channel${suffix}`, {
  method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { origin, 'content-type': 'application/json' } }),
});
const dto = { status: 'Ready', allowedActions: ['submit_credentials'], beneficiaryAccountName: 'HOTEL', apiKey: 'do-not-echo', detail: 'private' };
const session = (role: string) => backend.mockResolvedValueOnce(Response.json({ data: { role, accessToken: 'provider-bearer' } }));

beforeEach(() => {
  vi.resetAllMocks();
  cookiesMock.mockResolvedValue({ get: () => ({ value: 'refresh-token' }) });
  adminSession.mockReturnValue({ role: 'Administrator' });
});

describe('TM-231 provider payment channel proxy', () => {
  it('saves provider credentials server-side on the provider route and projects only safe fields', async () => {
    session('ServiceProvider'); backend.mockResolvedValueOnce(Response.json(dto));
    const response = await proxyPaymentChannel(request('PUT', {
      clientId: 'client', apiKey: 'secret', checksumKey: 'check', beneficiaryAccountName: 'HOTEL',
      beneficiaryAccountNumber: '12345', beneficiaryBankCode: '970422', injected: 'bad',
    }), 'provider');
    expect(response.status).toBe(200);
    expect(backend.mock.calls[1][0]).toBe('/api/v1/provider/payment-channel');
    expect(backend.mock.calls[1][1].headers.Authorization).toBe('Bearer provider-bearer');
    expect(JSON.parse(backend.mock.calls[1][1].body)).not.toHaveProperty('injected');
    const data = await response.json();
    expect(data.status).toBe('Ready');
    expect(data).not.toHaveProperty('apiKey');
    expect(data).not.toHaveProperty('detail');
    expect(response.headers.get('cache-control')).toContain('no-store');
  });

  it('reads and verifies on the provider routes only', async () => {
    session('ServiceProvider'); backend.mockResolvedValueOnce(Response.json(dto));
    expect((await proxyPaymentChannel(request(), 'provider')).status).toBe(200);
    expect(backend.mock.calls[1][0]).toBe('/api/v1/provider/payment-channel');
    backend.mockReset(); session('ServiceProvider'); backend.mockResolvedValueOnce(Response.json(dto));
    expect((await proxyPaymentChannel(request('POST', {}, '/verify'), 'provider', ['verify'])).status).toBe(200);
    expect(backend.mock.calls[1][0]).toBe('/api/v1/provider/payment-channel/verify');
  });

  it.each(['TourOperator', 'Traveler', 'Staff', 'Administrator'])('refuses a %s session on the provider route', async (role) => {
    session(role);
    expect((await proxyPaymentChannel(request(), 'provider')).status).toBe(403);
    expect(backend).toHaveBeenCalledTimes(1);
  });

  it('keeps refusing a Service Provider on the operator route', async () => {
    session('ServiceProvider');
    expect((await proxyPaymentChannel(request(), 'operator')).status).toBe(403);
    expect(backend).toHaveBeenCalledTimes(1);
  });

  it('denies foreign-origin writes, unknown operations and a missing session', async () => {
    const foreign = new Request(`${origin}/api/provider/payment-channel`, { method: 'PUT', headers: { origin: 'https://evil.test' } });
    expect((await proxyPaymentChannel(foreign, 'provider')).status).toBe(403);
    expect((await proxyPaymentChannel(request(), 'provider', ['secrets'])).status).toBe(404);
    expect((await proxyPaymentChannel(request('POST'), 'provider')).status).toBe(404);
    cookiesMock.mockResolvedValue({ get: () => undefined });
    expect((await proxyPaymentChannel(request(), 'provider')).status).toBe(401);
    expect(backend).not.toHaveBeenCalled();
  });

  it('sanitizes upstream errors', async () => {
    session('ServiceProvider');
    backend.mockResolvedValueOnce(Response.json({ errorCode: 'payment_channel.version_conflict', detail: 'secret' }, { status: 409 }));
    const response = await proxyPaymentChannel(request(), 'provider');
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ errorCode: 'payment_channel.version_conflict' });
  });
});
