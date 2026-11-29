import { describe, expect, it, vi } from 'vitest';

const { detailProxyMock, updateProxyMock } = vi.hoisted(() => ({
  detailProxyMock: vi.fn(),
  updateProxyMock: vi.fn(),
}));

vi.mock('@/features/admin/update-poi/services/update-poi-proxy', () => ({
  proxyPoiDetail: detailProxyMock,
  proxyPoiUpdate: updateProxyMock,
}));

import { GET, PUT } from './route';

describe('/api/admin/pois/[id] route delegation', () => {
  it('delegates GET to proxyPoiDetail with the exact string id', async () => {
    const request = new Request('http://localhost:3001/api/admin/pois/9007199254740993');
    detailProxyMock.mockResolvedValueOnce(Response.json({ id: 42 }));
    await GET(request, { params: Promise.resolve({ id: '9007199254740993' }) });
    expect(detailProxyMock).toHaveBeenCalledWith(request, '9007199254740993');
  });

  it('delegates PUT to proxyPoiUpdate with the exact string id', async () => {
    const request = new Request('http://localhost:3001/api/admin/pois/9007199254740993', { method: 'PUT' });
    updateProxyMock.mockResolvedValueOnce(Response.json({ messageCode: 'MSG192' }));
    await PUT(request, { params: Promise.resolve({ id: '9007199254740993' }) });
    expect(updateProxyMock).toHaveBeenCalledWith(request, '9007199254740993');
  });
});
