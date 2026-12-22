import { describe, expect, it } from 'vitest';

import type { TourMarketPriceReferenceDto } from '../types/marketPrice';
import {
  buildFallbackQuickSearchLinks,
  computeDiffPercent,
  describeMarketBadge,
  describePositionHeadline,
  describeReferenceDelta,
  isSafeExternalHttpUrl,
  pricePerDay,
  recalculateMarketComparison,
} from './tourMarketComparison';

function ref(overrides: Partial<TourMarketPriceReferenceDto>): TourMarketPriceReferenceDto {
  return {
    referenceId: '1',
    sourceName: 'Klook',
    externalTourTitle: 'Tour Bà Nà Hills 1 ngày',
    externalUrl: 'https://www.klook.com/vi/search/result/?query=Ba+Na',
    priceVnd: 1_500_000,
    currency: 'VND',
    durationDays: 1,
    pricePerDay: 1_500_000,
    priceDiffVnd: 150_000,
    priceDiffPercent: 10,
    inclusionsSummary: 'Cáp treo, buffet trưa',
    notes: null,
    observedAtUtc: '2026-12-22T09:00:00Z',
    ...overrides,
  };
}

describe('tourMarketComparison helpers', () => {
  it('computes pricePerDay rounded to whole VND and null for non-positive duration', () => {
    expect(pricePerDay(1_000_000, 3)).toBe(333_333);
    expect(pricePerDay(1_000_000, 0)).toBeNull();
  });

  it('computes diff percent accurately relative to external price', () => {
    expect(computeDiffPercent(1_350_000, 1_500_000)).toBe(10);
    expect(computeDiffPercent(1_650_000, 1_500_000)).toBe(-10);
    expect(computeDiffPercent(1_000_000, 0)).toBeNull();
  });

  it('recalculates market comparison when a different departure schedule price is selected', () => {
    const refs = [
      ref({ referenceId: '1', sourceName: 'Klook', priceVnd: 1_500_000 }),
      ref({ referenceId: '2', sourceName: 'Traveloka', priceVnd: 1_700_000 }),
    ];

    const cheaper = recalculateMarketComparison(1_350_000, 1, refs);
    expect(cheaper.summary.position).toBe('Cheaper');
    expect(cheaper.summary.averageExternalPrice).toBe(1_600_000);
    expect(cheaper.summary.savingsVsAverageVnd).toBe(250_000);

    const higher = recalculateMarketComparison(1_750_000, 1, refs);
    expect(higher.summary.position).toBe('Higher');
    expect(higher.summary.savingsVsAverageVnd).toBe(-150_000);
  });

  it('formats honest badge, headline, and per-reference delta labels', () => {
    const cheaper = recalculateMarketComparison(1_350_000, 1, [ref({ priceVnd: 1_500_000 })]);
    expect(describeMarketBadge(cheaper.summary)).toEqual({
      label: 'Rẻ hơn nơi khác ~10%',
      tone: 'cheaper',
    });
    expect(describePositionHeadline(cheaper.summary).headline).toContain('thấp hơn mặt bằng');
    expect(describeReferenceDelta(150_000, 10).label).toContain('Đắt hơn TripMate');

    const empty = recalculateMarketComparison(1_350_000, 1, []);
    expect(describeMarketBadge(empty.summary)).toBeNull();
    expect(describePositionHeadline(empty.summary).tone).toBe('empty');
  });

  it('builds safe external quick-search links and blocks non-http(s) URLs', () => {
    const links = buildFallbackQuickSearchLinks('Bà Nà Hills 1 ngày', ['Đà Nẵng']);
    expect(links.map((item) => item.sourceName)).toEqual(['Klook', 'Traveloka', 'GetYourGuide', 'Google']);
    expect(links.every((item) => isSafeExternalHttpUrl(item.searchUrl))).toBe(true);
    expect(isSafeExternalHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeExternalHttpUrl('ftp://example.com')).toBe(false);
  });
});
