import { vietnameseText } from '@/lib/vietnameseText';
import type {
  ApiProblem,
  PagedPois,
  PoiCategoryOption,
  PoiCityOption,
  PoiDetail,
  PoiOpeningHour,
  PoiPhoto,
  PoiRecommendation,
  PoiSummary,
  PoiTag,
} from '../types/poi';
import { PoiApiError } from '../types/poi';
import { COST_KINDS, type CostKind } from '@/lib/priceLabel';
import { AuthStorage } from '@/features/auth/session/authSession';
import { getApiBase } from '@/lib/apiBase';
import { requestJson as requestBackendJson } from '@/lib/jsonRequest';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === 'string' || value === null;
}

function isNullableNumber(value: unknown): value is number | null {
  return typeof value === 'number' || value === null;
}

function parseSummary(value: unknown): PoiSummary {
  if (
    !isRecord(value) ||
    typeof value.id !== 'number' ||
    typeof value.name !== 'string' ||
    typeof value.categoryId !== 'number' ||
    typeof value.categoryName !== 'string' ||
    typeof value.latitude !== 'number' ||
    typeof value.longitude !== 'number' ||
    !isNullableString(value.address) ||
    typeof value.indoorOutdoor !== 'string' ||
    typeof value.averageVisitDurationMinutes !== 'number' ||
    typeof value.hasShelter !== 'boolean' ||
    !isNullableNumber(value.averageRating) ||
    typeof value.reviewCount !== 'number' ||
    !isNullableString(value.thumbnailUrl) ||
    !isNullableNumber(value.distanceKm) ||
    typeof value.isOpenNow !== 'boolean'
  ) {
    throw new Error('Dữ liệu danh sách địa điểm không hợp lệ.');
  }
  return {
    ...(value as unknown as PoiSummary),
    recommendationReason: typeof value.recommendationReason === 'string' ? value.recommendationReason.trim() : null,
    isHighlight: value.isHighlight === true,
    estimatedVisitCost: typeof value.estimatedVisitCost === 'number' && value.estimatedVisitCost >= 0 ? value.estimatedVisitCost : null,
    costKind: COST_KINDS.includes(value.costKind as CostKind) ? value.costKind as CostKind : null,
    hoursReliability: value.hoursReliability === 'scheduled' || value.hoursReliability === 'unknown' ? value.hoursReliability : null,
    isVerified: typeof value.isVerified === 'boolean' ? value.isVerified : undefined,
    city: typeof value.city === 'string' ? value.city : null,
    todayOpeningHours: value.todayOpeningHours == null ? null : parseOpeningHour(value.todayOpeningHours),
  };
}

export function parsePagedPois(value: unknown): PagedPois {
  if (
    !isRecord(value) ||
    typeof value.page !== 'number' ||
    typeof value.pageSize !== 'number' ||
    typeof value.totalCount !== 'number' ||
    typeof value.totalPages !== 'number' ||
    !Array.isArray(value.items)
  ) {
    throw new Error('Dữ liệu phân trang địa điểm không hợp lệ.');
  }
  return {
    page: value.page,
    pageSize: value.pageSize,
    totalCount: value.totalCount,
    totalPages: value.totalPages,
    ...(typeof value.hasPreferences === 'boolean' ? { hasPreferences: value.hasPreferences } : {}),
    ...(typeof value.personalizedCount === 'number' ? { personalizedCount: value.personalizedCount } : {}),
    items: value.items.map(parseSummary),
  };
}

function parseOpeningHour(value: unknown): PoiOpeningHour {
  if (
    !isRecord(value) ||
    typeof value.dayOfWeek !== 'number' ||
    !isNullableString(value.openTime) ||
    !isNullableString(value.closeTime) ||
    typeof value.isClosed !== 'boolean'
  ) {
    throw new Error('Dữ liệu giờ mở cửa không hợp lệ.');
  }
  return value as unknown as PoiOpeningHour;
}

function parsePhoto(value: unknown): PoiPhoto {
  if (
    !isRecord(value) ||
    typeof value.id !== 'number' ||
    typeof value.url !== 'string' ||
    !isNullableString(value.caption) ||
    typeof value.sortOrder !== 'number'
  ) {
    throw new Error('Dữ liệu hình ảnh địa điểm không hợp lệ.');
  }
  return value as unknown as PoiPhoto;
}

