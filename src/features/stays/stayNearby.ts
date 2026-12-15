import { NEARBY_MAX_RADIUS_KM, NEARBY_RADIUS_STEPS_KM, type GeoPoint } from '@/features/commercial-services/nearbyLocation';
import { calculateDistanceKm } from '@/features/scheduling/utils/schedulingGeometry';

import { canUseStayStartPoint, stayRequest, type StayFacility } from './stayApi';

/**
 * "Gần bạn" on /stays. `/stays` has no location parameter yet, so distances are computed here
 * from each facility's coordinates and the position never leaves the browser.
 */
export interface RankedStay {
  facility: StayFacility;
  /** Straight-line distance in km; null when the facility has no usable coordinates. */
  distanceKm: number | null;
}

export type StayRadius = (typeof NEARBY_RADIUS_STEPS_KM)[number] | 'all';
export const STAY_RADIUS_OPTIONS: readonly StayRadius[] = [...NEARBY_RADIUS_STEPS_KM, 'all'];

const PAGE_SIZE = 30;
/** 10 pages = 300 facilities, enough to cover the current catalog without unbounded requests. */
export const NEARBY_MAX_PAGES = 10;

export function rankStaysByDistance(items: StayFacility[], origin: GeoPoint): RankedStay[] {
  return items
    .map((facility) => ({
      facility,
      distanceKm: canUseStayStartPoint(facility)
        ? calculateDistanceKm(origin.latitude, origin.longitude, facility.latitude, facility.longitude)
        : null,
    }))
    .sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
}

export function withinRadius(ranked: RankedStay[], radius: StayRadius): RankedStay[] {
  if (radius === 'all') return ranked;
  return ranked.filter((item) => item.distanceKm !== null && item.distanceKm <= radius);
}

/** Up to `limit` stays within 20 km: those accepting requests first, each group nearest first. */
export function pickNearbySuggestions(ranked: RankedStay[], limit = 3): RankedStay[] {
  const close = ranked.filter((item) => item.distanceKm !== null && item.distanceKm <= NEARBY_MAX_RADIUS_KM);
  const open = close.filter((item) => item.facility.acceptingRequests);
  const closed = close.filter((item) => !item.facility.acceptingRequests);
  return [...open, ...closed].slice(0, limit);
}

/** Loads catalog pages until a short page or the page cap, so the nearest stays are not missed. */
export async function fetchStaysForNearby(
  term: string,
  signal?: AbortSignal,
  maxPages = NEARBY_MAX_PAGES,
): Promise<{ items: StayFacility[]; truncated: boolean }> {
  const items: StayFacility[] = [];
  let cursor: number | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const path = `/stays?query=${encodeURIComponent(term)}${cursor ? `&beforeId=${cursor}` : ''}`;
    const result = await stayRequest<StayFacility[]>(path, { signal });
    items.push(...result);
    if (result.length < PAGE_SIZE) return { items, truncated: false };
    cursor = result.at(-1)?.poiId;
  }
  return { items, truncated: true };
}
