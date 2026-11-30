import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { cookiesMock, fetchBackendMock } = vi.hoisted(() => ({ cookiesMock: vi.fn(), fetchBackendMock: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: cookiesMock }));
vi.mock('@/lib/server/backend', () => ({ fetchBackend: fetchBackendMock }));

import {
  ADMIN_ACCESS_TOKEN_COOKIE,
  ADMIN_SESSION_SEAL_COOKIE,
  ADMIN_SESSION_SECRET_ENV,
  createAdminSessionSeal,
} from '@/lib/server/adminSession';
import { proxyPoi } from './poi-proxy';

const SECRET = Buffer.from('0123456789abcdef0123456789abcdef', 'utf8').toString('base64url');

function cookiesFor(role: 'Administrator' | 'Staff') {
  const token = `${role.toLowerCase()}-token`;
  const seal = createAdminSessionSeal({ token, role, expiresAt: new Date(Date.now() + 600000), secret: SECRET })!;
  return { get: (name: string) => (name === ADMIN_ACCESS_TOKEN_COOKIE ? { value: token } : name === ADMIN_SESSION_SEAL_COOKIE ? { value: seal.seal } : undefined) };
}

let previous: string | undefined;
beforeEach(() => {
  vi.clearAllMocks();
  previous = process.env[ADMIN_SESSION_SECRET_ENV];
  process.env[ADMIN_SESSION_SECRET_ENV] = SECRET;
  fetchBackendMock.mockResolvedValue(new Response(JSON.stringify({ categories: [], tags: [] }), { status: 200 }));
});
afterEach(() => {
  if (previous === undefined) delete process.env[ADMIN_SESSION_SECRET_ENV]; else process.env[ADMIN_SESSION_SECRET_ENV] = previous;
});

describe('proxyPoi role rules', () => {
  it.each(['Staff', 'Administrator'] as const)('catalogue GET is open to %s (UC-52 edit form needs it)', async (role) => {
    cookiesMock.mockResolvedValue(cookiesFor(role));
    const response = await proxyPoi(new Request('http://localhost:3001/api/admin/pois/catalogue'), '/api/v1/admin/pois/catalogue');
    expect(response.status).toBe(200);
    expect(fetchBackendMock).toHaveBeenCalledTimes(1);
  });

  it('Create POST stays Staff-only: Administrator gets 403 and the backend is not called', async () => {
    cookiesMock.mockResolvedValue(cookiesFor('Administrator'));
    const request = new Request('http://localhost:3001/api/admin/pois', {
      method: 'POST', headers: { origin: 'http://localhost:3001', 'content-type': 'application/json' }, body: '{}',
    });
    expect((await proxyPoi(request, '/api/v1/admin/pois')).status).toBe(403);
    expect(fetchBackendMock).not.toHaveBeenCalled();
  });

  it('Create POST still works for Staff', async () => {
    cookiesMock.mockResolvedValue(cookiesFor('Staff'));
    fetchBackendMock.mockResolvedValue(new Response(JSON.stringify({ id: 1 }), { status: 201 }));
    const request = new Request('http://localhost:3001/api/admin/pois', {
      method: 'POST', headers: { origin: 'http://localhost:3001', 'content-type': 'application/json' }, body: '{}',
    });
    expect((await proxyPoi(request, '/api/v1/admin/pois')).status).toBe(201);
  });
});
