/**
 * Place search for the planning form (same sources as the mobile app):
 * - catalog places: GET /api/v1/points-of-interest/search (only POIs the planner can use);
 * - addresses: Mapbox Search Box (suggest → retrieve), only when a public Mapbox token is
 *   configured in NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN.
 */

import { AuthStorage } from '@/features/auth/session/authSession';
import { getApiBase } from '@/lib/apiBase';
import { getMapboxPublicToken } from '@/lib/mapboxToken';

import { withoutPostcode } from '../utils/itineraryPresentation';
import { generateIdempotencyKey } from './schedulingApi';

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface SelectablePoi extends GeoPoint {
  id: number;
  name: string;
  categoryName: string;
  address: string | null;
  /** How long a visit usually takes; undefined when the place did not come from the search. */
  averageVisitDurationMinutes?: number;
  /** Ticket price in VND: 0 is free, null is unknown, undefined when the place did not come from the search. */
  estimatedVisitCost?: number | null;
  /** Opening time for today (Vietnam time), e.g. "08:00:00". Null when unknown. */
  todayOpenTime?: string | null;
  /** Closing time for today (Vietnam time), e.g. "22:00:00". Null when unknown. */
  todayCloseTime?: string | null;
  /** True when the POI is explicitly closed today. */
  isClosedToday?: boolean | null;
  /** Estimated = a TripMate planning window, not published hours (UC-52 batch C). */
  openingHoursStatus?: 'Verified' | 'Estimated';
}

export interface AddressCandidate {
  id: string;
  name: string;
  fullAddress: string;
}

export interface ResolvedAddress extends GeoPoint {
  label: string;
}

export class PlaceSearchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlaceSearchError';
  }
}

export interface SelectablePoiSearchParams {
  query?: string;
  near?: GeoPoint | null;
  radiusKm?: number | null;
  page?: number;
  pageSize?: number;
  /** Must-see places cannot be restaurants (Review 2, D2): the traveler adds food after generation. */
  excludeFoodAndDrink?: boolean;
  excludeAccommodation?: boolean;
  favoritesOnly?: boolean;
  /** The trip day ("YYYY-MM-DD"): the opening hours returned are that day's, not today's (DN-01). */
  visitDate?: string;
}

export interface SelectablePoiSearchResult {
  items: SelectablePoi[];
  totalCount: number;
  hiddenFavoriteCount: number;
}