function parseTag(value: unknown): PoiTag {
  if (!isRecord(value) || typeof value.id !== 'number' || typeof value.name !== 'string') {
    throw new Error('Dữ liệu thẻ địa điểm không hợp lệ.');
  }
  return value as unknown as PoiTag;
}

import { parseGuide } from './guide';

export function parsePoiDetail(value: unknown): PoiDetail {
  if (
    !isRecord(value) ||
    typeof value.id !== 'number' ||
    typeof value.name !== 'string' ||
    !isNullableString(value.description) ||
    typeof value.status !== 'string' ||
    typeof value.categoryId !== 'number' ||
    typeof value.categoryName !== 'string' ||
    typeof value.latitude !== 'number' ||
    typeof value.longitude !== 'number' ||
    !isNullableString(value.address) ||
    typeof value.indoorOutdoor !== 'string' ||
    typeof value.averageVisitDurationMinutes !== 'number' ||
    typeof value.hasShelter !== 'boolean' ||
    !isNullableNumber(value.scenicScore) ||
    !isNullableNumber(value.photoRating) ||
    !isNullableNumber(value.averageRating) ||
    typeof value.reviewCount !== 'number' ||
    typeof value.isOpenNow !== 'boolean' ||
    !Array.isArray(value.openingHours) ||
    !Array.isArray(value.photos) ||
    !Array.isArray(value.tags) ||
    typeof value.createdAtUtc !== 'string' ||
    typeof value.updatedAtUtc !== 'string' ||
    (value.estimatedVisitCost !== undefined && !isNullableNumber(value.estimatedVisitCost)) ||
    (value.costKind !== undefined && value.costKind !== null && !COST_KINDS.includes(value.costKind as CostKind))
  ) {
    throw new Error('Dữ liệu địa điểm không hợp lệ.');
  }

  return {
    id: value.id,
    name: value.name,
    description: value.description,
    city: typeof value.city === 'string' ? value.city : null,
    guide: parseGuide(value.guide),
    status: value.status,
    categoryId: value.categoryId,
    categoryName: value.categoryName,
    latitude: value.latitude,
    longitude: value.longitude,
    address: value.address,
    indoorOutdoor: value.indoorOutdoor,
    averageVisitDurationMinutes: value.averageVisitDurationMinutes,
    hasShelter: value.hasShelter,
    scenicScore: value.scenicScore,
    photoRating: value.photoRating,
    averageRating: value.averageRating,
    reviewCount: value.reviewCount,
    isOpenNow: value.isOpenNow,
    openingHours: value.openingHours.map(parseOpeningHour),
    photos: value.photos.map(parsePhoto),
    tags: value.tags.map(parseTag),
    createdAtUtc: value.createdAtUtc,
    updatedAtUtc: value.updatedAtUtc,
    ...(typeof value.isVerified === 'boolean' ? { isVerified: value.isVerified } : {}),
    ...(value.openingHoursStatus === 'Verified' || value.openingHoursStatus === 'Estimated'
      ? { openingHoursStatus: value.openingHoursStatus }
      : {}),
    ...(Array.isArray(value.openingBreaks) ? { openingBreaks: value.openingBreaks.flatMap(parseOpeningBreak) } : {}),
    ...(Array.isArray(value.upcomingOpeningExceptions)
      ? { upcomingOpeningExceptions: value.upcomingOpeningExceptions.flatMap(parseOpeningException) }
      : {}),
    ...(typeof value.isOnBreakNow === 'boolean' ? { isOnBreakNow: value.isOnBreakNow } : {}),
    phoneNumber: typeof value.phoneNumber === 'string' && value.phoneNumber.trim() ? value.phoneNumber.trim() : null,
    websiteUrl: typeof value.websiteUrl === 'string' && value.websiteUrl.trim() ? value.websiteUrl.trim() : null,
    googleMapsUrl: typeof value.googleMapsUrl === 'string' ? value.googleMapsUrl : null,
    googlePlaceId: typeof value.googlePlaceId === 'string' ? value.googlePlaceId : null,
    visitTips: typeof value.visitTips === 'string' && value.visitTips.trim() ? value.visitTips.trim() : null,
    estimatedVisitCost: typeof value.estimatedVisitCost === 'number' ? value.estimatedVisitCost : null,
    costKind: COST_KINDS.includes(value.costKind as CostKind) ? (value.costKind as CostKind) : null,
  };
}

