import type {
  ExternalTourSearchLinkDto,
  TourMarketPricePosition,
  TourMarketPriceReferenceDto,
  TourMarketPriceSummaryDto,
} from '../types/marketPrice';
import { formatDateDisplay, formatVndPrice } from './tourQuery';

const SIMILAR_THRESHOLD_PERCENT = 3;

export function pricePerDay(totalPrice: number, durationDays: number): number | null {
  return durationDays > 0 ? Math.round(totalPrice / durationDays) : null;
}

export function computeDiffPercent(tripMatePrice: number, externalPrice: number): number | null {
  if (externalPrice <= 0) return null;
  return Math.round(((externalPrice - tripMatePrice) / externalPrice) * 1000) / 10;
}

export function formatPercent(value: number): string {
  const abs = Math.abs(value);
  return Number.isInteger(abs) ? `${abs}%` : `${abs.toFixed(1)}%`;
}

/**
 * Recompute summary and reference deltas when a traveler selects a specific departure
 * schedule whose adult price differs from the tour's base price.
 */
export function recalculateMarketComparison(
  tripMatePrice: number,
  durationDays: number,
  references: TourMarketPriceReferenceDto[],
): {
  tripMatePrice: number;
  tripMatePricePerDay: number;
  summary: TourMarketPriceSummaryDto;
  references: TourMarketPriceReferenceDto[];
} {
  const perDay = pricePerDay(tripMatePrice, durationDays) ?? tripMatePrice;

  if (references.length === 0) {
    return {
      tripMatePrice,
      tripMatePricePerDay: perDay,
      summary: {
        referenceCount: 0,
        lowestExternalPrice: null,
        highestExternalPrice: null,
        averageExternalPrice: null,
        lowestExternalPricePerDay: null,
        averageExternalPricePerDay: null,
        savingsVsLowestVnd: null,
        savingsVsLowestPercent: null,
        savingsVsAverageVnd: null,
        savingsVsAveragePercent: null,
        position: 'NoReferences',
        lastObservedAtUtc: null,
      },
      references: [],
    };
  }

  const mapped = references.map((ref) => {
    const diffVnd = ref.priceVnd - tripMatePrice;
    const diffPercent = computeDiffPercent(tripMatePrice, ref.priceVnd);
    return {
      ...ref,
      pricePerDay: pricePerDay(ref.priceVnd, ref.durationDays) ?? ref.priceVnd,
      priceDiffVnd: diffVnd,
      priceDiffPercent: diffPercent,
    };
  });

  const prices = mapped.map((ref) => ref.priceVnd);
  const perDayPrices = mapped.map((ref) => ref.pricePerDay);
  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);
  const average = Math.round(prices.reduce((sum, value) => sum + value, 0) / prices.length);
  const lowestPerDay = Math.min(...perDayPrices);
  const averagePerDay = Math.round(perDayPrices.reduce((sum, value) => sum + value, 0) / perDayPrices.length);

  const savingsVsLowestVnd = lowest - tripMatePrice;
  const savingsVsLowestPercent = computeDiffPercent(tripMatePrice, lowest);
  const savingsVsAverageVnd = average - tripMatePrice;
  const savingsVsAveragePercent = computeDiffPercent(tripMatePrice, average);

  let position: TourMarketPricePosition = 'Similar';
  if (savingsVsAveragePercent !== null) {
    if (savingsVsAveragePercent >= SIMILAR_THRESHOLD_PERCENT) position = 'Cheaper';
    else if (savingsVsAveragePercent <= -SIMILAR_THRESHOLD_PERCENT) position = 'Higher';
  }

  const lastObservedAtUtc = mapped.reduce<string | null>((latest, ref) => {
    if (!latest) return ref.observedAtUtc;
    return new Date(ref.observedAtUtc).getTime() > new Date(latest).getTime() ? ref.observedAtUtc : latest;
  }, null);

  return {
    tripMatePrice,
    tripMatePricePerDay: perDay,
    summary: {
      referenceCount: mapped.length,
      lowestExternalPrice: lowest,
      highestExternalPrice: highest,
      averageExternalPrice: average,
      lowestExternalPricePerDay: lowestPerDay,
      averageExternalPricePerDay: averagePerDay,
      savingsVsLowestVnd,
      savingsVsLowestPercent,
      savingsVsAverageVnd,
      savingsVsAveragePercent,
      position,
      lastObservedAtUtc,
    },
    references: mapped,
  };
}

export interface MarketBadgePresentation {
  label: string;
  tone: 'cheaper' | 'similar' | 'higher';
}

