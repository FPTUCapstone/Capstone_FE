import type { TourItineraryActivity, TourItineraryLeg } from '../types/tourLifecycle';

const MAX_STOP_START_MINUTES = 23 * 60 + 55;
const MAX_DAY_MINUTES = 23 * 60 + 59;

export function parseMinutes(hhmm: string): number {
  const parts = hhmm.split(':');
  if (parts.length < 2) return NaN;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return NaN;
  return h * 60 + m;
}

export function formatMinutes(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(MAX_DAY_MINUTES, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60).toString().padStart(2, '0');
  const m = (clamped % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

export function getStopEndMinutes(act: Pick<TourItineraryActivity, 'time' | 'stayDurationMinutes'>): number {
  const start = parseMinutes(act.time);
  if (!Number.isFinite(start)) return NaN;
  const stay = Number(act.stayDurationMinutes) > 0 ? Number(act.stayDurationMinutes) : 0;
  return Math.min(start + stay, MAX_DAY_MINUTES);
}

export function formatTimeRange(startTime: string, stayMinutes: number): string {
  const start = parseMinutes(startTime);
  if (!Number.isFinite(start)) return startTime || '--:--';
  const stay = Number(stayMinutes) > 0 ? Number(stayMinutes) : 0;
  return `${startTime} – ${formatMinutes(Math.min(start + stay, MAX_DAY_MINUTES))}`;
}

export function suggestNextStartTime(activities: TourItineraryActivity[]): string {
  const last = activities[activities.length - 1];
  if (!last) return '08:00';
  const start = parseMinutes(last.time);
  if (!Number.isFinite(start)) return '10:00';
  const stay = Number(last.stayDurationMinutes) > 0 ? Number(last.stayDurationMinutes) : 60;
  return formatMinutes(Math.min(start + stay, 22 * 60));
}

export function findLegForStop(
  legs: readonly TourItineraryLeg[],
  dayNo: number,
  fromSequenceNo: number,
): TourItineraryLeg | undefined {
  return legs.find((leg) => leg.dayNo === dayNo && leg.fromSequenceNo === fromSequenceNo);
}

export function getLegTravelMinutes(leg?: TourItineraryLeg): number | null {
  if (!leg || leg.status !== 'Resolved') return null;
  if (typeof leg.travelMinutes !== 'number' || !Number.isFinite(leg.travelMinutes) || leg.travelMinutes < 0) {
    return null;
  }
  return Math.round(leg.travelMinutes);
}

export interface LegTimingSummary {
  prevEndMinutes: number;
  prevEndFormatted: string;
  nextStartMinutes: number;
  availableMinutes: number;
  travelMinutes: number | null;
  recommendedNextStartMinutes: number;
  recommendedNextStartFormatted: string;
  overlapMinutes: number;
  travelShortfallMinutes: number;
  idleGapMinutes: number;
}

export function computeLegTiming(
  current: Pick<TourItineraryActivity, 'time' | 'stayDurationMinutes'>,
  next: Pick<TourItineraryActivity, 'time'>,
  leg?: TourItineraryLeg,
): LegTimingSummary {
  const prevEndMinutes = getStopEndMinutes(current);
  const nextStartMinutes = parseMinutes(next.time);
  const travelMinutes = getLegTravelMinutes(leg);
  const requiredTravel = travelMinutes ?? 0;

  if (!Number.isFinite(prevEndMinutes) || !Number.isFinite(nextStartMinutes)) {
    return {
      prevEndMinutes,
      prevEndFormatted: current.time || '--:--',
      nextStartMinutes,
      availableMinutes: 0,
      travelMinutes,
      recommendedNextStartMinutes: NaN,
      recommendedNextStartFormatted: next.time || '--:--',
      overlapMinutes: 0,
      travelShortfallMinutes: 0,
      idleGapMinutes: 0,
    };
  }

  const availableMinutes = nextStartMinutes - prevEndMinutes;
  const recommendedNextStartMinutes = Math.min(prevEndMinutes + requiredTravel, MAX_STOP_START_MINUTES);
  const overlapMinutes = Math.max(0, prevEndMinutes - nextStartMinutes);
  const travelShortfallMinutes = travelMinutes !== null ? Math.max(0, travelMinutes - availableMinutes) : 0;
  const idleGapMinutes = availableMinutes > requiredTravel ? availableMinutes - requiredTravel : 0;

  return {
    prevEndMinutes,
    prevEndFormatted: formatMinutes(Math.min(prevEndMinutes, MAX_STOP_START_MINUTES)),
    nextStartMinutes,
    availableMinutes,
    travelMinutes,
    recommendedNextStartMinutes,
    recommendedNextStartFormatted: formatMinutes(recommendedNextStartMinutes),
    overlapMinutes,
    travelShortfallMinutes,
    idleGapMinutes,
  };
}

export interface ReflowDayActivitiesOptions {
  startIndex?: number;
  dayNo: number;
  legs?: readonly TourItineraryLeg[];
  /**
   * - `sync`: bi-directional reflow closing both overlaps and excess idle gaps (`prevEnd + travelMinutes`).
   * - `pushOnly`: only shifts subsequent stops later when `nextStart < prevEnd + travelMinutes`,
   *   preserving intentional manual breaks.
   */
  mode?: 'sync' | 'pushOnly';
}

export function reflowDayActivities(
  activities: TourItineraryActivity[],
  options: ReflowDayActivitiesOptions,
): { activities: TourItineraryActivity[]; changed: boolean } {
  const { startIndex = 0, dayNo, legs = [], mode = 'sync' } = options;
  const next = activities.map((act) => ({ ...act }));
  let changed = false;

  for (let i = Math.max(0, startIndex); i < next.length - 1; i += 1) {
    const prevEnd = getStopEndMinutes(next[i]);
    const nextStart = parseMinutes(next[i + 1].time);
    if (!Number.isFinite(prevEnd) || !Number.isFinite(nextStart)) continue;

    const leg = findLegForStop(legs, dayNo, i + 1);
    const travelMinutes = getLegTravelMinutes(leg) ?? 0;
    const targetStart = Math.min(prevEnd + travelMinutes, MAX_STOP_START_MINUTES);

    const shouldUpdate = mode === 'sync' ? nextStart !== targetStart : nextStart < targetStart;
    if (shouldUpdate) {
      const formatted = formatMinutes(targetStart);
      if (next[i + 1].time !== formatted) {
        next[i + 1].time = formatted;
        changed = true;
      }
    }
  }

  return { activities: next, changed };
}

export function buildResolvedLegKey(leg: TourItineraryLeg): string {
  return `${leg.dayNo}:${leg.fromSequenceNo}:${leg.toSequenceNo}:${leg.fromPoiId}:${leg.toPoiId}:${leg.transportMode ?? ''}:${leg.travelMinutes ?? ''}`;
}
