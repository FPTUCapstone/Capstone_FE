import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchPendingOperatorApplicationCount } from './tourOperatorApplicationApi';

function respond(status: number, body: unknown) {
  return vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
}

afterEach(() => vi.unstubAllGlobals());

describe('TM-243 fetchPendingOperatorApplicationCount', () => {
  it('asks the Staff proxy for pending applications and returns the total', async () => {
    const fetchMock = respond(200, { items: [], totalCount: 3 });
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchPendingOperatorApplicationCount()).resolves.toBe(3);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/tour-operator-applications?page=1&status=Pending');
  });

  it('rejects a response without a valid total instead of reporting zero', async () => {
    vi.stubGlobal('fetch', respond(200, { items: [] }));
    await expect(fetchPendingOperatorApplicationCount()).rejects.toThrow();
  });

  it('rejects a forbidden response', async () => {
    vi.stubGlobal('fetch', respond(403, { title: 'Staff access is required.' }));
    await expect(fetchPendingOperatorApplicationCount()).rejects.toMatchObject({ statusCode: 403 });
  });
});