export function describeMarketBadge(summary?: TourMarketPriceSummaryDto | null): MarketBadgePresentation | null {
  if (!summary || summary.referenceCount === 0 || summary.position === 'NoReferences') {
    return null;
  }

  if (summary.position === 'Cheaper' && summary.savingsVsAveragePercent !== null) {
    return {
      label: `Rẻ hơn nơi khác ~${formatPercent(summary.savingsVsAveragePercent)}`,
      tone: 'cheaper',
    };
  }

  if (summary.position === 'Similar') {
    return {
      label: `Ngang giá thị trường (${summary.referenceCount} nơi)`,
      tone: 'similar',
    };
  }

  return {
    label: `Đối chiếu ${summary.referenceCount} nơi bán khác`,
    tone: 'higher',
  };
}

export function describePositionHeadline(summary: TourMarketPriceSummaryDto): {
  headline: string;
  detail: string;
  tone: 'cheaper' | 'similar' | 'higher' | 'empty';
} {
  if (summary.referenceCount === 0 || summary.position === 'NoReferences') {
    return {
      headline: 'Chưa có giá đối chiếu được lưu cho tour này',
      detail: 'Bạn có thể dùng các liên kết tra cứu nhanh bên dưới để kiểm tra giá trực tiếp trên các sàn bán tour khác.',
      tone: 'empty',
    };
  }

  const countLabel = `${summary.referenceCount} nơi bán tour khác`;

  if (summary.position === 'Cheaper' && summary.savingsVsAverageVnd !== null && summary.savingsVsAveragePercent !== null) {
    return {
      headline: `Giá TripMate thấp hơn mặt bằng ${countLabel} khoảng ${formatPercent(summary.savingsVsAveragePercent)}`,
      detail: `Tiết kiệm khoảng ${formatVndPrice(summary.savingsVsAverageVnd)} so với giá trung bình thị trường (${formatVndPrice(summary.averageExternalPrice ?? 0)}).`,
      tone: 'cheaper',
    };
  }

  if (summary.position === 'Higher' && summary.savingsVsAverageVnd !== null && summary.savingsVsAveragePercent !== null) {
    return {
      headline: `Giá TripMate cao hơn trung bình ${countLabel} khoảng ${formatPercent(summary.savingsVsAveragePercent)}`,
      detail: `Chênh lệch khoảng ${formatVndPrice(Math.abs(summary.savingsVsAverageVnd))} so với mức trung bình (${formatVndPrice(summary.averageExternalPrice ?? 0)}). Hãy đối chiếu kỹ dịch vụ đi kèm trước khi chọn.`,
      tone: 'higher',
    };
  }

  return {
    headline: `Giá TripMate tương đương mặt bằng ${countLabel}`,
    detail: `Giá trung bình các nơi bán khác là ${formatVndPrice(summary.averageExternalPrice ?? 0)} (dao động ${formatVndPrice(summary.lowestExternalPrice ?? 0)} – ${formatVndPrice(summary.highestExternalPrice ?? 0)}).`,
    tone: 'similar',
  };
}

export function describeReferenceDelta(diffVnd: number, diffPercent: number | null): {
  label: string;
  tone: 'cheaper' | 'similar' | 'higher';
} {
  if (diffVnd === 0 || (diffPercent !== null && Math.abs(diffPercent) < 1)) {
    return { label: 'Ngang giá TripMate', tone: 'similar' };
  }

  const pct = diffPercent !== null ? ` (${formatPercent(diffPercent)})` : '';
  if (diffVnd > 0) {
    return {
      label: `Đắt hơn TripMate ${formatVndPrice(diffVnd)}${pct}`,
      tone: 'cheaper',
    };
  }

  return {
    label: `Rẻ hơn TripMate ${formatVndPrice(Math.abs(diffVnd))}${pct}`,
    tone: 'higher',
  };
}

export function buildFallbackQuickSearchLinks(
  tourTitle: string,
  destinations: string[],
): ExternalTourSearchLinkDto[] {
  const primaryDestination = destinations.find((item) => item.trim().length > 0)?.trim() ?? '';
  const cleanTitle = tourTitle.trim();
  const baseQuery =
    primaryDestination && !cleanTitle.toLowerCase().includes(primaryDestination.toLowerCase())
      ? `${cleanTitle} ${primaryDestination}`
      : cleanTitle;
  const encoded = encodeURIComponent(baseQuery);
  const googleEncoded = encodeURIComponent(`tour ${baseQuery} giá`);

  return [
    { sourceName: 'Klook', searchUrl: `https://www.klook.com/vi/search/result/?query=${encoded}` },
    { sourceName: 'Traveloka', searchUrl: `https://www.traveloka.com/vi-vn/activities/search?st=${encoded}` },
    { sourceName: 'GetYourGuide', searchUrl: `https://www.getyourguide.com/s/?q=${encoded}` },
    { sourceName: 'Google', searchUrl: `https://www.google.com/search?q=${googleEncoded}` },
  ];
}

export function isSafeExternalHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatObservedDate(iso: string | null | undefined): string {
  if (!iso) return 'Chưa rõ';
  return formatDateDisplay(iso);
}
