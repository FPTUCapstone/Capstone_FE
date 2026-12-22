import type { CostKind } from '@/lib/priceLabel';

export type PoiSort = 'name' | 'distance' | 'rating' | 'popular';

export const POI_STYLES = {
  nature: 'Thiên nhiên', culture: 'Văn hóa', food: 'Ẩm thực',
  photo: 'Chụp ảnh', relax: 'Thư giãn', scenic: 'Ngắm cảnh',
} as const;
export type PoiStyle = keyof typeof POI_STYLES;
export type PoiFeed = 'popular' | 'personalized' | 'favorites' | 'nearby';

export interface PoiSearchState {
  feed?: PoiFeed;
  style?: PoiStyle;
  search: string;
  categoryId: number | null;
  /** Explore "Selected area" (UC-12); null means every city. */
  city: string | null;
  openNow: boolean;
  sort: PoiSort;
  pageSize?: 20 | 40;
  page: number;
}

export interface PoiOrigin {
  latitude?: number;
  longitude?: number;
  maxDistanceKm?: number;
}

export interface PoiCategoryOption {
  id: number;
  name: string;
  poiCount?: number;
}

export interface PoiSummary {
  recommendationReason?: string | null;
  isHighlight?: boolean;
  estimatedVisitCost?: number | null;
  costKind?: CostKind | null;
  isVerified?: boolean;
  hoursReliability?: 'scheduled' | 'unknown' | null;
  id: number;
  name: string;
  categoryId: number;
  categoryName: string;
  latitude: number;
  longitude: number;
  address: string | null;
  indoorOutdoor: string;
  averageVisitDurationMinutes: number;
  hasShelter: boolean;
  averageRating: number | null;
  reviewCount: number;
  thumbnailUrl: string | null;
  distanceKm: number | null;
  isOpenNow: boolean;
  /** Absent on backends that predate TM-248. */
  city?: string | null;
  todayOpeningHours?: PoiOpeningHour | null;
}

export interface PoiCityOption {
  city: string;
  poiCount: number;
  centerLatitude: number;
  centerLongitude: number;
}

export interface PoiRecommendation {
  poiId: number;
  name: string;
  categoryName: string;
  thumbnailUrl: string | null;
  distanceKm: number;
  estimatedVisitCost: number | null;
  averageRating: number | null;
  recommendationReason: string | null;
  city: string | null;
  isOpenNow: boolean;
  todayOpeningHours: PoiOpeningHour | null;
}

export interface PagedPois {
  hasPreferences?: boolean;
  personalizedCount?: number;
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  items: PoiSummary[];
}

export interface PoiOpeningHour {
  dayOfWeek: number;
  openTime: string | null;
  closeTime: string | null;
  isClosed: boolean;
}

export interface PoiPhoto {
  id: number;
  url: string;
  caption: string | null;
  sortOrder: number;
}

export interface PoiTag {
  id: number;
  name: string;
}

export interface PoiDetail extends Omit<PoiSummary, 'thumbnailUrl' | 'distanceKm'> {
  guide?: import('../services/guide').Guide | null;
  /** Expected price per person (Review 2, §3.3); null = unknown. */
  estimatedVisitCost: number | null;
  costKind: CostKind | null;
  description: string | null;
  status: string;
  scenicScore: number | null;
  photoRating: number | null;
  openingHours: PoiOpeningHour[];
  photos: PoiPhoto[];
  tags: PoiTag[];
  createdAtUtc: string;
  updatedAtUtc: string;
  /** false = hours and details are not yet verified by TripMate; absent on older backends. */
  isVerified?: boolean;
  /** Estimated = a TripMate planning window, not published hours (UC-52 batch C); absent on older backends. */
  openingHoursStatus?: 'Verified' | 'Estimated';
  /** Weekday lunch breaks (UC-52 batch D); absent on older backends. */
  openingBreaks?: { dayOfWeek: number; breakStart: string; breakEnd: string }[];
  /** Special days of the next weeks, oldest first (UC-52 batch D). */
  upcomingOpeningExceptions?: { date: string; isClosed: boolean; openTime: string | null; closeTime: string | null; note: string | null }[];
  /** True during today's lunch break (UC-52 batch D). */
  isOnBreakNow?: boolean;
  /** Public contact details; null when unknown (and absent on older backends). */
  phoneNumber?: string | null;
  websiteUrl?: string | null;
  googleMapsUrl?: string | null;
  googlePlaceId?: string | null;
  /** Practical visiting tips (line breaks as \n); null when none (and absent on older backends). */
  visitTips?: string | null;
}

export interface ApiProblem {
  status?: number;
  title?: string;
  errorCode?: string;
  errors?: Record<string, string[]>;
}

export class PoiApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly problem?: ApiProblem,
  ) {
    super(message);
    this.name = 'PoiApiError';
  }
}
