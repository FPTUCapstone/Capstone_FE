import { beforeEach, describe, expect, it, vi } from 'vitest';
import { serviceChanges, serviceOperations } from '../server/workflowProxy';

vi.mock('server-only', () => ({}));
const mocks = vi.hoisted(() => ({ fetchBackend: vi.fn(), session: vi.fn(), sameOrigin: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }));
vi.mock('@/lib/server/backend', () => ({ fetchBackend: mocks.fetchBackend }));
vi.mock('@/lib/server/adminSession', () => ({
  ADMIN_ACCESS_TOKEN_COOKIE: 'admin',
  isSameOriginRequest: mocks.sameOrigin,
  verifyAdminSessionFromCookies: mocks.session,
}));

const origin = 'http://localhost:3000';
const providerSession = () => Response.json({ success: true, data: { accessToken: 'access', role: 'ServiceProvider', status: 'Active', mustChangePassword: false } });
const forwarded = () => mocks.fetchBackend.mock.calls.find(([path]) => !String(path).endsWith('/auth/web/refresh'));

describe('Service record proxy: bill lines, Staff queue and change requests', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.sameOrigin.mockReturnValue(true);
    mocks.session.mockReturnValue({ role: 'Staff', mustChangePassword: false });
    mocks.fetchBackend.mockImplementation(async (path: string) => (path.endsWith('/auth/web/refresh') ? providerSession() : Response.json([])));
  });

  it('forwards valid bill lines and refuses malformed ones', async () => {
    const lines = [{ name: ' Lẩu ', kind: 'item', quantity: 2, unitPrice: 500000, extra: 1 }];
    const post = (body: unknown) => serviceOperations(new Request(origin + '/api/provider/service-ops/9', {
      method: 'POST', body: JSON.stringify({ version: 'v1', action: 'bill', note: 'Hóa đơn chi tiết', amount: 1000000, ...body as object }),
    }), 'provider', '9');
    expect((await post({ lines })).status).toBe(200);
    expect(JSON.parse(forwarded()![1].body).lines).toEqual([{ name: 'Lẩu', kind: 'item', quantity: 2, unitPrice: 500000 }]);
    expect((await post({ lines: [{ name: 'Tip', kind: 'tip', quantity: 1, unitPrice: 1 }] })).status).toBe(400);
    expect((await post({ lines: [{ name: 'x', kind: 'item', quantity: 0, unitPrice: 1 }] })).status).toBe(400);
    expect((await post({ lines: 'nope' })).status).toBe(400);
  });

  it('pages and searches the Staff queue with only known parameters', async () => {
    await serviceOperations(new Request(origin + '/api/admin/service-ops?page=2&q=SR-12&evil=1'), 'admin');
    expect(forwarded()![0]).toBe('/api/v1/admin/service-ops?page=2&q=SR-12');
  });

  it('forwards a provider change proposal and an answer with only the known fields', async () => {
    const propose = await serviceChanges(new Request(origin + '/api/provider/service-ops/9/changes', {
      method: 'POST', body: JSON.stringify({ version: 'v1', startsAt: '2026-12-25T07:00:00Z', endsAt: '2026-12-28T05:00:00Z',
        quantity: 2, serviceId: 3, amount: 2400000, note: 'Phòng thay thế', actor: 5,
        expectedPriceAmount: 900000, expectedPriceUnit: 'PerNight', expectedTerms: 'terms' }),
    }), '9');
    expect(propose.status).toBe(200);
    expect(forwarded()![0]).toBe('/api/v1/provider/service-ops/9/changes');
    expect(JSON.parse(forwarded()![1].body)).toEqual({ version: 'v1', startsAt: '2026-12-25T07:00:00Z', endsAt: '2026-12-28T05:00:00Z',
      quantity: 2, serviceId: 3, amount: 2400000, note: 'Phòng thay thế',
      expectedPriceAmount: 900000, expectedPriceUnit: 'PerNight', expectedTerms: 'terms' });

    vi.mocked(mocks.fetchBackend).mockClear();
    await serviceChanges(new Request(origin + '/api/provider/service-ops/9/changes/1', {
      method: 'POST', body: JSON.stringify({ version: 'v1', decision: 'accept', amount: 1 }),
    }), '9', '1');
    expect(forwarded()![0]).toBe('/api/v1/provider/service-ops/9/changes/1');
    expect(JSON.parse(forwarded()![1].body)).toEqual({ version: 'v1', decision: 'accept' });
  });

  it('refuses malformed change requests and cross-site posts', async () => {
    const post = (body: unknown, changeId?: string) => serviceChanges(new Request(origin + '/api/provider/service-ops/9/changes', {
      method: 'POST', body: JSON.stringify(body) }), '9', changeId);
    expect((await post({ version: 'v1', startsAt: 'tomorrow', quantity: 1 })).status).toBe(400);
    const proposal = { version: 'v1', startsAt: '2026-12-25T07:00:00Z', quantity: 1 };
    expect((await post({ ...proposal, expectedPriceAmount: -1, expectedPriceUnit: 'PerNight' })).status).toBe(400);
    expect((await post({ ...proposal, expectedPriceAmount: 0, expectedPriceUnit: '  ' })).status).toBe(400);
    expect((await post({ version: 'v1', startsAt: '2026-12-25T07:00:00Z', quantity: 0 })).status).toBe(400);
    expect((await post({ version: 'v1', decision: 'approve-all' }, '1')).status).toBe(400);
    expect((await serviceChanges(new Request(origin + '/x'), '../9')).status).toBe(400);
    mocks.sameOrigin.mockReturnValue(false);
    expect((await post({ version: 'v1', decision: 'accept' }, '1')).status).toBe(403);
  });
});