const clock = (value: unknown): value is string => typeof value === 'string' && /^\d{2}:\d{2}(:\d{2})?$/.test(value);

function parseOpeningBreak(value: unknown): NonNullable<PoiDetail['openingBreaks']> {
  return isRecord(value) && typeof value.dayOfWeek === 'number' && clock(value.breakStart) && clock(value.breakEnd)
    ? [{ dayOfWeek: value.dayOfWeek, breakStart: value.breakStart, breakEnd: value.breakEnd }]
    : [];
}

function parseOpeningException(value: unknown): NonNullable<PoiDetail['upcomingOpeningExceptions']> {
  if (!isRecord(value) || typeof value.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.date)
    || typeof value.isClosed !== 'boolean') return [];
  const openTime = clock(value.openTime) ? value.openTime : null;
  const closeTime = clock(value.closeTime) ? value.closeTime : null;
  if (!value.isClosed && (openTime === null || closeTime === null)) return [];
  return [{
    date: value.date,
    isClosed: value.isClosed,
    openTime,
    closeTime,
    note: typeof value.note === 'string' && value.note.trim() ? value.note.trim() : null,
  }];
}

async function readResponse(response: Response): Promise<unknown> {
  const type = response.headers.get('content-type') ?? '';
  return type.includes('application/json') || type.includes('problem+json')
    ? response.json()
    : null;
}

function asProblem(value: unknown): ApiProblem | undefined {
  return isRecord(value) ? (value as ApiProblem) : undefined;
}

async function requestJson(path: string, signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, { signal, headers: { Accept: 'application/json' } });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new PoiApiError('Không thể kết nối máy chủ khám phá.', 0);
  }

  const body = await readResponse(response);
  if (!response.ok) {
    const problem = asProblem(body);
    throw new PoiApiError(
      vietnameseText(problem?.title) ?? 'Không thể tải dữ liệu địa điểm.',
      response.status,
      problem,
    );
  }
  return body;
}

import { getSamplePagedPois, getSamplePoiDetail } from '../data/samplePoiFixtures';

function isDemoFixturesEnabled(): boolean {
  if (process.env.NODE_ENV === 'production') {
    return false;
  }
  return process.env.NEXT_PUBLIC_ENABLE_DEMO_FIXTURES === 'true';
}

export function parsePoiCategories(value: unknown): PoiCategoryOption[] {
  if (!Array.isArray(value)) {
    throw new Error('Dữ liệu danh mục địa điểm không hợp lệ.');
  }

  return value.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'number' ||
      typeof item.name !== 'string' ||
      (item.poiCount !== undefined && typeof item.poiCount !== 'number')
    ) {
      throw new Error('Dữ liệu danh mục địa điểm không hợp lệ.');
    }

    return {
      id: item.id,
      name: item.name,
      ...(typeof item.poiCount === 'number' ? { poiCount: item.poiCount } : {}),
    };
  });
}

export async function fetchPoiCategories(signal?: AbortSignal): Promise<PoiCategoryOption[]> {
  if (isDemoFixturesEnabled()) {
    const sample = getSamplePagedPois(new URLSearchParams({ pageSize: '100' }));
    const counts = new Map<number, PoiCategoryOption>();
    for (const item of sample.items) {
      const existing = counts.get(item.categoryId);
      if (existing) {
        existing.poiCount = (existing.poiCount ?? 0) + 1;
      } else {
        counts.set(item.categoryId, { id: item.categoryId, name: item.categoryName, poiCount: 1 });
      }
    }
    return Array.from(counts.values()).sort(
      (a, b) => (b.poiCount ?? 0) - (a.poiCount ?? 0) || a.name.localeCompare(b.name, 'vi'),
    );
  }

  return parsePoiCategories(await requestJson('/api/pois/categories', signal));
}

export async function fetchDiscovery(query: URLSearchParams, accessToken: string, signal?: AbortSignal): Promise<PagedPois> {
  const { status, body } = await requestBackendJson(`${getApiBase()}/pois/discover?${query}`, {
    method: 'GET', accessToken, signal, cache: 'no-store',
    networkError: () => new PoiApiError('Không thể kết nối máy chủ khám phá.', 0),
  });
  if (status !== 200) throw new PoiApiError('Không thể tải danh sách địa điểm.', status, asProblem(body));
  return parsePagedPois(body);
}

