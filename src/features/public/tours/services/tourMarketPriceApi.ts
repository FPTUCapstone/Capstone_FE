import type {
  ExternalTourSearchLinkDto,
  TourMarketComparisonDto,
  TourMarketPricePosition,
  TourMarketPriceReferenceDto,
  TourMarketPriceSummariesResponseDto,
  TourMarketPriceSummaryDto,
} from '../types/marketPrice';
import { TourApiError } from '../types/tour';

const VALID_POSITIONS = new Set<TourMarketPricePosition>(['Cheaper', 'Similar', 'Higher', 'NoReferences']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

export function parseTourMarketPriceSummary(value: unknown): TourMarketPriceSummaryDto {
  if (!isRecord(value) || typeof value.referenceCount !== 'number') {
    throw new Error('Dữ liệu tóm tắt so sánh giá không hợp lệ.');
  }

  const rawPos = typeof value.position === 'string' ? (value.position as TourMarketPricePosition) : 'NoReferences';
  const position: TourMarketPricePosition = VALID_POSITIONS.has(rawPos) ? rawPos : 'NoReferences';

  return {
    referenceCount: value.referenceCount,
    lowestExternalPrice: asNullableNumber(value.lowestExternalPrice),
    highestExternalPrice: asNullableNumber(value.highestExternalPrice),
    averageExternalPrice: asNullableNumber(value.averageExternalPrice),
    lowestExternalPricePerDay: asNullableNumber(value.lowestExternalPricePerDay),
    averageExternalPricePerDay: asNullableNumber(value.averageExternalPricePerDay),
    savingsVsLowestVnd: asNullableNumber(value.savingsVsLowestVnd),
    savingsVsLowestPercent: asNullableNumber(value.savingsVsLowestPercent),
    savingsVsAverageVnd: asNullableNumber(value.savingsVsAverageVnd),
    savingsVsAveragePercent: asNullableNumber(value.savingsVsAveragePercent),
    position,
    lastObservedAtUtc: asNullableString(value.lastObservedAtUtc),
  };
}

function parseReference(value: unknown): TourMarketPriceReferenceDto {
  if (
    !isRecord(value) ||
    typeof value.referenceId !== 'string' ||
    typeof value.sourceName !== 'string' ||
    typeof value.externalTourTitle !== 'string' ||
    typeof value.externalUrl !== 'string' ||
    typeof value.priceVnd !== 'number' ||
    typeof value.durationDays !== 'number' ||
    typeof value.pricePerDay !== 'number' ||
    typeof value.priceDiffVnd !== 'number' ||
    typeof value.observedAtUtc !== 'string'
  ) {
    throw new Error('Dữ liệu giá đối chiếu không hợp lệ.');
  }

  return {
    referenceId: value.referenceId,
    sourceName: value.sourceName,
    externalTourTitle: value.externalTourTitle,
    externalUrl: value.externalUrl,
    priceVnd: value.priceVnd,
    currency: typeof value.currency === 'string' ? value.currency : 'VND',
    durationDays: value.durationDays,
    pricePerDay: value.pricePerDay,
    priceDiffVnd: value.priceDiffVnd,
    priceDiffPercent: asNullableNumber(value.priceDiffPercent),
    inclusionsSummary: asNullableString(value.inclusionsSummary),
    notes: asNullableString(value.notes),
    observedAtUtc: value.observedAtUtc,
  };
}

function parseQuickSearchLink(value: unknown): ExternalTourSearchLinkDto | null {
  if (!isRecord(value) || typeof value.sourceName !== 'string' || typeof value.searchUrl !== 'string') {
    return null;
  }
  return { sourceName: value.sourceName, searchUrl: value.searchUrl };
}

export function parseTourMarketComparison(value: unknown): TourMarketComparisonDto {
  if (
    !isRecord(value) ||
    typeof value.tourId !== 'string' ||
    typeof value.tourTitle !== 'string' ||
    !Array.isArray(value.destinations) ||
    typeof value.durationDays !== 'number' ||
    typeof value.tripMatePrice !== 'number' ||
    typeof value.tripMatePricePerDay !== 'number' ||
    !Array.isArray(value.references) ||
    !Array.isArray(value.quickSearchLinks) ||
    typeof value.asOfUtc !== 'string'
  ) {
    throw new Error('Dữ liệu so sánh giá thị trường không hợp lệ.');
  }

  return {
    tourId: value.tourId,
    tourTitle: value.tourTitle,
    destinations: value.destinations.filter((item): item is string => typeof item === 'string'),
    durationDays: value.durationDays,
    tripMatePrice: value.tripMatePrice,
    tripMatePricePerDay: value.tripMatePricePerDay,
    currency: typeof value.currency === 'string' ? value.currency : 'VND',
    summary: parseTourMarketPriceSummary(value.summary),
    references: value.references.map(parseReference),
    quickSearchLinks: value.quickSearchLinks
      .map(parseQuickSearchLink)
      .filter((item): item is ExternalTourSearchLinkDto => item !== null),
    asOfUtc: value.asOfUtc,
  };
}

export function parseTourMarketPriceSummaries(value: unknown): TourMarketPriceSummariesResponseDto {
  if (!isRecord(value) || !Array.isArray(value.items) || typeof value.asOfUtc !== 'string') {
    throw new Error('Dữ liệu danh sách tóm tắt giá thị trường không hợp lệ.');
  }

  const items = value.items
    .filter((entry): entry is Record<string, unknown> =>
      isRecord(entry) && typeof entry.tourId === 'string' && typeof entry.tripMatePrice === 'number')
    .map((entry) => ({
      tourId: entry.tourId as string,
      tripMatePrice: entry.tripMatePrice as number,
      summary: parseTourMarketPriceSummary(entry.summary),
    }));

  return { items, asOfUtc: value.asOfUtc };
}

export async function getTourMarketPrices(
  tourId: string,
  signal?: AbortSignal,
): Promise<TourMarketComparisonDto> {
  const response = await fetch(`/api/tours/${encodeURIComponent(tourId)}/market-prices`, {
    signal,
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new TourApiError('Không thể tải dữ liệu so sánh giá với các nơi bán tour khác.', response.status);
  }

  const payload = await response.json();
  return parseTourMarketComparison(payload);
}

/**
 * Fetches market-price summaries for tour cards on `/tours`. Fails open to `{}` so a
 * slow or unmigrated backend never blocks tour search cards from rendering.
 */
export async function getTourMarketPriceSummaries(
  tourIds: string[],
  signal?: AbortSignal,
): Promise<Record<string, TourMarketPriceSummaryDto>> {
  const validIds = Array.from(new Set(tourIds.filter((id) => /^\d{1,19}$/.test(id)))).slice(0, 50);
  if (validIds.length === 0) return {};

  try {
    const response = await fetch(
      `/api/tours/market-price-summaries?tourIds=${encodeURIComponent(validIds.join(','))}`,
      { signal, headers: { Accept: 'application/json' } },
    );
    if (!response.ok) return {};
    const parsed = parseTourMarketPriceSummaries(await response.json());
    const map: Record<string, TourMarketPriceSummaryDto> = {};
    for (const item of parsed.items) {
      map[item.tourId] = item.summary;
    }
    return map;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return {};
  }
}
