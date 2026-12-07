import { describe, expect, it } from 'vitest';
import type { TourItineraryActivity, TourItineraryLeg } from '../types/tourLifecycle';
import {
  buildResolvedLegKey,
  computeLegTiming,
  formatMinutes,
  formatTimeRange,
  getLegTravelMinutes,
  getStopEndMinutes,
  parseMinutes,
  reflowDayActivities,
} from './itineraryTiming';

function makeStop(
  id: string,
  time: string,
  stayDurationMinutes: number,
  poiId?: number,
): TourItineraryActivity {
  return {
    id,
    time,
    poiId,
    poiName: `Điểm ${id}`,
    stayDurationMinutes,
    transport: '',
    transportModeToNext: null,
  };
}

function makeResolvedLeg(
  fromSequenceNo: number,
  toSequenceNo: number,
  travelMinutes: number,
): TourItineraryLeg {
  return {
    dayNo: 1,
    fromSequenceNo,
    toSequenceNo,
    fromPoiId: fromSequenceNo * 10,
    toPoiId: toSequenceNo * 10,
    transportMode: 'Car',
    status: 'Resolved',
    travelMinutes,
    durationSource: 'Mapbox',
  };
}

describe('itineraryTiming', () => {
  it('parses and formats HH:mm time ranges accurately', () => {
    expect(parseMinutes('08:10')).toBe(490);
    expect(formatMinutes(505)).toBe('08:25');
    expect(getStopEndMinutes(makeStop('1', '08:00', 10))).toBe(490);
    expect(formatTimeRange('08:00', 10)).toBe('08:00 – 08:10');
  });

  it('computes 50m idle gap when Stop 1 shrinks from 60m to 10m without travel time', () => {
    const timing = computeLegTiming(makeStop('1', '08:00', 10), makeStop('2', '09:00', 60));
    expect(timing.overlapMinutes).toBe(0);
    expect(timing.travelMinutes).toBeNull();
    expect(timing.availableMinutes).toBe(50);
    expect(timing.idleGapMinutes).toBe(50);
    expect(timing.recommendedNextStartFormatted).toBe('08:10');
  });

  it('computes 35m idle gap and 08:25 target when Stop 1 is 10m and travel is 15m', () => {
    const leg = makeResolvedLeg(1, 2, 15);
    const timing = computeLegTiming(makeStop('1', '08:00', 10), makeStop('2', '09:00', 60), leg);
    expect(timing.overlapMinutes).toBe(0);
    expect(timing.travelMinutes).toBe(15);
    expect(timing.travelShortfallMinutes).toBe(0);
    expect(timing.idleGapMinutes).toBe(35);
    expect(timing.recommendedNextStartFormatted).toBe('08:25');
  });

  it('bi-directional sync pulls Stop 2 from 09:00 to 08:25 when Stop 1 shrinks to 10m with 15m travel', () => {
    const stops = [
      makeStop('1', '08:00', 10, 10),
      makeStop('2', '09:00', 60, 20),
      makeStop('3', '10:30', 45, 30),
    ];
    const legs = [makeResolvedLeg(1, 2, 15), makeResolvedLeg(2, 3, 20)];

    const result = reflowDayActivities(stops, { startIndex: 0, dayNo: 1, legs, mode: 'sync' });
    expect(result.changed).toBe(true);
    expect(result.activities[0].time).toBe('08:00');
    expect(result.activities[1].time).toBe('08:25'); // 08:10 + 15m
    expect(result.activities[2].time).toBe('09:45'); // 08:25 + 60m + 20m
  });

  it('bi-directional sync pulls Stop 2 from 09:00 to 08:10 when travel time is unavailable', () => {
    const stops = [makeStop('1', '08:00', 10), makeStop('2', '09:00', 60)];
    const result = reflowDayActivities(stops, { startIndex: 0, dayNo: 1, legs: [], mode: 'sync' });
    expect(result.changed).toBe(true);
    expect(result.activities[1].time).toBe('08:10');
  });

  it('pushOnly shifts insufficient travel time forward while preserving intentional later breaks', () => {
    const stops = [
      makeStop('1', '08:00', 60, 10),
      makeStop('2', '09:00', 60, 20), // needs 15m -> pushed to 09:15
      makeStop('3', '13:00', 60, 30), // intentional lunch break -> preserved
    ];
    const legs = [makeResolvedLeg(1, 2, 15), makeResolvedLeg(2, 3, 20)];

    const result = reflowDayActivities(stops, { startIndex: 0, dayNo: 1, legs, mode: 'pushOnly' });
    expect(result.changed).toBe(true);
    expect(result.activities[1].time).toBe('09:15');
    expect(result.activities[2].time).toBe('13:00');
  });

  it('ignores non-resolved legs and builds stable resolved leg keys', () => {
    const unverifiable: TourItineraryLeg = {
      dayNo: 1,
      fromSequenceNo: 1,
      toSequenceNo: 2,
      fromPoiId: 10,
      toPoiId: 20,
      status: 'Unverifiable',
      reason: 'route_provider_unavailable',
    };
    expect(getLegTravelMinutes(unverifiable)).toBeNull();
    expect(buildResolvedLegKey(makeResolvedLeg(1, 2, 15))).toBe('1:1:2:10:20:Car:15');
  });
});
