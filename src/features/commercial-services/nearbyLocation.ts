import { formatLegDistance } from '@/features/scheduling/utils/itineraryPresentation';

/**
 * "Gần bạn" across the travel service tabs. The traveler's position is only kept in page state;
 * anything sent to the API is rounded first (3 decimals ≈ 110 m), as the BE nearby contract does.
 */
export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export type GeoFailure = 'unsupported' | 'denied' | 'unavailable';
export type NearbyStatus = 'idle' | 'locating' | 'active' | GeoFailure;

/** BE `/commercial-services/nearby` accepts at most 20 km; stays use the same steps for one look. */
export const NEARBY_RADIUS_STEPS_KM = [2, 5, 10, 20] as const;
export type NearbyRadiusKm = (typeof NEARBY_RADIUS_STEPS_KM)[number];
export const NEARBY_DEFAULT_RADIUS_KM: NearbyRadiusKm = 5;
export const NEARBY_MAX_RADIUS_KM = 20;

export function roundCoordinate(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function formatDistanceKm(km: number): string {
  return formatLegDistance(km * 1000) ?? '';
}

export function requestBrowserPosition(): Promise<GeoPoint> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject('unsupported' satisfies GeoFailure);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (failure) => reject((failure.code === 1 ? 'denied' : 'unavailable') satisfies GeoFailure),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  });
}
