import type { EnvironmentSetting, OpeningHoursStatus, PoiOpeningBreak, PoiOpeningHour } from '@/features/admin/create-poi/types/poi';

export interface PoiReferences {
  activeItinerariesCount: number;
  activeRoutesCount: number;
  openCommercialBookingsCount: number;
  hasActiveReferences: boolean;
  referenceSnapshotToken: string;
}

export interface AdminPoiPhoto {
  id: number;
  url: string;
  caption: string | null;
  sortOrder: number;
}

export interface AdminPoiDetail {
  id: number;
  name: string;
  categoryId: number;
  categoryName: string;
  description: string | null;
  address: string | null;
  latitude: number;
  longitude: number;
  indoorOutdoor: EnvironmentSetting;
  averageVisitDurationMinutes: number;
  hasShelter: boolean;
  status: 'Active' | 'Inactive';
  openingHours: PoiOpeningHour[];
  tagIds: number[];
  photos: AdminPoiPhoto[];
  createdAtUtc: string;
  // Opaque concurrency token: keep the exact string from the server (7 fractional digits).
  updatedAtUtc: string;
  commercialLinks: { hasProviderLink: boolean; commercialServiceCount: number };
  references: PoiReferences;
  /** Public contact details; absent on older backends. */
  phoneNumber?: string | null;
  websiteUrl?: string | null;
  googleMapsUrl?: string | null;
  googlePlaceId?: string | null;
  suggestedGoogleMapsUrl?: string | null;
  /** Practical visiting tips (line breaks as \n); absent on older backends. */
  visitTips?: string | null;
  /** Published hours or a TripMate estimate; absent on older backends (treated as Verified). */
  openingHoursStatus?: OpeningHoursStatus;
  /** Weekday lunch breaks (UC-52 batch D); absent on older backends. */
  openingBreaks?: PoiOpeningBreak[];
}

/** A special day of a POI: closed, or open with its own hours (UC-52 batch D). */
export interface PoiOpeningException {
  /** yyyy-MM-dd, Vietnam calendar. */
  date: string;
  isClosed: boolean;
  openTime: string | null;
  closeTime: string | null;
  note: string | null;
}

export interface UpsertPoiOpeningExceptionRequest {
  isClosed: boolean;
  openTime: string | null;
  closeTime: string | null;
  note: string | null;
}

export interface UpdatePoiVisitTipsRequest {
  visitTips: string | null;
  expectedUpdatedAtUtc: string;
}

export interface UpdatePoiContactRequest {
  googleMaps?: { url: string | null; placeId: string | null };
  phoneNumber: string | null;
  websiteUrl: string | null;
  expectedUpdatedAtUtc: string;
}

export interface UpdatePoiRequest {
  /** Omitted for metadata-only updates; [] explicitly replaces all existing photos. */
  retainedPhotoIds?: number[];
  name: string;
  categoryId: number;
  latitude: number;
  longitude: number;
  address: string | null;
  description: string | null;
  indoorOutdoor: EnvironmentSetting;
  averageVisitDurationMinutes: number;
  hasShelter: boolean;
  openingHours: PoiOpeningHour[];
  tagIds: number[];
  expectedUpdatedAtUtc: string;
  confirmDuplicate: boolean;
  referenceSnapshotToken: string | null;
  /** Omitted keeps the stored status. */
  openingHoursStatus?: OpeningHoursStatus;
  /** Replaces every weekday break; omitted keeps those that still fit the hours. */
  openingBreaks?: PoiOpeningBreak[];
}

export interface UpdatePoiResult {
  messageCode: string;
  message: string;
  changedFields: string[];
  poi: AdminPoiDetail;
}

/** Confirmations the user already gave; they accumulate across resubmits. */
export interface UpdatePoiConfirmations {
  confirmDuplicate: boolean;
  referenceSnapshotToken: string | null;
}
