/**
 * Pure helpers for in-page guidance to one POI: where the traveler is on the route, the next manoeuvre,
 * what is left, when to ask for a new route and when they have arrived. The thresholds match the Mobile
 * UC-13 navigation (`ActiveTripCubit`, `ArrivalDetector`) so both platforms behave the same.
 */
import type { LngLat, PoiRoute, PoiRouteStep } from '../services/poiDirections';

export const OFF_ROUTE_THRESHOLD_METERS = 60;
export const OFF_ROUTE_CONSECUTIVE_FIXES = 3;
export const REROUTE_COOLDOWN_MS = 30_000;
/** A fix less accurate than this says nothing about being off the road. */
export const OFF_ROUTE_MAX_ACCURACY_METERS = 50;
export const ARRIVAL_RADIUS_METERS = 50;
export const ARRIVAL_MAX_ACCURACY_METERS = 30;
/** Past this straight-line distance the traveler is planning from afar: a route preview is not useful. */
export const AUTO_PREVIEW_MAX_METERS = 50_000;
/** A manoeuvre this close behind the traveler counts as done. */
const PASSED_STEP_TOLERANCE_METERS = 10;

const EARTH_RADIUS_METERS = 6_371_008.8;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle (haversine) distance between two [lng, lat] points, in metres. */
export function distanceMeters(a: LngLat, b: LngLat): number {
  const dLat = toRadians(b[1] - a[1]);
  const dLng = toRadians(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a[1])) * Math.cos(toRadians(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface LineProjection {
  distanceToRouteMeters: number;
  alongMeters: number;
}

/**
 * Projects [point] on the polyline with a local flat-earth approximation centred on the point (accurate to
 * well under a metre at city scale), returning the distance to the nearest segment and the length of road
 * from the start of the line to that nearest spot.
 */
export function projectOnLine(point: LngLat, line: LngLat[]): LineProjection {
  const metersPerDegLat = (Math.PI * EARTH_RADIUS_METERS) / 180;
  const metersPerDegLng = metersPerDegLat * Math.cos(toRadians(point[1]));
  const toXY = (p: LngLat): [number, number] => [(p[0] - point[0]) * metersPerDegLng, (p[1] - point[1]) * metersPerDegLat];

  let best: LineProjection = { distanceToRouteMeters: Number.POSITIVE_INFINITY, alongMeters: 0 };
  let travelled = 0;
  for (let i = 0; i < line.length - 1; i += 1) {
    const [ax, ay] = toXY(line[i]);
    const [bx, by] = toXY(line[i + 1]);
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared));
    const footX = ax + t * dx;
    const footY = ay + t * dy;
    const distance = Math.hypot(footX, footY);
    const segment = Math.sqrt(lengthSquared);
    if (distance < best.distanceToRouteMeters) {
      best = { distanceToRouteMeters: distance, alongMeters: travelled + t * segment };
    }
    travelled += segment;
  }
  return Number.isFinite(best.distanceToRouteMeters) ? best : { distanceToRouteMeters: 0, alongMeters: 0 };
}

/** Same flat-earth metric as [projectOnLine], so lengths along the line stay consistent with it. */
function flatDistance(a: LngLat, b: LngLat): number {
  const metersPerDegLat = (Math.PI * EARTH_RADIUS_METERS) / 180;
  const metersPerDegLng = metersPerDegLat * Math.cos(toRadians(a[1]));
  return Math.hypot((b[0] - a[0]) * metersPerDegLng, (b[1] - a[1]) * metersPerDegLat);
}

function lineLengthMeters(line: LngLat[]): number {
  let total = 0;
  for (let i = 0; i < line.length - 1; i += 1) total += flatDistance(line[i], line[i + 1]);
  return total;
}

export interface RouteProgress {
  distanceToRouteMeters: number;
  remainingMeters: number;
  remainingSeconds: number;
  nextStep: PoiRouteStep | null;
  distanceToNextStepMeters: number | null;
}

const stepPositions = new WeakMap<PoiRoute, number[]>();

function stepAlong(route: PoiRoute): number[] {
  let cached = stepPositions.get(route);
  if (!cached) {
    cached = route.steps.map((step) => projectOnLine(step.location, route.line).alongMeters);
    stepPositions.set(route, cached);
  }
  return cached;
}

export function routeProgress(position: LngLat, route: PoiRoute): RouteProgress {
  const { distanceToRouteMeters, alongMeters } = projectOnLine(position, route.line);
  const total = lineLengthMeters(route.line);
  const remainingMeters = Math.max(0, total - alongMeters);
  const remainingSeconds = total > 0 ? (route.durationSeconds * remainingMeters) / total : 0;
  const positions = stepAlong(route);
  const index = positions.findIndex((along, i) => i > 0 && along > alongMeters + PASSED_STEP_TOLERANCE_METERS);
  return {
    distanceToRouteMeters,
    remainingMeters,
    remainingSeconds,
    nextStep: index >= 0 ? route.steps[index] : null,
    distanceToNextStepMeters: index >= 0 ? positions[index] - alongMeters : null,
  };
}

export interface OffRouteMonitor {
  /** Records one position fix; true when a new route should be requested now. */
  observe(distanceToRouteMeters: number, accuracyMeters: number | null | undefined, nowMs: number): boolean;
  /** Forgets the consecutive count, for example after a new route arrived. */
  reset(): void;
}

export function createOffRouteMonitor(): OffRouteMonitor {
  let consecutive = 0;
  let lastRerouteAt: number | null = null;
  return {
    observe(distance, accuracy, nowMs) {
      if (accuracy != null && accuracy > OFF_ROUTE_MAX_ACCURACY_METERS) return false;
      if (distance <= OFF_ROUTE_THRESHOLD_METERS) {
        consecutive = 0;
        return false;
      }
      consecutive += 1;
      if (consecutive < OFF_ROUTE_CONSECUTIVE_FIXES) return false;
      if (lastRerouteAt !== null && nowMs - lastRerouteAt < REROUTE_COOLDOWN_MS) return false;
      consecutive = 0;
      lastRerouteAt = nowMs;
      return true;
    },
    reset() {
      consecutive = 0;
    },
  };
}

export function hasArrived(position: LngLat, accuracyMeters: number | null | undefined, destination: LngLat): boolean {
  if (accuracyMeters != null && accuracyMeters > ARRIVAL_MAX_ACCURACY_METERS) return false;
  return distanceMeters(position, destination) <= ARRIVAL_RADIUS_METERS;
}
