import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getPoiFavorite,
  getPoiFavoriteIds,
  listFavoritePois,
  PoiFavoriteError,
  setPoiFavorite,
} from './poiFavoriteApi';

function respondWith(status: number, body: unknown) {
  global.fetch = vi.fn().mockResolvedValueOnce({ status, ok: status < 400, json: async () => body });
}

describe('POI favorite API (UC-10 feedback, §3.2)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('requests only distinct visible IDs in one authenticated call', async () => {
    respondWith(200, [42]);
    expect(await getPoiFavoriteIds([42, 8, 42], { accessToken: 'token' })).toEqual([42]);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/pois\/favorites\/status\?ids=42&ids=8$/),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer token' }) }),
    );
  });

  it('loads the favorite state with the traveler token', async () => {
    respondWith(200, { poiId: 42, isFavorite: true });

    const result = await getPoiFavorite(42, { accessToken: 'traveler-token' });

    expect(result).toEqual({ poiId: 42, isFavorite: true });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/pois\/42\/favorite$/),
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer traveler-token' }),
      }),
    );
  });

  it('turns the favorite on with PUT and no body', async () => {
    respondWith(200, { poiId: 42, isFavorite: true });

    const result = await setPoiFavorite(42, true, { accessToken: 'traveler-token' });

    expect(result.isFavorite).toBe(true);
    const [url, init] = vi.mocked(global.fetch).mock.calls[0];
    expect(url).toMatch(/\/pois\/42\/favorite$/);
    expect(init).toMatchObject({
      method: 'PUT',
      headers: expect.objectContaining({ Authorization: 'Bearer traveler-token' }),
    });
    expect(init?.body).toBeUndefined();
  });

  it('turns the favorite off with DELETE and no body', async () => {
    respondWith(200, { poiId: 42, isFavorite: false });

    const result = await setPoiFavorite(42, false);

    expect(result.isFavorite).toBe(false);
    const [url, init] = vi.mocked(global.fetch).mock.calls[0];
    expect(url).toMatch(/\/pois\/42\/favorite$/);
    expect(init?.method).toBe('DELETE');
    expect(init?.body).toBeUndefined();
  });

  it.each([401, 403, 404, 500])('reports HTTP %i as a typed error carrying the status', async (status) => {
    respondWith(status, { errorCode: 'poi.favorite_failed' });

    const failure = await setPoiFavorite(42, true).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(PoiFavoriteError);
    expect((failure as PoiFavoriteError).status).toBe(status);
  });

  it('reports a failed load the same way', async () => {
    respondWith(401, null);

    await expect(getPoiFavorite(42)).rejects.toMatchObject({ name: 'PoiFavoriteError', status: 401 });
  });

  it('rejects a body that does not match the contract', async () => {
    respondWith(200, { poiId: 42, isFavorite: 'yes' });

    await expect(getPoiFavorite(42)).rejects.toMatchObject({ name: 'PoiFavoriteError', status: 502 });
  });

  it('survives a non-JSON body', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      status: 200,
      ok: true,
      json: async () => {
        throw new SyntaxError('Unexpected token');
      },
    });

    await expect(setPoiFavorite(42, true)).rejects.toMatchObject({ name: 'PoiFavoriteError', status: 502 });
  });

  it('reports an unreachable server as status 0', async () => {
    global.fetch = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(setPoiFavorite(42, false)).rejects.toMatchObject({ name: 'PoiFavoriteError', status: 0 });
  });

  it('lets an aborted request through untouched', async () => {
    global.fetch = vi.fn().mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));

    const failure = await getPoiFavorite(42).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(DOMException);
    expect(failure).not.toBeInstanceOf(PoiFavoriteError);
  });

  it('lists favorite POIs with pagination, no-store cache, and traveler token', async () => {
    const payload = {
      page: 2,
      pageSize: 6,
      totalCount: 7,
      totalPages: 2,
      items: [
        {
          id: 15,
          name: 'Cầu Rồng',
          categoryId: 2,
          categoryName: 'Địa danh',
          latitude: 16.0611,
          longitude: 108.2275,
          address: 'Đường Nguyễn Văn Linh, Đà Nẵng',
          indoorOutdoor: 'Outdoor',
          averageVisitDurationMinutes: 45,
          hasShelter: false,
          averageRating: 4.8,
          reviewCount: 120,
          thumbnailUrl: 'https://cdn.tripmate.vn/dragon.jpg',
          isOpenNow: true,
          favoritedAtUtc: '2026-11-26T06:00:00Z',
        },
        {
          id: 16,
          name: 'Bãi biển Mỹ Khê',
          categoryId: 3,
          categoryName: 'Bãi biển',
          latitude: 16.0598,
          longitude: 108.2464,
          address: null,
          indoorOutdoor: 'Outdoor',
          averageVisitDurationMinutes: 120,
          hasShelter: true,
          averageRating: null,
          reviewCount: 0,
          thumbnailUrl: null,
          isOpenNow: false,
          favoritedAtUtc: '2026-11-25T10:30:00Z',
        },
      ],
    };
    respondWith(200, payload);

    const result = await listFavoritePois({ page: 2, pageSize: 6, accessToken: 'traveler-token' });

    expect(result).toEqual(payload);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/pois\/favorites\?page=2&pageSize=6$/),
      expect.objectContaining({
        method: 'GET',
        cache: 'no-store',
        headers: expect.objectContaining({ Authorization: 'Bearer traveler-token' }),
      }),
    );
  });

  it('rejects a malformed favorite POIs list response with 502', async () => {
    respondWith(200, {
      page: 1,
      pageSize: 12,
      totalCount: 1,
      totalPages: 1,
      items: [{ id: 'bad' }],
    });

    await expect(listFavoritePois()).rejects.toMatchObject({ name: 'PoiFavoriteError', status: 502 });
  });

  it('reports HTTP 401 when listing favorite POIs without valid auth', async () => {
    respondWith(401, null);

    await expect(listFavoritePois()).rejects.toMatchObject({ name: 'PoiFavoriteError', status: 401 });
  });
});
