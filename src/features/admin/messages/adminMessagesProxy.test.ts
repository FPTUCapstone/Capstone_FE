import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  verifyAdminSessionFromCookies: vi.fn(),
  isSameOriginRequest: vi.fn(),
  fetchBackend: vi.fn(),
}));

vi.mock('next/headers', () => ({ cookies: mocks.cookies }));
vi.mock('@/lib/server/adminSession', () => ({
  ADMIN_ACCESS_TOKEN_COOKIE: 'tripmate_admin_access_token',
  verifyAdminSessionFromCookies: mocks.verifyAdminSessionFromCookies,
  isSameOriginRequest: mocks.isSameOriginRequest,
  jsonNoStore: (body: unknown, status: number) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } }),
}));
vi.mock('@/lib/server/backend', () => ({ fetchBackend: mocks.fetchBackend }));

import { proxyAdminMessages } from './adminMessagesProxy';

describe('proxyAdminMessages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isSameOriginRequest.mockReturnValue(true);
    mocks.cookies.mockResolvedValue({
      get: (name: string) =>
        name === 'tripmate_admin_access_token' ? { value: 'admin-jwt-token' } : undefined,
    });
    mocks.verifyAdminSessionFromCookies.mockReturnValue({
      role: 'Staff',
      userId: 500,
      mustChangePassword: false,
    });
  });

  it('returns 401 when admin session is missing', async () => {
    mocks.verifyAdminSessionFromCookies.mockReturnValue(null);
    const req = new Request('http://localhost:3000/api/admin/messages/direct-conversations');
    const res = await proxyAdminMessages(req, ['direct-conversations']);
    expect(res.status).toBe(401);
    expect(mocks.fetchBackend).not.toHaveBeenCalled();
  });

  it('returns 403 on cross-origin mutation requests', async () => {
    mocks.isSameOriginRequest.mockReturnValue(false);
    const req = new Request('http://localhost:3000/api/admin/messages/direct-conversations', {
      method: 'POST',
      body: JSON.stringify({ otherUserId: 12 }),
    });
    const res = await proxyAdminMessages(req, ['direct-conversations']);
    expect(res.status).toBe(403);
    expect(mocks.fetchBackend).not.toHaveBeenCalled();
  });

  it('blocks disallowed upstream routes with 404', async () => {
    const req = new Request('http://localhost:3000/api/admin/messages/users');
    const res = await proxyAdminMessages(req, ['users']);
    expect(res.status).toBe(404);
    expect(mocks.fetchBackend).not.toHaveBeenCalled();
  });

  it('forwards allowed GET direct-conversations with Bearer token and safe query params', async () => {
    mocks.fetchBackend.mockResolvedValue(
      Response.json({ items: [], nextBeforeConversationId: null }, { status: 200 }),
    );
    const req = new Request(
      'http://localhost:3000/api/admin/messages/direct-conversations?limit=50&ignored=1',
    );
    const res = await proxyAdminMessages(req, ['direct-conversations']);
    expect(res.status).toBe(200);
    expect(mocks.fetchBackend).toHaveBeenCalledWith(
      '/api/v1/direct-conversations?limit=50',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer admin-jwt-token' }),
      }),
    );
  });

  it('forwards allowed POST direct message with JSON body and Bearer token', async () => {
    mocks.fetchBackend.mockResolvedValue(Response.json({ messageId: 99 }, { status: 201 }));
    const payload = JSON.stringify({ content: 'Xin chào', clientMessageId: '11111111-1111-4111-8111-111111111111' });
    const req = new Request('http://localhost:3000/api/admin/messages/direct-conversations/12/messages', {
      method: 'POST',
      headers: { Origin: 'http://localhost:3000', 'Content-Type': 'application/json' },
      body: payload,
    });
    const res = await proxyAdminMessages(req, ['direct-conversations', '12', 'messages']);
    expect(res.status).toBe(201);
    expect(mocks.fetchBackend).toHaveBeenCalledWith(
      '/api/v1/direct-conversations/12/messages',
      expect.objectContaining({
        method: 'POST',
        body: payload,
        headers: expect.objectContaining({
          Authorization: 'Bearer admin-jwt-token',
          'Content-Type': 'application/json',
        }),
      }),
    );
  });
});
