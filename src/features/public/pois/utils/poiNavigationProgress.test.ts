import { describe, expect, it } from 'vitest';

import type { LngLat, PoiRoute } from '../services/poiDirections';
import {
  createOffRouteMonitor,
  distanceMeters,
  hasArrived,
  projectOnLine,
  routeProgress,
} from './poiNavigationProgress';

// A straight road east along latitude 16: 0.01° of longitude is about 1069 m there.
const line: LngLat[] = [[108.0, 16.0], [108.004, 16.0], [108.01, 16.0]];
const route: PoiRoute = {
  line,
  distanceMeters: 1069,
  durationSeconds: 600,
  steps: [
    { instruction: 'Đi về hướng đông', distanceMeters: 428, location: [108.0, 16.0] },
    { instruction: 'Đi tiếp theo đường chính', distanceMeters: 641, location: [108.004, 16.0] },
    { instruction: 'Bạn đã đến nơi', distanceMeters: 0, location: [108.01, 16.0] },
  ],
};

describe('distanceMeters', () => {
  it('measures great-circle distance in metres', () => {
    expect(distanceMeters([108, 16], [108, 16.001])).toBeCloseTo(111.2, 0);
    expect(distanceMeters([108, 16], [108, 16])).toBe(0);
  });
});

describe('projectOnLine', () => {
  it('returns how far the point is from the road and how far along the road its foot lies', () => {
    const projection = projectOnLine([108.005, 16.0005], line);

    expect(projection.distanceToRouteMeters).toBeCloseTo(55.6, 0);
    expect(projection.alongMeters).toBeCloseTo(534.5, -1);
  });

  it('clamps to the start of the road for a point behind it', () => {
    expect(projectOnLine([107.999, 16.0], line).alongMeters).toBe(0);
  });
});

describe('routeProgress', () => {
  it('gives the next manoeuvre ahead, the distance to it and what is left of the route', () => {
    const progress = routeProgress([108.002, 16.0], route);

    expect(progress.nextStep?.instruction).toBe('Đi tiếp theo đường chính');
    expect(progress.distanceToNextStepMeters).toBeCloseTo(213.8, 0);
    expect(progress.remainingMeters).toBeCloseTo(855, -1);
    expect(progress.remainingSeconds).toBeCloseTo(480, -1);
    expect(progress.distanceToRouteMeters).toBeCloseTo(0, 1);
  });

  it('moves on to the arrival step once the last turn is passed', () => {
    expect(routeProgress([108.007, 16.0], route).nextStep?.instruction).toBe('Bạn đã đến nơi');
  });

  it('has no next step at the end of the road', () => {
    const progress = routeProgress([108.01, 16.0], route);

    expect(progress.nextStep).toBeNull();
    expect(progress.distanceToNextStepMeters).toBeNull();
    expect(progress.remainingMeters).toBeCloseTo(0, 0);
  });
});

describe('createOffRouteMonitor (same thresholds as Mobile UC-13: 60 m, 3 fixes, 30 s)', () => {
  it('asks for a new route after 3 consecutive fixes more than 60 m away', () => {
    const monitor = createOffRouteMonitor();

    expect(monitor.observe(80, 10, 0)).toBe(false);
    expect(monitor.observe(80, 10, 1000)).toBe(false);
    expect(monitor.observe(80, 10, 2000)).toBe(true);
  });

  it('starts counting again when a fix is back on the road', () => {
    const monitor = createOffRouteMonitor();

    monitor.observe(80, 10, 0);
    monitor.observe(80, 10, 1000);
    monitor.observe(20, 10, 2000);
    expect(monitor.observe(80, 10, 3000)).toBe(false);
  });

  it('waits 30 seconds between two new routes', () => {
    const monitor = createOffRouteMonitor();
    [0, 1000, 2000].forEach((t) => monitor.observe(80, 10, t));

    expect([3000, 4000, 5000].map((t) => monitor.observe(80, 10, t))).toEqual([false, false, false]);
    expect(monitor.observe(80, 10, 32_000)).toBe(true);
  });

  it('ignores fixes with poor accuracy instead of counting them', () => {
    const monitor = createOffRouteMonitor();

    monitor.observe(80, 10, 0);
    monitor.observe(80, 10, 1000);
    expect(monitor.observe(80, 120, 2000)).toBe(false);
    expect(monitor.observe(80, 10, 3000)).toBe(true);
  });
});

describe('hasArrived (50 m with accuracy within 30 m)', () => {
  const destination: LngLat = [108.01, 16.0];

  it('arrives within 50 m when the fix is accurate enough', () => {
    expect(hasArrived([108.0097, 16.0], 10, destination)).toBe(true);
    expect(hasArrived([108.0097, 16.0], null, destination)).toBe(true);
  });

  it('does not arrive on an inaccurate fix or farther away', () => {
    expect(hasArrived([108.0097, 16.0], 45, destination)).toBe(false);
    expect(hasArrived([108.009, 16.0], 5, destination)).toBe(false);
  });
});
