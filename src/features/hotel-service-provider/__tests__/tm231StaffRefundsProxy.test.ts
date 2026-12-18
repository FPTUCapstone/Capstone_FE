import { beforeEach, describe, expect, it, vi } from 'vitest';
import { serviceOperations, proxyStaffServiceRefunds, reviewStaffRefund } from '../server/workflowProxy';

vi.mock('server-only', () => ({}));
const mocks = vi.hoisted(() => ({ fetchBackend: vi.fn(), session: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'staff-token' }) }) }));
vi.mock('@/lib/server/backend', () => ({ fetchBackend: mocks.fetchBackend }));
vi.mock('@/lib/server/adminSession', () => ({
  ADMIN_ACCESS_TOKEN_COOKIE: 'admin',
  isSameOriginRequest: () => true,
  verifyAdminSessionFromCookies: mocks.session,
}));

const origin = 'http://localhost:3000';
const page = { items: [{ bookingId: 9 }], totalCount: 1, pageNumber: 1, pageSize: 20 };
const get = (query = '', method = 'GET') => proxyStaffServiceRefunds(new Request(`${origin}/api/admin/service-bookings/refunds${query}`, { method }));

describe('TM-231 Staff pending refunds proxy', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockReturnValue({ role: 'Staff', mustChangePassword: false });
    mocks.fetchBackend.mockResolvedValue(Response.json(page));
  });

  it('limits settlement decisions to staff and forwards only the operation fields', async () => {
    const payload = { action: 'assess', version: 'v1', amount: 50000, note: 'Có chứng từ' };
    const post = (id: string) => serviceOperations(new Request(origin + '/api/admin/service-ops/9', {
      method: 'POST', body: JSON.stringify({ ...payload, actor: 23 }),
    }), 'admin', id);
    expect((await post('../9')).status).toBe(400);
    expect((await post('9')).status).toBe(200);
    const [path, init] = mocks.fetchBackend.mock.calls[0];
    expect(path).toBe('/api/v1/admin/service-ops/9');
    expect(JSON.parse(init.body)).toEqual(payload);
    mocks.session.mockReturnValue({ role: 'Traveler' });
    expect((await post('9')).status).toBe(403);
  });

  const review = (decision: string) => reviewStaffRefund(new Request(origin + '/api/admin/service-bookings/refunds', {
    method: 'POST', body: JSON.stringify({ id: 9, decision, evidence: 'Bank trace 01', version: 'v1', amount: 999 }),
  }));

  it('forwards a staff decision but never accepts a client supplied amount', async () => {
    expect((await review('retry')).status).toBe(200);
    const [path, init] = mocks.fetchBackend.mock.calls[0];
    expect(path).toBe('/api/v1/admin/service-bookings/refunds/9/review');
    expect(JSON.parse(init.body)).toEqual({ decision: 'retry', evidence: 'Bank trace 01', version: 'v1' });
  });

  it('blocks wrong roles and traveler commands', async () => {
    expect((await review('received')).status).toBe(400);
    mocks.session.mockReturnValue({ role: 'ServiceProvider' });
    expect((await review('verified')).status).toBe(403);
    expect(mocks.fetchBackend).not.toHaveBeenCalled();
  });

  it('forwards only the known query values with the Staff token and wraps the page in the workflow envelope', async () => {
    const response = await get('?olderThanDays=3&pageNumber=2&pageSize=50&evil=1');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, data: page });
    const [path, init] = mocks.fetchBackend.mock.calls[0];
    expect(path).toBe('/api/v1/admin/service-bookings/refunds?olderThanDays=3&pageNumber=2&pageSize=50');
    expect(init.headers.Authorization).toBe('Bearer staff-token');
  });

  it('sends no query when none is given and accepts the boundary values', async () => {
    await get();
    expect(mocks.fetchBackend.mock.calls[0][0]).toBe('/api/v1/admin/service-bookings/refunds');
    await get('?olderThanDays=0&pageSize=100&pageNumber=1');
    await get('?olderThanDays=365&pageSize=1');
    expect(mocks.fetchBackend).toHaveBeenCalledTimes(3);
  });

  it.each(['?olderThanDays=-1', '?olderThanDays=366', '?olderThanDays=1.5', '?olderThanDays=x', '?pageNumber=0', '?pageSize=0', '?pageSize=101', '?pageSize=x'])(
    'rejects %s before reaching the backend', async (query) => {
      expect((await get(query)).status).toBe(400);
      expect(mocks.fetchBackend).not.toHaveBeenCalled();
    });

  it.each(['Administrator', 'ServiceProvider', 'Traveler', 'TourOperator'])('refuses a %s session', async (role) => {
    mocks.session.mockReturnValue({ role, mustChangePassword: false });
    expect((await get()).status).toBe(403);
    expect(mocks.fetchBackend).not.toHaveBeenCalled();
  });

  it('refuses a Staff session that must change the password, a missing session and other methods', async () => {
    mocks.session.mockReturnValue({ role: 'Staff', mustChangePassword: true });
    expect((await get()).status).toBe(403);
    mocks.session.mockReturnValue(null);
    expect((await get()).status).toBe(401);
    mocks.session.mockReturnValue({ role: 'Staff', mustChangePassword: false });
    expect((await get('', 'POST')).status).toBe(405);
    expect(mocks.fetchBackend).not.toHaveBeenCalled();
  });

  it('hides backend error details', async () => {
    mocks.fetchBackend.mockResolvedValue(Response.json({ errorCode: 'ServiceProviderRequest.Forbidden', detail: 'internal' }, { status: 403 }));
    const response = await get();
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ errorCode: 'MSG126' });
  });
});
