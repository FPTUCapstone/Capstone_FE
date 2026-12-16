import { describe, expect, it } from 'vitest';

import { isMultiDayTripsEnabled } from '../featureFlags';

describe('isMultiDayTripsEnabled', () => {
  it('defaults to false when unset or false', () => {
    expect(isMultiDayTripsEnabled(undefined)).toBe(false);
    expect(isMultiDayTripsEnabled('')).toBe(false);
    expect(isMultiDayTripsEnabled('false')).toBe(false);
    expect(isMultiDayTripsEnabled('1')).toBe(false);
    expect(isMultiDayTripsEnabled('TRUE')).toBe(false);
  });

  it('returns true only when explicitly set to "true"', () => {
    expect(isMultiDayTripsEnabled('true')).toBe(true);
  });
});
