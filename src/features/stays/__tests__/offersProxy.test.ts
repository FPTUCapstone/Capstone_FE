import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const mocks = vi.hoisted(() => ({ fetchBackend: vi.fn(), sameOrigin: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'refresh-token' }) }) }));
vi.mock('@/lib/server/backend', () => ({ fetchBackend: mocks.fetchBackend }));
vi.mock('@/lib/server/adminSession', () => ({
  ADMIN_ACCESS_TOKEN_COOKIE: 'admin',
  isSameOriginRequest: mocks.sameOrigin,
  verifyAdminSessionFromCookies: vi.fn(),
}));
import { GET, POST } from '../../../../app/api/provider/stays/[...segments]/route';

const origin = 'http://localhost:3000';
const offer = { serviceId: 5, quantity: 2, totalPrice: 2400000, note: '  Bữa sáng  ' };

function backend(response: Response, role = 'ServiceProvider') {
  mocks.fetchBackend.mockImplementation(async (path: string) => (path.endsWith('/auth/web/refresh')
    ? Response.json({ success: true, data: { accessToken: 'access', role, status: 'Active', mustChangePassword: false } })
    : response.clone()));
}
const forwarded = () => mocks.fetchBackend.mock.calls.find(([path]) => !String(path).endsWith('/auth/web/refresh'));
const call = (handler: typeof POST, path: string, body?: unknown, method = 'POST') => handler(
  new Request(`${origin}/api/provider/stays/${path}`, {
    method, headers: { 'Content-Type': 'application/json', origin },
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  }),
  { params: Promise.resolve({ segments: path.split('/') }) },
);

describe('TM-231 stay offers proxy', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.sameOrigin.mockReturnValue(true);
  });

  it('creates an offer with only the allowed, trimmed fields', async () => {
    backend(Response.json({ id: 3, status: 'Open' }));
    const response = await call(POST, 'inquiries/12/offers', { ...offer, providerUserId: 99 });
    expect(response.status).toBe(200);
    const [path, init] = forwarded()!;
    expect(path).toBe('/api/v1/provider/stay-inquiries/12/offers');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer access');
    expect(JSON.parse(init.body)).toEqual({ serviceId: 5, quantity: 2, totalPrice: 2400000, note: 'Bữa sáng' });
  });

  it('omits an empty note', async () => {
    backend(Response.json({ id: 3 }));
    await call(POST, 'inquiries/12/offers', { serviceId: 5, quantity: 1, totalPrice: 1000000, note: '   ' });
    expect(JSON.parse(forwarded()![1].body)).toEqual({ serviceId: 5, quantity: 1, totalPrice: 1000000 });
  });

  it.each([
    { ...offer, serviceId: 0 }, { ...offer, serviceId: 1.5 }, { ...offer, serviceId: '5' },
    { ...offer, quantity: 0 }, { ...offer, quantity: 1.5 }, { ...offer, quantity: '2' },
    { ...offer, totalPrice: 0 }, { ...offer, totalPrice: -1 }, { ...offer, totalPrice: 100.5 }, { ...offer, totalPrice: 10_000_000_000 }, { ...offer, totalPrice: '100' },
    { ...offer, note: 'n'.repeat(1001) }, { ...offer, note: 5 },
    {},
  ])('rejects %j before reaching the backend', async (body) => {
    backend(Response.json({}));
    expect((await call(POST, 'inquiries/12/offers', body)).status).toBe(400);
    expect(forwarded()).toBeUndefined();
  });

  it('accepts the boundary values', async () => {
    backend(Response.json({ id: 3 }));
    expect((await call(POST, 'inquiries/12/offers', { serviceId: 1, quantity: 1, totalPrice: 9_999_999_999, note: 'n'.repeat(1000) })).status).toBe(200);
  });

  it('rejects malformed JSON', async () => {
    backend(Response.json({}));
    expect((await call(POST, 'inquiries/12/offers', '{not json')).status).toBe(400);
    expect(forwarded()).toBeUndefined();
  });

  it('withdraws an offer on its own backend route', async () => {
    backend(Response.json({ id: 3, status: 'Withdrawn' }));
    expect((await call(POST, 'offers/3/withdraw')).status).toBe(200);
    const [path, init] = forwarded()!;
    expect(path).toBe('/api/v1/provider/service-offers/3/withdraw');
    expect(init.method).toBe('POST');
  });

  it.each([
    ['POST', 'inquiries/x/offers'], ['POST', 'inquiries/12/offers/extra'], ['POST', 'offers/3'], ['POST', 'offers/x/withdraw'],
    ['GET', 'offers/3/withdraw'], ['PUT', 'inquiries/12/offers'], ['POST', 'offers/3/withdraw/more'],
  ])('does not expose %s %s', async (method, path) => {
    backend(Response.json({}));
    const handler = method === 'GET' ? GET : POST;
    expect((await call(handler, path, method === 'GET' ? undefined : offer, method)).status).toBe(404);
    expect(forwarded()).toBeUndefined();
  });

  it('requires same origin and a Service Provider session', async () => {
    backend(Response.json({}));
    mocks.sameOrigin.mockReturnValue(false);
    expect((await call(POST, 'inquiries/12/offers', offer)).status).toBe(403);
    mocks.sameOrigin.mockReturnValue(true);
    backend(Response.json({}), 'TourOperator');
    expect((await call(POST, 'offers/3/withdraw')).status).toBe(401);
    expect(forwarded()).toBeUndefined();
  });

  it('passes the backend error through with its status', async () => {
    backend(Response.json({ errorCode: 'ServiceOffer.ServiceMismatch' }, { status: 409 }));
    const response = await call(POST, 'inquiries/12/offers', offer);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ errorCode: 'ServiceOffer.ServiceMismatch' });
  });
});
