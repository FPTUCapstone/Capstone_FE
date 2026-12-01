import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ cookies: vi.fn(), verify: vi.fn(), backend: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: mocks.cookies }));
vi.mock('@/lib/server/backend', () => ({ fetchBackend: mocks.backend }));
vi.mock('@/lib/server/adminSession', async original => ({ ...await original<typeof import('@/lib/server/adminSession')>(), verifyAdminSessionFromCookies: mocks.verify }));
import { proxyRouteById, proxyRoutes } from './route-proxy';
beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookies.mockResolvedValue({ get: () => ({ value: 'staff-token' }) });
  mocks.verify.mockReturnValue({ role: 'Staff' });
  mocks.backend.mockResolvedValue(Response.json({ id: 1 }, { status: 201 }));
});
const post = (origin = 'http://localhost:3001') => new Request('http://localhost:3001/api/admin/routes', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'Idempotency-Key': 'key' }, body: '{}' });
describe('Staff routes BFF', () => {
  it('forwards the operation key and bearer only from sealed Staff cookies', async () => {
    const response = await proxyRoutes(post());
    expect(response.status).toBe(201);
    expect(mocks.backend.mock.calls[0][1].headers).toMatchObject({ Authorization: 'Bearer staff-token', 'Idempotency-Key': 'key' });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });
  it('refuses Administrator before calling the backend', async () => {
    mocks.verify.mockReturnValue({ role: 'Administrator' });
    const response = await proxyRoutes(post());
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ errorCode: 'MSG126' });
    expect(mocks.backend).not.toHaveBeenCalled();
  });
  it('refuses unsealed sessions and cross-origin writes', async () => {
    mocks.verify.mockReturnValue(null);
    expect((await proxyRoutes(post())).status).toBe(401);
    expect((await proxyRoutes(post('https://attacker.test'))).status).toBe(403);
    expect(mocks.backend).not.toHaveBeenCalled();
  });
  it('preserves domain errors but normalizes database failure', async () => {
    mocks.backend.mockResolvedValueOnce(Response.json({ errorCode: 'MSG141' }, { status: 400 }));
    expect(await (await proxyRoutes(post())).json()).toMatchObject({ errorCode: 'MSG141' });
    mocks.backend.mockRejectedValueOnce(new Error('database connection secret'));
    const response = await proxyRoutes(post());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ errorCode: 'MSG127' });
  });
  it('only forwards supported list query parameters', async () => {
    await proxyRoutes(new Request('http://localhost:3001/api/admin/routes?page=2&pageSize=20&token=untrusted'));
    expect(mocks.backend.mock.calls[0][0]).toBe('/api/v1/admin/routes?page=2&pageSize=20');
  });
});

const byId = (method: string, origin = 'http://localhost:3001', contentType = 'application/json') => new Request('http://localhost:3001/api/admin/routes/12', { method, headers: { Origin: origin, 'Content-Type': contentType }, body: method === 'GET' ? undefined : '{"concurrencyToken":"T"}' });
describe('Staff route by id BFF (UC-55)', () => {
  it('forwards GET detail with the bearer to the versioned backend path', async () => {
    mocks.backend.mockResolvedValueOnce(Response.json({ id: 12 }));
    const response = await proxyRouteById(byId('GET'), '12');
    expect(response.status).toBe(200);
    expect(mocks.backend.mock.calls[0][0]).toBe('/api/v1/admin/routes/12');
    expect(mocks.backend.mock.calls[0][1].headers).toMatchObject({ Authorization: 'Bearer staff-token' });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });
  it('forwards the PUT body without an idempotency key', async () => {
    mocks.backend.mockResolvedValueOnce(Response.json({ id: 12 }));
    await proxyRouteById(byId('PUT'), '12');
    expect(mocks.backend.mock.calls[0][0]).toBe('/api/v1/admin/routes/12');
    expect(mocks.backend.mock.calls[0][1].method).toBe('PUT');
    expect(mocks.backend.mock.calls[0][1].body).toBe('{"concurrencyToken":"T"}');
    expect(mocks.backend.mock.calls[0][1].headers).not.toHaveProperty('Idempotency-Key');
  });
  it.each(['deactivate', 'activate'] as const)('forwards POST %s to its own backend path', async action => {
    mocks.backend.mockResolvedValueOnce(Response.json({ id: 12 }));
    await proxyRouteById(byId('POST'), '12', action);
    expect(mocks.backend.mock.calls[0][0]).toBe(`/api/v1/admin/routes/12/${action}`);
  });
  it('refuses Administrator before calling the backend', async () => {
    mocks.verify.mockReturnValue({ role: 'Administrator' });
    const response = await proxyRouteById(byId('GET'), '12');
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ errorCode: 'MSG126' });
    expect(mocks.backend).not.toHaveBeenCalled();
  });
  it('refuses unsealed sessions and cross-origin writes', async () => {
    expect((await proxyRouteById(byId('PUT', 'https://attacker.test'), '12')).status).toBe(403);
    mocks.verify.mockReturnValue(null);
    expect((await proxyRouteById(byId('GET'), '12')).status).toBe(401);
    expect(mocks.backend).not.toHaveBeenCalled();
  });
  it.each(['abc', '0', '-1', '1.5', '12/../1', ''])('rejects the route id %j with 400 before calling the backend', async id => {
    const response = await proxyRouteById(byId('GET'), id);
    expect(response.status).toBe(400);
    expect(mocks.backend).not.toHaveBeenCalled();
  });
  it('requires JSON for writes', async () => {
    expect((await proxyRouteById(byId('PUT', 'http://localhost:3001', 'text/plain'), '12')).status).toBe(415);
    expect(mocks.backend).not.toHaveBeenCalled();
  });
  it('passes 404 and 409 domain bodies through and normalizes failures', async () => {
    mocks.backend.mockResolvedValueOnce(Response.json({ errorCode: 'Routes.NotFound' }, { status: 404 }));
    expect(await (await proxyRouteById(byId('GET'), '12')).json()).toMatchObject({ errorCode: 'Routes.NotFound' });
    mocks.backend.mockResolvedValueOnce(Response.json({ errorCode: 'Routes.StaleVersion' }, { status: 409 }));
    const stale = await proxyRouteById(byId('PUT'), '12');
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ errorCode: 'Routes.StaleVersion' });
    mocks.backend.mockResolvedValueOnce(new Response('boom', { status: 500 }));
    const failed = await proxyRouteById(byId('GET'), '12');
    expect(failed.status).toBe(503);
    expect(await failed.json()).toMatchObject({ errorCode: 'MSG127' });
    mocks.backend.mockRejectedValueOnce(new Error('secret'));
    expect((await proxyRouteById(byId('GET'), '12')).status).toBe(503);
  });
  it('rejects methods that do not belong to the endpoint', async () => {
    expect((await proxyRouteById(byId('POST'), '12')).status).toBe(405);
    expect((await proxyRouteById(byId('PUT'), '12', 'activate')).status).toBe(405);
    expect(mocks.backend).not.toHaveBeenCalled();
  });
});
