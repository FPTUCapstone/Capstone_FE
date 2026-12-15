import { describe, expect, it, vi } from 'vitest';

import { formatDistanceKm } from '@/features/commercial-services/nearbyLocation';

import * as stayApi from './stayApi';
import type { StayFacility } from './stayApi';
import {
  fetchStaysForNearby,
  pickNearbySuggestions,
  rankStaysByDistance,
  withinRadius,
} from './stayNearby';

const base: StayFacility = {
  poiId: 1,
  name: 'A',
  address: null,
  latitude: 16.0544,
  longitude: 108.2022,
  description: null,
  published: true,
  acceptingRequests: true,
};

// Origin: Đà Nẵng city centre.
const origin = { latitude: 16.0544, longitude: 108.2022 };

function stay(poiId: number, latitude: number, longitude: number, acceptingRequests = true): StayFacility {
  return { ...base, poiId, name: `Stay ${poiId}`, latitude, longitude, acceptingRequests };
}

describe('rankStaysByDistance', () => {
  it('sorts by distance and puts stays without usable coordinates last', () => {
    const ranked = rankStaysByDistance(
      [stay(1, 15.8801, 108.338), stay(2, 0, 0), stay(3, 16.06, 108.21), stay(4, 16.4637, 107.5909)],
      origin,
    );
    expect(ranked.map((item) => item.facility.poiId)).toEqual([3, 1, 4, 2]);
    expect(ranked[0].distanceKm).toBeLessThan(1.5);
    expect(ranked[3].distanceKm).toBeNull();
  });
});

describe('withinRadius', () => {
  it('keeps every stay for "all" and only known distances inside the radius otherwise', () => {
    const ranked = rankStaysByDistance([stay(1, 16.06, 108.21), stay(2, 15.8801, 108.338), stay(3, 0, 0)], origin);
    expect(withinRadius(ranked, 'all')).toHaveLength(3);
    expect(withinRadius(ranked, 5).map((item) => item.facility.poiId)).toEqual([1]);
  });
});

describe('pickNearbySuggestions', () => {
  it('prefers stays accepting requests, then the nearest, inside 20 km', () => {
    const ranked = rankStaysByDistance(
      [
        stay(1, 16.055, 108.203, false),
        stay(2, 16.06, 108.21),
        stay(3, 16.07, 108.22),
        stay(4, 16.08, 108.23),
        stay(5, 16.4637, 107.5909),
      ],
      origin,
    );
    expect(pickNearbySuggestions(ranked).map((item) => item.facility.poiId)).toEqual([2, 3, 4]);
  });

  it('falls back to closed stays when too few are accepting requests', () => {
    const ranked = rankStaysByDistance([stay(1, 16.055, 108.203, false), stay(2, 16.06, 108.21)], origin);
    expect(pickNearbySuggestions(ranked).map((item) => item.facility.poiId)).toEqual([2, 1]);
  });

  it('returns nothing when no stay is close enough', () => {
    expect(pickNearbySuggestions(rankStaysByDistance([stay(5, 16.4637, 107.5909)], origin))).toEqual([]);
  });
});

describe('formatDistanceKm', () => {
  it('uses metres under one kilometre and Vietnamese decimals above', () => {
    expect(formatDistanceKm(0.42)).toBe('420 m');
    expect(formatDistanceKm(12.34)).toBe('12,3 km');
  });
});

describe('fetchStaysForNearby', () => {
  it('follows the keyset cursor until a short page and stops at the page cap', async () => {
    const full = (start: number) => Array.from({ length: 30 }, (_, i) => stay(start - i, 16, 108));
    const request = vi.spyOn(stayApi, 'stayRequest')
      .mockResolvedValueOnce(full(100))
      .mockResolvedValueOnce([stay(70, 16, 108)]);

    const result = await fetchStaysForNearby('Hội An');

    expect(result.items).toHaveLength(31);
    expect(result.truncated).toBe(false);
    expect(request.mock.calls.map(([path]) => path)).toEqual([
      `/stays?query=${encodeURIComponent('Hội An')}`,
      `/stays?query=${encodeURIComponent('Hội An')}&beforeId=71`,
    ]);

    request.mockReset();
    request.mockImplementation(async () => full(500));
    const capped = await fetchStaysForNearby('', undefined, 2);
    expect(capped.items).toHaveLength(60);
    expect(capped.truncated).toBe(true);
  });
});
