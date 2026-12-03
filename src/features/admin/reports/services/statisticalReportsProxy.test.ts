import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  clear: vi.fn((response: Response) => response),
  fetch: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }));
vi.mock('@/lib/server/adminSession', () => ({
  ADMIN_ACCESS_TOKEN_COOKIE: 'admin',
  verifyAdminSessionFromCookies: mocks.session,
  clearAdminSession: mocks.clear,
  jsonNoStore: (body: unknown, status: number) => Response.json(body, { status }),
}));
vi.mock('@/lib/server/backend', () => ({ fetchBackend: mocks.fetch }));

import {
  proxyStatisticalReport, proxyStatisticalReportDestinations, proxyStatisticalReportExport,
  proxyStatisticalReportOperators, proxyStatisticalReportPeriods,
} from './statisticalReportsProxy';

const request = () => new Request('http://localhost/api/admin/statistical-reports');

describe('statistical reports authorization', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    proxyStatisticalReport, proxyStatisticalReportPeriods, proxyStatisticalReportOperators,
    proxyStatisticalReportDestinations, proxyStatisticalReportExport,
  ])('rejects Staff at %s and preserves their session', async (proxy) => {
    mocks.session.mockReturnValue({ role: 'Staff' });
    expect((await proxy(request())).status).toBe(403);
    expect(mocks.clear).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('returns 401 and clears cookies for an invalid session', async () => {
    mocks.session.mockReturnValue(null);
    expect((await proxyStatisticalReport(request())).status).toBe(401);
    expect(mocks.clear).toHaveBeenCalledOnce();
  });

  it('forwards requests from Administrator', async () => {
    mocks.session.mockReturnValue({ role: 'Administrator' });
    mocks.fetch.mockResolvedValue(Response.json({ items: [] }));
    expect((await proxyStatisticalReport(request())).status).toBe(200);
    expect(mocks.fetch).toHaveBeenCalledOnce();
  });
});
