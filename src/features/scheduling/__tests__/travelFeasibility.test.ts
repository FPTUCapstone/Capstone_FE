import { describe, expect, it } from 'vitest';

import { calculateDurationFromRange } from '../types/schedulingTypes';
import { estimateTravelFeasibility, mayBeVeryLate, veryLatePlanOf } from '../utils/travelFeasibility';

const DA_NANG = { latitude: 16.0544, longitude: 108.2022 };
const NEARBY = { latitude: 16.0611, longitude: 108.2272 };
const BA_NA = { latitude: 15.9977, longitude: 107.9962 };
const base = {
  start: DA_NANG,
  end: null,
  availableMinutes: 480,
  multiDayEnabled: true,
} as const;

describe('estimateTravelFeasibility (QA 2026-12-18, BUG-04)', () => {
  it('measures the farthest place, not only the exploration area', () => {
    const near = estimateTravelFeasibility({ ...base, places: [NEARBY], transportMode: 'Walking' });
    const far = estimateTravelFeasibility({ ...base, places: [NEARBY, BA_NA], transportMode: 'Walking' });

    expect(near?.isWarning).toBe(false);
    expect(far?.isWarning).toBe(true);
  });

  it('never suggests more hours than a day may have', () => {
    const walking = estimateTravelFeasibility({ ...base, places: [BA_NA], transportMode: 'Walking' });
    expect(walking?.message).toContain('xe máy hoặc ô tô');
    expect(walking?.message).not.toContain('tăng thời lượng');

    const hue = { latitude: 13.5, longitude: 108.2 };
    const driving = estimateTravelFeasibility({ ...base, places: [hue], transportMode: 'Car' });
    expect(driving?.message).toContain('nhiều ngày');
    expect(
      estimateTravelFeasibility({ ...base, places: [hue], transportMode: 'Car', multiDayEnabled: false })?.message,
    ).not.toContain('nhiều ngày');
  });

  it('still suggests more hours when that can help', () => {
    const result = estimateTravelFeasibility({
      ...base, places: [BA_NA], transportMode: 'Motorbike', availableMinutes: 120,
    });
    expect(result?.message).toContain('tăng thời lượng lên từ 6 giờ');
  });
});

describe('very late plans (BUG-01)', () => {
  const infeasible = { feasible: false, requiredMinutes: 600, options: [], blockedPlaces: [] };

  it('only counts a plan that is at least an hour late', () => {
    expect(veryLatePlanOf(infeasible, 480)?.lateMinutes).toBe(120);
    expect(veryLatePlanOf(infeasible, 570)).toBeNull();
    expect(veryLatePlanOf({ ...infeasible, feasible: true }, 480)).toBeNull();
    expect(veryLatePlanOf(null, 480)).toBeNull();
  });

  it('leaves closed places to the creation error', () => {
    const closed = { poiId: 1, poiName: 'A', reason: 'ClosedThatDay', closesAt: null };
    expect(veryLatePlanOf({ ...infeasible, requiredMinutes: null, blockedPlaces: [closed] }, 480)).toBeNull();
    expect(veryLatePlanOf({ ...infeasible, requiredMinutes: null }, 480)).toEqual({
      lateMinutes: null, droppedPoiIds: [],
    });
  });

  it('asks the server only when the numbers look tight', () => {
    const hours = (count: number) => Array.from({ length: count }, () => ({}));
    expect(mayBeVeryLate(30, hours(3), 480)).toBe(false);
    expect(mayBeVeryLate(300, hours(1), 480)).toBe(true);
    expect(mayBeVeryLate(60, hours(6), 400)).toBe(true);
  });

  it('counts how long each place really takes (QA 2026-12-19, F03)', () => {
    const fullDay = [{ averageVisitDurationMinutes: 300 }, { averageVisitDurationMinutes: 180 }];
    expect(mayBeVeryLate(140, fullDay, 540)).toBe(true);
  });

  it('does not offer to create when none of the places fits at all (F02)', () => {
    const closed = { poiId: 1, poiName: 'A', reason: 'ClosedAtArrival', closesAt: '19:00' };
    const feasibility = { ...infeasible, requiredMinutes: null, blockedPlaces: [closed] };
    expect(veryLatePlanOf(feasibility, 240, [1])).toBeNull();
    // Another place still fits, so a draft without the closed one can be created.
    expect(veryLatePlanOf(feasibility, 240, [1, 2])?.lateMinutes).toBeNull();
  });
});

describe('calculateDurationFromRange order of times (BUG-14)', () => {
  it.each([['10:00', '09:00'], ['10:00', '10:00']])('%s → %s is in the wrong order', (from, to) => {
    expect(calculateDurationFromRange('2026-12-20', from, to).error).toBe('Giờ kết thúc phải sau giờ xuất phát.');
  });

  it('keeps an overnight trip and the 16-hour limit', () => {
    expect(calculateDurationFromRange('2026-12-20', '20:00', '02:00')).toMatchObject({ minutes: 360, dayOffset: 1 });
    expect(calculateDurationFromRange('2026-12-20', '05:00', '23:00').error).toContain('16 giờ');
  });
});
