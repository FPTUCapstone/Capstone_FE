import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ cookies: vi.fn(), backend: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: mocks.cookies }));
vi.mock('@/lib/server/backend', () => ({ fetchBackend: mocks.backend }));
vi.mock('@/lib/server/adminSession', () => ({ isSameOriginRequest: vi.fn(() => true) }));

import { proxyOperatorOverdueRefundSummary } from '../overdueRefundProxy';

const request = () => new Request('http://localhost/api/v1/operator/direct-refunds/overdue-summary');

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookies.mockResolvedValue({ get: () => ({ value: 'refresh' }) });
});

describe('TM-246 overdue refund summary BFF', () => {
  it('rejects a request without a refresh cookie', async () => {
    mocks.cookies.mockResolvedValue({ get: () => undefined });

    expect((await proxyOperatorOverdueRefundSummary(request())).status).toBe(401);
    expect(mocks.backend).not.toHaveBeenCalled();
  });

  it('rejects a session that is not a Tour Operator', async () => {
    mocks.backend.mockResolvedValueOnce(Response.json({ data: { role: 'Staff', accessToken: 'token' } }));

    expect((await proxyOperatorOverdueRefundSummary(request())).status).toBe(401);
    expect(mocks.backend).toHaveBeenCalledTimes(1);
  });

  it('forwards a GET with the operator token to the backend endpoint', async () => {
    mocks.backend
      .mockResolvedValueOnce(Response.json({ data: { role: 'TourOperator', accessToken: 'token' } }))
      .mockResolvedValueOnce(Response.json({ newBookingsSuspended: false }));

    const response = await proxyOperatorOverdueRefundSummary(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ newBookingsSuspended: false });
    expect(mocks.backend.mock.calls[1][0]).toBe('/api/v1/operator/direct-refunds/overdue-summary');
    expect(mocks.backend.mock.calls[1][1].method).toBe('GET');
    expect(mocks.backend.mock.calls[1][1].headers.Authorization).toBe('Bearer token');
  });
});
