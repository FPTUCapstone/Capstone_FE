import {
  MARKER_COLORS,
  type ItineraryMapMarker,
  type ItineraryMapModel,
  type ItineraryRouteLeg,
  type LngLat,
  type RouteProfile,
} from '@/features/scheduling/utils/mapGeometry';
import type {
  TourCancellationRuleDto,
  TourItineraryDayDto,
  TourScheduleDto,
} from '../types/tour';

function isUsableCoordinate(
  lat: number | null | undefined,
  lng: number | null | undefined,
): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/** Deterministic numeric ID shared between timeline stop cards and map markers. */
export function tourStopMarkerId(dayNumber: number, sequenceNo: number): number {
  return dayNumber * 1000 + sequenceNo;
}

function roundedPoint(point: LngLat): string {
  return `${Number(point[0].toFixed(5))},${Number(point[1].toFixed(5))}`;
}

function stopRouteProfile(notes?: string): RouteProfile {
  if (!notes) return 'driving';
  const prefix = notes.split(' | ')[0]?.toLowerCase() ?? '';
  if (prefix.includes('đi bộ') || prefix.includes('walk')) return 'walking';
  return 'driving';
}

export function buildTourRouteMapModel(
  days: readonly TourItineraryDayDto[],
  selectedSchedule?: TourScheduleDto,
  activeDayNumber: number | null = null,
): ItineraryMapModel {
  const markers: ItineraryMapMarker[] = [];
  const routePoints: Array<{ key: string; position: LngLat; profile: RouteProfile }> = [];

  const includeMeetingPoint = activeDayNumber === null || activeDayNumber === 1;
  if (
    includeMeetingPoint &&
    selectedSchedule &&
    isUsableCoordinate(selectedSchedule.meetingLatitude, selectedSchedule.meetingLongitude)
  ) {
    const position: LngLat = [selectedSchedule.meetingLongitude!, selectedSchedule.meetingLatitude!];
    markers.push({
      key: 'start',
      kind: 'start',
      label: 'B',
      title: selectedSchedule.meetingPoint
        ? `Điểm hẹn: ${selectedSchedule.meetingPoint}`
        : 'Điểm hẹn tập trung',
      color: MARKER_COLORS.start,
      position,
      itemId: null,
    });
    routePoints.push({ key: 'start', position, profile: 'driving' });
  }

  const visibleDays =
    activeDayNumber === null
      ? days
      : days.filter((day) => day.dayNumber === activeDayNumber);

  let stopCounter = 0;
  for (const day of visibleDays) {
    for (const stop of day.stops ?? []) {
      if (!isUsableCoordinate(stop.latitude, stop.longitude)) continue;
      stopCounter += 1;
      const itemId = tourStopMarkerId(day.dayNumber, stop.sequenceNo);
      const key = `item-${itemId}`;
      const position: LngLat = [stop.longitude!, stop.latitude!];
      markers.push({
        key,
        kind: 'attraction',
        label: String(stopCounter),
        title: `Ngày ${day.dayNumber} · ${stop.poiName}`,
        color: MARKER_COLORS.attraction,
        position,
        itemId,
      });
      routePoints.push({
        key,
        position,
        profile: stopRouteProfile(stop.notes),
      });
    }
  }

  const legs: ItineraryRouteLeg[] = [];
  for (let i = 1; i < routePoints.length; i += 1) {
    const prev = routePoints[i - 1];
    const next = routePoints[i];
    if (prev.position[0] === next.position[0] && prev.position[1] === next.position[1]) {
      continue;
    }
    legs.push({
      key: `${next.profile}:${roundedPoint(prev.position)}>${roundedPoint(next.position)}`,
      id: `${prev.key}>${next.key}`,
      fromKey: prev.key,
      toKey: next.key,
      from: prev.position,
      to: next.position,
      profile: next.profile,
    });
  }

  return {
    markers,
    route: {
      type: 'LineString',
      coordinates: routePoints.map((point) => point.position),
    },
    legs,
  };
}

export function summarizeTourCancellation(
  rules: readonly TourCancellationRuleDto[] | undefined,
): string {
  if (!rules || rules.length === 0) return 'Chưa công bố';
  const freeRules = rules
    .filter((rule) => rule.cancellationFeePercent === 0)
    .sort((a, b) => a.daysBeforeDeparture - b.daysBeforeDeparture);

  if (freeRules.length > 0) {
    const minFreeDays = freeRules[0].daysBeforeDeparture;
    return minFreeDays === 0 ? 'Hủy miễn phí' : `Miễn phí trước ${minFreeDays} ngày`;
  }

  return 'Theo biểu phí hoàn hủy';
}

export function formatTourDurationMinutes(totalMinutes: number): string {
  if (totalMinutes <= 0) return '';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours} giờ ${minutes} phút`;
  if (hours > 0) return `${hours} giờ`;
  return `${minutes} phút`;
}
