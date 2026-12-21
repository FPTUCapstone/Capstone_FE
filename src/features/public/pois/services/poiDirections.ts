/**
 * Road distance and travel time from the traveler's position to a POI, from the Mapbox Directions API (public
 * `pk.` token, called from the browser like the itinerary road legs). Only shown for information: there is no
 * turn-by-turn guidance, so no steps are requested. Results are never stored
 * (Mapbox Product Terms §2.10.1). The position is used for this one request only: it is not stored
 * and never sent to the TripMate backend.
 *
 * Never throws except for an abort, which the caller ignores.
 */

export type LngLat = [number, number];

/** Mapbox profile. Mapbox has no motorbike profile: like Mobile, motorbikes use the driving road graph. */
export type PoiTravelMode = 'walking' | 'driving';

export interface PoiRoute {
  line: LngLat[];
  distanceMeters: number;
  durationSeconds: number;
}

/** Why no route could be drawn; each maps to one message in the panel. */
export type PoiRouteFailure = 'no-route' | 'too-far' | 'refused' | 'network';

export type PoiRouteResult = { ok: true; route: PoiRoute } | { ok: false; reason: PoiRouteFailure };

const DIRECTIONS_BASE = 'https://api.mapbox.com/directions/v5/mapbox';

function isLine(value: unknown): value is LngLat[] {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    value.every(
      (point) => Array.isArray(point) && point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]),
    )
  );
}

function failure(reason: PoiRouteFailure): PoiRouteResult {
  return { ok: false, reason };
}

export async function fetchPoiRoute(
  from: LngLat,
  to: LngLat,
  mode: PoiTravelMode,
  token: string,
  signal?: AbortSignal,
): Promise<PoiRouteResult> {
  const url = new URL(`${DIRECTIONS_BASE}/${mode}/${from[0]},${from[1]};${to[0]},${to[1]}`);
  url.searchParams.set('geometries', 'geojson');
  url.searchParams.set('overview', 'full');
  url.searchParams.set('alternatives', 'false');
  url.searchParams.set('access_token', token);

  let response: Response;
  try {
    response = await fetch(url.toString(), { signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return failure('network');
  }

  if (response.status === 401 || response.status === 403) return failure('refused');

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return failure('network');
  }
  const code = typeof body === 'object' && body !== null ? (body as { code?: unknown }).code : undefined;

  if (code === 'NoRoute' || code === 'NoSegment') return failure('no-route');
  if (response.status === 422) return failure('too-far');
  if (!response.ok) return failure('network');

  const route = (body as { routes?: unknown[] }).routes?.[0] as
    | { distance?: unknown; duration?: unknown; geometry?: { coordinates?: unknown } }
    | undefined;
  const line = route?.geometry?.coordinates;
  if (
    !route ||
    !isLine(line) ||
    typeof route.distance !== 'number' ||
    !Number.isFinite(route.distance) ||
    typeof route.duration !== 'number' ||
    !Number.isFinite(route.duration)
  ) {
    return failure('no-route');
  }
  return {
    ok: true,
    route: { line, distanceMeters: route.distance, durationSeconds: route.duration },
  };
}

const decimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

/** "850 m" under a kilometre, "1,2 km" above (Vietnamese decimal comma). */
export function formatRouteDistance(meters: number): string {
  const rounded = Math.round(meters);
  if (rounded < 1000) return `${rounded} m`;
  return `${decimal.format(Math.round(meters / 100) / 10)} km`;
}

/** "Dưới 1 phút", "25 phút", "1 giờ 5 phút". */
export function formatRouteDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return 'Dưới 1 phút';
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`;
}
