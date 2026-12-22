export type TourMarketPricePosition = 'Cheaper' | 'Similar' | 'Higher' | 'NoReferences';

export interface TourMarketPriceReferenceDto {
  referenceId: string;
  sourceName: string;
  externalTourTitle: string;
  externalUrl: string;
  priceVnd: number;
  currency: string;
  durationDays: number;
  pricePerDay: number;
  priceDiffVnd: number;
  priceDiffPercent: number | null;
  inclusionsSummary: string | null;
  notes: string | null;
  observedAtUtc: string;
}

export interface TourMarketPriceSummaryDto {
  referenceCount: number;
  lowestExternalPrice: number | null;
  highestExternalPrice: number | null;
  averageExternalPrice: number | null;
  lowestExternalPricePerDay: number | null;
  averageExternalPricePerDay: number | null;
  savingsVsLowestVnd: number | null;
  savingsVsLowestPercent: number | null;
  savingsVsAverageVnd: number | null;
  savingsVsAveragePercent: number | null;
  position: TourMarketPricePosition;
  lastObservedAtUtc: string | null;
}

export interface ExternalTourSearchLinkDto {
  sourceName: string;
  searchUrl: string;
}

export interface TourMarketComparisonDto {
  tourId: string;
  tourTitle: string;
  destinations: string[];
  durationDays: number;
  tripMatePrice: number;
  tripMatePricePerDay: number;
  currency: string;
  summary: TourMarketPriceSummaryDto;
  references: TourMarketPriceReferenceDto[];
  quickSearchLinks: ExternalTourSearchLinkDto[];
  asOfUtc: string;
}

export interface TourMarketPriceSummaryItemDto {
  tourId: string;
  tripMatePrice: number;
  summary: TourMarketPriceSummaryDto;
}

export interface TourMarketPriceSummariesResponseDto {
  items: TourMarketPriceSummaryItemDto[];
  asOfUtc: string;
}
