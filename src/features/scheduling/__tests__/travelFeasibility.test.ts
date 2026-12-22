import { describe, expect, it } from 'vitest';

import { calculateDurationFromRange, type PlanOptionDto } from '../types/schedulingTypes';
import {
  dropPlaceOptionsOf,
  estimateTravelFeasibility,
  mayBeVeryLate,
  tomorrowWindowOf,
  veryLatePlanOf,
} from '../utils/travelFeasibility';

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
      lateMinutes: null, dropOptions: [],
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

describe('tomorrowWindowOf (QA-05a)', () => {
  const place = (todayOpenTime: string | null, isClosedToday: boolean | null = null) => ({ todayOpenTime, isClosedToday });

  it('starts at 08:00 when no chosen place has opening hours', () => {
    expect(tomorrowWindowOf([], 480)).toEqual({ startTime: '08:00', endTime: '16:00' });
    expect(tomorrowWindowOf([place(null), place(undefined as unknown as null)], 480)).toEqual({
      startTime: '08:00',
      endTime: '16:00',
    });
  });

  it('starts when the latest chosen place opens and keeps the requested duration', () => {
    expect(tomorrowWindowOf([place('17:00:00')], 180)).toEqual({ startTime: '17:00', endTime: '20:00' });
    expect(tomorrowWindowOf([place('07:30:00'), place('18:00:00'), place('09:00:00')], 120)).toEqual({
      startTime: '18:00',
      endTime: '20:00',
    });
  });

  it('ignores places that are closed today or have no usable time', () => {
    expect(tomorrowWindowOf([place('21:00:00', true), place('10:00:00')], 240)).toEqual({
      startTime: '10:00',
      endTime: '14:00',
    });
    expect(tomorrowWindowOf([place('not a time')], 240)).toEqual({ startTime: '08:00', endTime: '12:00' });
  });

  it('never ends after 23:59, so a late start gets a shorter window', () => {
    expect(tomorrowWindowOf([place('17:00:00')], 960)).toEqual({ startTime: '17:00', endTime: '23:59' });
  });

  it('starts no later than 22:59 so the window keeps at least 60 minutes', () => {
    expect(tomorrowWindowOf([place('23:30:00')], 240)).toEqual({ startTime: '22:59', endTime: '23:59' });
    expect(tomorrowWindowOf([place('22:59:00')], 240)).toEqual({ startTime: '22:59', endTime: '23:59' });
  });

  it('never plans less than 60 minutes', () => {
    expect(tomorrowWindowOf([place('09:00:00')], 20)).toEqual({ startTime: '09:00', endTime: '10:00' });
  });
});

describe('dropPlaceOptionsOf (QA-05b)', () => {
  const option = (droppedPoiIds: number[], mandatoryPoiIds: number[] = [], kind: PlanOptionDto['kind'] = 'DropPlaces') => ({
    kind,
    startAtUtc: '2026-12-22T01:00:00Z',
    availableMinutes: 540,
    mandatoryPoiIds,
    allowShorterVisits: false,
    budgetVnd: null,
    endAtUtc: '2026-12-22T10:00:00Z',
    droppedPoiIds,
  });
  const feasibility = (options: PlanOptionDto[]) => ({
    feasible: false,
    requiredMinutes: 900,
    options,
    blockedPlaces: [],
  });

  it('keeps every drop option in the order the server gave, once each', () => {
    const result = dropPlaceOptionsOf(
      feasibility([option([7]), option([4882]), option([4882, 7]), option([7]), option([])]),
    );
    expect(result).toEqual([[7], [4882], [4882, 7]]);
  });

  it('ignores options that are not about dropping places', () => {
    expect(dropPlaceOptionsOf(feasibility([option([7], [], 'EndLater'), option([8])]))).toEqual([[8]]);
    expect(dropPlaceOptionsOf(null)).toEqual([]);
  });

  it('keeps only chosen places and rebuilds an option that lists what stays instead of what goes', () => {
    const options = [option([7, 99]), option([], [4882, 5])];
    expect(dropPlaceOptionsOf(feasibility(options), [7, 4882, 5, 6])).toEqual([[7], [7, 6]]);
  });

  it('is what the very late dialog offers (the Bà Nà plus VinWonders case)', () => {
    const plan = veryLatePlanOf(feasibility([option([7]), option([4882])]), 540, [7, 4882]);
    expect(plan?.dropOptions).toEqual([[7], [4882]]);
  });
});
