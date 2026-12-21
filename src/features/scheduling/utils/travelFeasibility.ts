import type { GeoPoint, SelectablePoi } from '../services/placeSearchApi';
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
  /** Every way the server found to leave places out, as the ids each one drops (QA-05b). */
  dropOptions: number[][];
}

/**
 * Every "drop places" option of the server, in its order, as the places each one leaves out. An option that lists what
 * stays instead of what goes is turned around; with `chosenPoiIds` only chosen places count, and an option that drops
 * none of them, or the same places as an earlier one, is left out.
 */
export function dropPlaceOptionsOf(
  feasibility: PlanFeasibilityDto | null,
  chosenPoiIds: readonly number[] = [],
): number[][] {
  if (!feasibility) return [];
  const chosen = new Set(chosenPoiIds);
  const seen = new Set<string>();
  const result: number[][] = [];
  for (const option of feasibility.options) {
    if (option.kind !== 'DropPlaces') continue;
    let ids =
      option.droppedPoiIds.length > 0
        ? option.droppedPoiIds
        : chosenPoiIds.filter((id) => !option.mandatoryPoiIds.includes(id));
    if (chosen.size > 0) ids = ids.filter((id) => chosen.has(id));
    ids = [...new Set(ids)];
    const key = [...ids].sort((a, b) => a - b).join(',');
    if (ids.length === 0 || seen.has(key)) continue;
    seen.add(key);
    result.push(ids);
  }
  return result;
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
  return { lateMinutes, dropOptions: dropPlaceOptionsOf(feasibility, chosenPoiIds) };
}

const DEFAULT_NEXT_DAY_START_MINUTES = 8 * 60;
const LAST_NEXT_DAY_START_MINUTES = 22 * 60 + 59;
const LAST_MINUTE_OF_DAY = 23 * 60 + 59;
const MIN_NEXT_DAY_WINDOW_MINUTES = 60;

function minutesOfDay(value: string | null | undefined): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(value?.trim() ?? '');
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

function clockOf(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/**
 * The window offered for "the next day": it starts when the latest of the chosen places opens (best effort: the time
 * is today's opening time) and 08:00 when none has hours, keeps the requested length, never ends after 23:59 and never
 * starts after 22:59, so it is always at least an hour long (QA 2026-12-21, QA-05).
 */
export function tomorrowWindowOf(
  chosenPlaces: ReadonlyArray<Pick<SelectablePoi, 'todayOpenTime' | 'isClosedToday'>>,
  durationMinutes: number,
): { startTime: string; endTime: string } {
  const opensAt = chosenPlaces
    .filter((place) => !place.isClosedToday)
    .map((place) => minutesOfDay(place.todayOpenTime))
    .filter((minutes): minutes is number => minutes !== null);
  const start = Math.min(
    opensAt.length > 0 ? Math.max(...opensAt) : DEFAULT_NEXT_DAY_START_MINUTES,
    LAST_NEXT_DAY_START_MINUTES,
  );
  const length = Math.min(MAX_AVAILABLE_MINUTES, Math.max(MIN_NEXT_DAY_WINDOW_MINUTES, durationMinutes));
  return { startTime: clockOf(start), endTime: clockOf(Math.min(start + length, LAST_MINUTE_OF_DAY)) };
}
