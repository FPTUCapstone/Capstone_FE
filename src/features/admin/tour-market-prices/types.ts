import type {
  ExternalTourSearchLinkDto,
  TourMarketPriceSummaryDto,
} from '@/features/public/tours/types/marketPrice';

export interface AdminTourMarketPriceListItemDto {
  tourId: string;
  title: string;
  destinations: string[];
  operatorName: string;
  status: string;
  durationDays: number;
  basePrice: number;
  currency: string;
  totalReferenceCount: number;
  activeReferenceCount: number;
  summary: TourMarketPriceSummaryDto;
}

export interface PagedAdminTourMarketPriceListDto {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  items: AdminTourMarketPriceListItemDto[];
  asOfUtc: string;
}

export interface AdminTourMarketPriceReferenceDto {
  referenceId: string;
  tourId: string;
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
  isActive: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface AdminTourMarketPricesDto {
  tourId: string;
  title: string;
  destinations: string[];
  operatorName: string;
  status: string;
  durationDays: number;
  basePrice: number;
  tripMatePricePerDay: number;
  currency: string;
  summary: TourMarketPriceSummaryDto;
  references: AdminTourMarketPriceReferenceDto[];
  quickSearchLinks: ExternalTourSearchLinkDto[];
  asOfUtc: string;
}

export interface UpsertTourMarketPriceInput {
  sourceName: string;
  externalTourTitle: string;
  externalUrl: string;
  priceVnd: number;
  durationDays: number;
  inclusionsSummary: string | null;
  notes: string | null;
  observedAtUtc: string | null;
  isActive: boolean;
}
