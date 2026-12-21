import { describe, expect, it } from 'vitest';

import { AUTO_PREVIEW_MAX_METERS, distanceMeters } from './straightDistance';

describe('distanceMeters', () => {
  it('measures great-circle distance in metres', () => {
    expect(distanceMeters([108, 16], [108, 16.001])).toBeCloseTo(111.2, 0);
    expect(distanceMeters([108, 16], [108, 16])).toBe(0);
  });

  it('puts Hà Nội well beyond the automatic preview radius of a Đà Nẵng POI', () => {
    expect(distanceMeters([105.8542, 21.0285], [108.227693, 16.061104])).toBeGreaterThan(AUTO_PREVIEW_MAX_METERS);
  });
});
