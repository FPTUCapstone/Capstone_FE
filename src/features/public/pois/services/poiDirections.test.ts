import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchPoiRoute, formatRouteDistance, formatRouteDuration, type LngLat } from './poiDirections';

const from: LngLat = [108.2208, 16.0678];
const to: LngLat = [108.227693, 16.061104];
const line = [[108.2208, 16.0678], [108.224, 16.064], [108.227693, 16.061104]];

const response = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const okRoute = (coordinates: unknown = line, distance = 1234.5, duration = 301) =>
  response(200, { code: 'Ok', routes: [{ distance, duration, geometry: { type: 'LineString', coordinates } }] });

describe('fetchPoiRoute (Mapbox Directions from the traveler to a POI)', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks the walking profile for one full GeoJSON route from the traveler to the POI', async () => {
    fetchMock.mockResolvedValue(okRoute());

    const result = await fetchPoiRoute(from, to, 'walking', 'pk.test');

    expect(result).toEqual({ ok: true, route: { line, distanceMeters: 1234.5, durationSeconds: 301, steps: [] } });
    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.origin + url.pathname).toBe(
      'https://api.mapbox.com/directions/v5/mapbox/walking/108.2208,16.0678;108.227693,16.061104',
    );
    expect(url.searchParams.get('geometries')).toBe('geojson');
    expect(url.searchParams.get('overview')).toBe('full');
    expect(url.searchParams.get('alternatives')).toBe('false');
    expect(url.searchParams.get('access_token')).toBe('pk.test');
    expect(url.searchParams.get('steps')).toBe('true');
    expect(url.searchParams.get('language')).toBe('vi');
  });

  it('returns the Vietnamese turn-by-turn steps of the first leg', async () => {
    fetchMock.mockResolvedValue(response(200, {
      code: 'Ok',
      routes: [{
        distance: 1234.5,
        duration: 301,
        geometry: { type: 'LineString', coordinates: line },
        legs: [{ steps: [
          { distance: 400, maneuver: { instruction: 'Đi về hướng đông nam', location: [108.2208, 16.0678] } },
          { distance: 834.5, maneuver: { instruction: 'Rẽ phải vào Bạch Đằng', location: [108.224, 16.064] } },
          { distance: 0, maneuver: { instruction: 'Bạn đã đến nơi', location: [108.227693, 16.061104] } },
          { distance: 5, maneuver: { instruction: '', location: [108.2, 16.0] } },
          { distance: 5, maneuver: { instruction: 'Không có vị trí' } },
        ] }],
      }],
    }));

    const result = await fetchPoiRoute(from, to, 'car', 'pk.test');

    expect(result.ok && result.route.steps).toEqual([
      { instruction: 'Đi về hướng đông nam', distanceMeters: 400, location: [108.2208, 16.0678] },
      { instruction: 'Rẽ phải vào Bạch Đằng', distanceMeters: 834.5, location: [108.224, 16.064] },
      { instruction: 'Bạn đã đến nơi', distanceMeters: 0, location: [108.227693, 16.061104] },
    ]);
  });

  it.each([['motorbike'], ['car']] as const)('routes %s on the driving profile (Mapbox has no motorbike profile)', async (mode) => {
    fetchMock.mockResolvedValue(okRoute());

    await fetchPoiRoute(from, to, mode, 'pk.test');

    expect(new URL(fetchMock.mock.calls[0][0] as string).pathname).toContain('/mapbox/driving/');
  });

  it('passes the abort signal to fetch and rethrows the abort so the caller can ignore it', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(async () => {
      throw new DOMException('aborted', 'AbortError');
    });

    await expect(fetchPoiRoute(from, to, 'car', 'pk.test', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ signal: controller.signal });
  });

  it.each([
    ['a refused token (401)', response(401, { message: 'Not Authorized' }), 'refused'],
    ['a restricted token (403)', response(403, { message: 'Forbidden' }), 'refused'],
    ['no road between the points', response(200, { code: 'NoRoute', routes: [] }), 'no-route'],
    ['a point far from any road', response(422, { code: 'NoSegment' }), 'no-route'],
    ['a distance over the profile limit', response(422, { code: 'InvalidInput', message: 'Route exceeds maximum distance limitation' }), 'too-far'],
    ['rate limiting', response(429, {}), 'network'],
    ['a server error', response(503, {}), 'network'],
    ['a route without usable geometry', okRoute([[108.2, 16.06]]), 'no-route'],
    ['a route with non-numeric coordinates', okRoute([['x', 1], [2, 3]]), 'no-route'],
  ])('reports %s as %s', async (_label, answer, reason) => {
    fetchMock.mockResolvedValue(answer);

    expect(await fetchPoiRoute(from, to, 'walking', 'pk.test')).toEqual({ ok: false, reason });
  });

  it('reports a network failure without throwing', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    expect(await fetchPoiRoute(from, to, 'walking', 'pk.test')).toEqual({ ok: false, reason: 'network' });
  });

  it('reports an unparseable body as a network failure', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => { throw new SyntaxError('bad json'); } });

    expect(await fetchPoiRoute(from, to, 'walking', 'pk.test')).toEqual({ ok: false, reason: 'network' });
  });
});

describe('route labels', () => {
  it.each([
    [0, '0 m'],
    [849.6, '850 m'],
    [999.4, '999 m'],
    [1000, '1 km'],
    [1234.5, '1,2 km'],
    [25_060, '25,1 km'],
  ])('formats %d meters as %s', (meters, label) => {
    expect(formatRouteDistance(meters)).toBe(label);
  });

  it.each([
    [10, 'Dưới 1 phút'],
    [90, '2 phút'],
    [3540, '59 phút'],
    [3600, '1 giờ'],
    [3900, '1 giờ 5 phút'],
    [7260, '2 giờ 1 phút'],
  ])('formats %d seconds as %s', (seconds, label) => {
    expect(formatRouteDuration(seconds)).toBe(label);
  });
});
