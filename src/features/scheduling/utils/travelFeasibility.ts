import type { GeoPoint } from '../services/placeSearchApi';
import { MAX_AVAILABLE_MINUTES, type PlanFeasibilityDto, type TransportMode } from '../types/schedulingTypes';
import { calculateDistanceKm, SPEED_KMH } from './schedulingGeometry';

/** A plan at least this much over its end time is worth a question before it is created (QA 2026-12-18, BUG-01). */
export const VERY_LATE_MINUTES = 60;
const TYPICAL_VISIT_MINUTES = 60;

export interface TravelFeasibility {
  transitMinutes: number;
  isWarning: boolean;
  message: string;
}

interface TravelFeasibilityInput {
  start: GeoPoint;
  /** Null when the trip goes back to where it started. */
  end: GeoPoint | null;
  /** The exploration area and every chosen place. */
  places: readonly GeoPoint[];
  transportMode: TransportMode;
  availableMinutes: number;
  multiDayEnabled: boolean;
}

/** Straight-line time to the farthest place and back: an early, optimistic hint that never blocks the form. */
export function estimateTravelFeasibility({
  start,
  end,
  places,
  transportMode,
  availableMinutes,
  multiDayEnabled,
}: TravelFeasibilityInput): TravelFeasibility | null {
  if (places.length === 0 || availableMinutes <= 0) return null;
  const back = end ?? start;
  const distanceKm = Math.max(
    ...places.map(
      (place) =>
        calculateDistanceKm(start.latitude, start.longitude, place.latitude, place.longitude) +
        calculateDistanceKm(place.latitude, place.longitude, back.latitude, back.longitude),
    ),
  );
  const transitMinutes = Math.round((distanceKm / (SPEED_KMH[transportMode] ?? 35)) * 60);
  const transitHours = Math.round((transitMinutes / 60) * 10) / 10;
  const suggestedHours = Math.max(6, Math.ceil((transitMinutes * 2) / 60));
  const prefix = `Thời gian di chuyển 2 chiều (~${transitHours}h) chiếm hơn một nửa chuyến đi.`;
  let advice: string;
  if (suggestedHours <= MAX_AVAILABLE_MINUTES / 60) {
    advice = `Bạn nên tăng thời lượng lên từ ${suggestedHours} giờ để có thời gian trải nghiệm trọn vẹn.`;
  } else if (transportMode === 'Walking') {
    advice = 'Bạn nên đổi sang xe máy hoặc ô tô, hoặc chọn điểm gần hơn.';
  } else {
    advice = multiDayEnabled
      ? 'Bạn nên chọn điểm gần hơn hoặc lập chuyến nhiều ngày.'
      : 'Bạn nên chọn điểm gần hơn.';
  }
  return { transitMinutes, isWarning: transitMinutes > 0.5 * availableMinutes, message: `${prefix} ${advice}` };
}

/** Cheap check that decides whether asking the server for the real time is worth the wait. */
export function mayBeVeryLate(
  transitMinutes: number,
  places: ReadonlyArray<{ averageVisitDurationMinutes?: number }>,
  availableMinutes: number,
): boolean {
  // A theme park takes hours: a flat hour per place missed two full-day places (QA 2026-12-19, F03).
  const visitMinutes = places.reduce(
    (total, place) => total + (place.averageVisitDurationMinutes ?? TYPICAL_VISIT_MINUTES),
    0,
  );
  return transitMinutes > 0.5 * availableMinutes || transitMinutes + visitMinutes > availableMinutes;
}

/** Reasons that only mean "too late"; with any other one creation explains the problem itself. */
const TIME_REASONS = new Set(['ExceedsEndTime', 'ClosedAtArrival']);

export interface VeryLatePlan {
  /** Null when the places do not even fit before midnight. */
  lateMinutes: number | null;
  droppedPoiIds: number[];
}

/**
 * No window makes any chosen place fit and each only misses time (for example it closes first), so creating would be
 * refused (QA 2026-12-19, F02).
 */
export function noPlaceCanFit(feasibility: PlanFeasibilityDto | null, chosenPoiIds: readonly number[]): boolean {
  if (!feasibility || feasibility.feasible || feasibility.requiredMinutes !== null) return false;
  if (chosenPoiIds.length === 0 || feasibility.blockedPlaces.some((place) => !TIME_REASONS.has(place.reason))) {
    return false;
  }
  return chosenPoiIds.every((id) => feasibility.blockedPlaces.some((place) => place.poiId === id));
}

/** Reads the server's answer: the chosen places only miss time, and by a lot. Other reasons keep their own dialog. */
export function veryLatePlanOf(
  feasibility: PlanFeasibilityDto | null,
  availableMinutes: number,
  chosenPoiIds: readonly number[] = [],
): VeryLatePlan | null {
  if (!feasibility || feasibility.feasible || noPlaceCanFit(feasibility, chosenPoiIds)) return null;
  if (feasibility.blockedPlaces.some((place) => !TIME_REASONS.has(place.reason))) return null;
  const lateMinutes =
    feasibility.requiredMinutes === null ? null : feasibility.requiredMinutes - availableMinutes;
  if (lateMinutes !== null && lateMinutes < VERY_LATE_MINUTES) return null;
  // More time never makes the places cheaper: a budget problem is reported by creation itself.
  if (lateMinutes === null && feasibility.options.some((option) => option.kind === 'IncreaseBudget')) return null;
  const drop = feasibility.options.find((option) => option.kind === 'DropPlaces');
  return { lateMinutes, droppedPoiIds: drop?.droppedPoiIds ?? [] };
}