export async function fetchPois(query: URLSearchParams, signal?: AbortSignal): Promise<PagedPois> {
  if (isDemoFixturesEnabled()) {
    return getSamplePagedPois(query);
  }

  return parsePagedPois(await requestJson(`/api/pois?${query.toString()}`, signal));
}

export async function fetchPoiDetail(id: string, signal?: AbortSignal): Promise<PoiDetail> {
  if (isDemoFixturesEnabled()) {
    const sample = getSamplePoiDetail(id);
    if (sample) return sample;
  }

  return parsePoiDetail(await requestJson(`/api/pois/${encodeURIComponent(id)}`, signal));
}

export function parsePoiCities(value: unknown): PoiCityOption[] {
  if (!Array.isArray(value)) throw new Error('Dữ liệu thành phố không hợp lệ.');
  return value.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.city !== 'string' ||
      typeof item.poiCount !== 'number' ||
      typeof item.centerLatitude !== 'number' ||
      typeof item.centerLongitude !== 'number'
    ) {
      throw new Error('Dữ liệu thành phố không hợp lệ.');
    }
    return {
      city: item.city,
      poiCount: item.poiCount,
      centerLatitude: item.centerLatitude,
      centerLongitude: item.centerLongitude,
    };
  });
}

/** Cities that have Active places (UC-12 "Selected area"); the request fails on backends that predate TM-248. */
export async function fetchPoiCities(signal?: AbortSignal): Promise<PoiCityOption[]> {
  return parsePoiCities(await requestJson('/api/pois/cities', signal));
}

export function parsePoiRecommendations(value: unknown): PoiRecommendation[] {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    throw new Error('Dữ liệu gợi ý địa điểm không hợp lệ.');
  }
  return value.items.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.poiId !== 'number' ||
      typeof item.name !== 'string' ||
      typeof item.categoryName !== 'string' ||
      !isNullableString(item.thumbnailUrl) ||
      typeof item.distanceKm !== 'number' ||
      !isNullableNumber(item.estimatedVisitCost) ||
      !isNullableNumber(item.averageRating) ||
      !isNullableString(item.recommendationReason)
    ) {
      throw new Error('Dữ liệu gợi ý địa điểm không hợp lệ.');
    }
    return {
      poiId: item.poiId,
      name: item.name,
      categoryName: item.categoryName,
      thumbnailUrl: item.thumbnailUrl,
      distanceKm: item.distanceKm,
      estimatedVisitCost: item.estimatedVisitCost,
      averageRating: item.averageRating,
      recommendationReason: item.recommendationReason,
      city: typeof item.city === 'string' ? item.city : null,
      isOpenNow: item.isOpenNow === true,
      todayOpeningHours: item.todayOpeningHours == null ? null : parseOpeningHour(item.todayOpeningHours),
    };
  });
}

export async function fetchNearbyCity(latitude: number, longitude: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ latitude: latitude.toFixed(4), longitude: longitude.toFixed(4) });
  const city = await requestJson('/api/pois/cities/nearby?' + params, signal);
  return city == null ? null : parsePoiCities([city])[0];
}

export interface PoiRecommendationRequest {
  city?: string;
  latitude: number;
  longitude: number;
  radiusKm: number;
  limit: number;
}

/** AI picks from the traveler's interests (UC-10 ranking). Signed-in Travelers only: 401/403 otherwise. */
export async function fetchPoiRecommendations(
  request: PoiRecommendationRequest,
  options: { accessToken?: string; signal?: AbortSignal } = {},
): Promise<PoiRecommendation[]> {
  const { status, body } = await requestBackendJson(`${getApiBase()}/poi-recommendations`, {
    method: 'POST',
    accessToken: options.accessToken ?? AuthStorage.getContext()?.accessToken,
    signal: options.signal,
    jsonBody: {
      ...(request.city ? { city: request.city } : {}),
      explorationLatitude: request.latitude,
      explorationLongitude: request.longitude,
      searchRadiusKm: request.radiusKm,
      limit: request.limit,
    },
    networkError: () => new PoiApiError('Không thể kết nối máy chủ gợi ý.', 0),
  });
  if (status !== 200) {
    throw new PoiApiError('Không thể tải gợi ý địa điểm lúc này.', status);
  }
  return parsePoiRecommendations(body);
}
