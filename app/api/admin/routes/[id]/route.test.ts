import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ proxy: vi.fn() }));
vi.mock('@/features/admin/routes/services/route-proxy', () => ({ proxyRouteById: mocks.proxy }));

import { POST as activate } from './activate/route';
import { POST as deactivate } from './deactivate/route';
import { GET, PUT } from './route';

describe('/api/admin/routes/[id] handlers', () => {
  it('passes the awaited route id and action to the proxy', async () => {
    mocks.proxy.mockResolvedValue(new Response(null, { status: 204 }));
    const request = new Request('http://localhost:3001/api/admin/routes/12');
    const context = { params: Promise.resolve({ id: '12' }) };
    await GET(request, context);
    await PUT(request, context);
    await deactivate(request, context);
    await activate(request, context);
    expect(mocks.proxy.mock.calls.map(([, id, action]) => [id, action])).toEqual([['12', undefined], ['12', undefined], ['12', 'deactivate'], ['12', 'activate']]);
  });
});