export async function searchSelectablePoisPage(
  params: SelectablePoiSearchParams,
): Promise<SelectablePoiSearchResult> {
  const search = new URLSearchParams({
    page: String(params.page ?? 1),
    pageSize: String(params.pageSize ?? 30),
  });
  const query = params.query?.trim();
  if (query) search.set('query', query);
  if (params.excludeFoodAndDrink) search.set('excludeFoodAndDrink', 'true');
  if (params.excludeAccommodation) search.set('excludeAccommodation', 'true');
  if (params.favoritesOnly) search.set('favoritesOnly', 'true');
  if (params.visitDate) search.set('visitDate', params.visitDate);
  if (params.near) {
    search.set('latitude', String(params.near.latitude));
    search.set('longitude', String(params.near.longitude));
    if (params.radiusKm != null && params.radiusKm > 0) {
      search.set('radiusKm', String(Math.round(params.radiusKm)));
    }
  }

  const token = AuthStorage.getContext()?.accessToken;
  let response: Response;
  try {
    response = await fetch(`${getApiBase()}/points-of-interest/search?${search}`, {
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new PlaceSearchError('Không thể kết nối máy chủ TripMate để tìm địa điểm.');
  }
  if (!response.ok) {
    if (params.favoritesOnly && response.status === 401) {
      throw new PlaceSearchError('Vui lòng đăng nhập để xem địa điểm yêu thích.');
    }
    throw new PlaceSearchError('Không tìm được địa điểm lúc này. Vui lòng thử lại.');
  }

  const body = (await response.json()) as {
    items?: unknown;
    totalCount?: unknown;
    hiddenFavoriteCount?: unknown;
  };
  const rawItems = Array.isArray(body.items) ? body.items : [];
  const items = rawItems.flatMap((raw) => {
    const item = raw as Record<string, unknown>;
    if (
      typeof item.id !== 'number' ||
      typeof item.name !== 'string' ||
      typeof item.latitude !== 'number' ||
      typeof item.longitude !== 'number'
    ) {
      return [];
    }
    return [{
      id: item.id,
      name: item.name,
      categoryName: typeof item.categoryName === 'string' ? item.categoryName : '',
      address: typeof item.address === 'string' ? withoutPostcode(item.address) : null,
      latitude: item.latitude,
      longitude: item.longitude,
      averageVisitDurationMinutes:
        typeof item.averageVisitDurationMinutes === 'number' ? item.averageVisitDurationMinutes : undefined,
      estimatedVisitCost: typeof item.estimatedVisitCost === 'number' ? item.estimatedVisitCost : null,
      todayOpenTime: typeof item.todayOpenTime === 'string' ? item.todayOpenTime : null,
      todayCloseTime: typeof item.todayCloseTime === 'string' ? item.todayCloseTime : null,
      isClosedToday: typeof item.isClosedToday === 'boolean' ? item.isClosedToday : null,
      ...(item.openingHoursStatus === 'Estimated' ? { openingHoursStatus: 'Estimated' as const } : {}),
    }];
  });
  const totalCount =
    typeof body.totalCount === 'number' && Number.isFinite(body.totalCount) && body.totalCount >= 0
      ? body.totalCount
      : items.length;
  const hiddenFavoriteCount =
    typeof body.hiddenFavoriteCount === 'number' &&
    Number.isFinite(body.hiddenFavoriteCount) &&
    body.hiddenFavoriteCount >= 0
      ? body.hiddenFavoriteCount
      : 0;
  return { items, totalCount, hiddenFavoriteCount };
}

export async function searchSelectablePois(params: SelectablePoiSearchParams): Promise<SelectablePoi[]> {
  const result = await searchSelectablePoisPage(params);
  return result.items;
}

const MAPBOX_BASE = 'https://api.mapbox.com/search/searchbox/v1';


export function isAddressSearchAvailable(): boolean {
  return getMapboxPublicToken() !== null;
}

/** Groups suggest calls and the final retrieve into one Mapbox session (billing unit). */
export function createAddressSession(): string {
  return generateIdempotencyKey();
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

// Mapbox leaves the ward out of the address in Vietnam ("Đào Tấn, Đà Nẵng, 50500"); put the
// ward from `context` back after the street so branches of one chain can be told apart.
function addressOf(feature: Record<string, unknown>): string | null {
  const address = withoutPostcode(text(feature.full_address) ?? text(feature.place_formatted) ?? '') || null;
  const context = feature.context as Record<string, Record<string, unknown> | undefined> | undefined;
  const ward = text(context?.neighborhood?.name) ?? text(context?.locality?.name);
  if (!address || !ward || address.includes(ward)) return address;
  const separator = address.indexOf(', ');
  return separator < 0
    ? `${address}, ${ward}`
    : `${address.slice(0, separator)}, ${ward}${address.slice(separator)}`;
}

/**
 * Đà Nẵng as [west, south, east, north], Quảng Nam included since the 2025 merger: the catalog spans
 * 15.14–16.19°N, 107.38–108.70°E. Keeps "Hòa Bắc" from finding the one in Lâm Đồng (DN-04).
 */
export const DA_NANG_BBOX: readonly [number, number, number, number] = [107.2, 14.95, 108.95, 16.35];

export async function suggestAddresses(
  query: string,
  sessionToken: string,
  near?: GeoPoint | null,
  bounds?: readonly [number, number, number, number],
): Promise<AddressCandidate[]> {
  const token = getMapboxPublicToken();
  if (!token || !query.trim()) return [];
  const search = new URLSearchParams({
    q: query.trim(),
    access_token: token,
    session_token: sessionToken,
    country: 'vn',
    language: 'vi',
    limit: '8',
  });
  if (near) search.set('proximity', `${near.longitude},${near.latitude}`);
  if (bounds) search.set('bbox', bounds.join(','));

  let response: Response;
  try {
    response = await fetch(`${MAPBOX_BASE}/suggest?${search}`);
  } catch {
    throw new PlaceSearchError('Không thể tìm địa chỉ lúc này.');
  }
  if (!response.ok) throw new PlaceSearchError('Không thể tìm địa chỉ lúc này.');

  const body = (await response.json()) as { suggestions?: unknown };
  const suggestions = Array.isArray(body.suggestions) ? body.suggestions : [];
  return suggestions.flatMap((raw) => {
    const item = raw as Record<string, unknown>;
    // Categories and brands stand for many places, not one location.
    if (item.feature_type === 'category' || item.feature_type === 'brand') return [];
    const id = text(item.mapbox_id);
    const name = text(item.name);
    if (!id || !name) return [];
    return [{ id, name, fullAddress: addressOf(item) ?? name }];
  });
}

export async function retrieveAddress(
  candidate: AddressCandidate,
  sessionToken: string,
): Promise<ResolvedAddress> {
  const token = getMapboxPublicToken();
  if (!token) throw new PlaceSearchError('Tìm địa chỉ chưa được cấu hình.');
  const search = new URLSearchParams({ access_token: token, session_token: sessionToken, language: 'vi' });

  let response: Response;
  try {
    response = await fetch(`${MAPBOX_BASE}/retrieve/${encodeURIComponent(candidate.id)}?${search}`);
  } catch {
    throw new PlaceSearchError('Không lấy được vị trí của địa chỉ này.');
  }
  if (!response.ok) throw new PlaceSearchError('Không lấy được vị trí của địa chỉ này.');

  const body = (await response.json()) as { features?: unknown };
  const feature = (Array.isArray(body.features) ? body.features[0] : null) as
    | { geometry?: { coordinates?: unknown }; properties?: Record<string, unknown> }
    | null;
  const coordinates = feature?.geometry?.coordinates;
  if (
    !Array.isArray(coordinates) ||
    typeof coordinates[0] !== 'number' ||
    typeof coordinates[1] !== 'number'
  ) {
    throw new PlaceSearchError('Địa chỉ này không có vị trí.');
  }
  const address = addressOf(feature?.properties ?? {}) ?? candidate.fullAddress;
  return {
    label: address.startsWith(candidate.name) ? address : `${candidate.name}, ${address}`,
    // GeoJSON points are [longitude, latitude].
    latitude: coordinates[1],
    longitude: coordinates[0],
  };
}

/** Browser location; rejects with a Vietnamese message the form can show. */
export function getBrowserLocation(): Promise<GeoPoint> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new PlaceSearchError('Trình duyệt không hỗ trợ lấy vị trí. Hãy chọn một địa điểm.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      }),
      (error) => reject(new PlaceSearchError(
        error.code === error.PERMISSION_DENIED
          ? 'Bạn chưa cho phép truy cập vị trí. Hãy chọn một địa điểm.'
          : 'Không lấy được vị trí hiện tại. Hãy chọn một địa điểm.',
      )),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 },
    );
  });
}
