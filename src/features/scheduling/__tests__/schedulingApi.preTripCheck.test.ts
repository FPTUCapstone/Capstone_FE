import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getItineraryPreTripCheck, getItinerarySuggestions } from '../services/schedulingApi';
import { parsePreTripCheckResponse, type PreTripCheckDto } from '../types/schedulingTypes';

const CHECK: PreTripCheckDto = {
  itineraryId: 42,
  date: '2026-12-10',
  timeZoneId: 'Asia/Ho_Chi_Minh',
  checkedAtUtc: '2026-12-09T12:00:00Z',
  weatherAvailable: true,
  stops: [
    {
      itineraryItemId: 9,
      poiId: 41,
      name: 'Bãi biển Mỹ Khê',
      risks: [{ code: 'pre_trip.storm', severity: 'Warning', text: 'Dự báo có dông' }],
    },
  ],
  tips: [{ code: 'weather_tip.rain', severity: 'Info', text: 'Mang ô hoặc áo mưa' }],
};

function respond(status: number, body: unknown) {
  global.fetch = vi.fn().mockResolvedValueOnce({ ok: status >= 200 && status < 300, status, json: async () => body });
}

describe('TM-234 pre-trip check API', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('returns the check on 200 and calls /itineraries/42/pre-trip-check with the token', async () => {
    respond(200, CHECK);

    await expect(getItineraryPreTripCheck(42, { accessToken: 'traveler-token' })).resolves.toEqual(CHECK);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/itineraries/42/pre-trip-check'),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer traveler-token' }) }),
    );
  });

  it.each([401, 403, 404, 500])('returns null for HTTP %i', async (status) => {
    respond(status, { title: 'nope' });

    await expect(getItineraryPreTripCheck(42, { accessToken: 'tok' })).resolves.toBeNull();
  });

  it('returns null when the network fails', async () => {
    global.fetch = vi.fn().mockRejectedValueOnce(new TypeError('offline'));

    await expect(getItineraryPreTripCheck(42, { accessToken: 'tok' })).resolves.toBeNull();
  });

  it('rethrows an abort so the caller can tell it apart', async () => {
    global.fetch = vi.fn().mockRejectedValueOnce(new DOMException('aborted', 'AbortError'));

    await expect(getItineraryPreTripCheck(42, { accessToken: 'tok' })).rejects.toThrow('aborted');
  });

  it('accepts the empty answer of a finished itinerary (date null)', () => {
    expect(
      parsePreTripCheckResponse({ ...CHECK, date: null, weatherAvailable: false, stops: [], tips: [] }),
    ).toEqual({ ...CHECK, date: null, weatherAvailable: false, stops: [], tips: [] });
  });

  it.each([
    ['a stop without risks array', { ...CHECK, stops: [{ ...CHECK.stops[0], risks: null }] }],
    ['a missing weatherAvailable', { ...CHECK, weatherAvailable: undefined }],
    ['a malformed date', { ...CHECK, date: '10/12/2026' }],
    ['tips that are not a list', { ...CHECK, tips: 'x' }],
  ])('rejects %s', (_, body) => {
    expect(parsePreTripCheckResponse(body)).toBeNull();
  });

  it('asks for indoor replacements with indoorOnly=true', async () => {
    respond(200, { itineraryId: 42, kind: 'Replace', searchRadiusKm: 10, items: [] });

    await getItinerarySuggestions(42, { kind: 'Replace', replaceItemId: 14, indoorOnly: true }, { accessToken: 'tok' });

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/suggestions\?kind=Replace&replaceItemId=14&indoorOnly=true$/),
      expect.anything(),
    );
  });
});
