import { expect, it } from 'vitest';
import { nearby } from './PoiNearby';

it('excludes self, duplicates, UAT, unknown distances and caps at six', () => {
  expect(nearby(345, [345, 5709, 5710, 5711, 1, 1, 2, 3, 4, 5, 6, 7].map(id =>
    ({ id, name: 'Place', distanceKm: 2 })) ).map(p => p.id)).toEqual([1,2,3,4,5,6]);
  expect(nearby(345, [{ id: 2, name: 'Missing', distanceKm: null }])).toEqual([]);
});
