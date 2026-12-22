/**
 * TripMate UC-10 — Create Scheduling Request Types & Data Contracts
 * Strictly aligned with Capstone_BE SchedulingRequestsController & Domain Enums
 */

import { COST_KINDS, type CostKind } from '@/lib/priceLabel';
import { isBoolean, isFiniteNumber as isNumber, isOneOf, isOptional, isRecord, isString } from '@/lib/typeGuards';


export type TransportMode = 'Walking' | 'Motorbike' | 'Car' | 'PublicTransit';


export type RestPreference = 'Auto' | 'None' | 'Frequent';

export type ItineraryItemKind = 'Visit' | 'Rest';

/** Modes a single leg can be switched to (PUT /itineraries/{id}/items `stops`). */
export type LegTransportMode = 'Walking' | 'Motorbike' | 'Car';

/** One visit of the itinerary as sent to PUT /itineraries/{id}/items (`stops`, §3.4). */
export interface ItineraryStopInput {
  poiId: number;
  /** Omitted → trip default; ignored on the last stop. */
  transportModeToNext?: LegTransportMode;
  /** Custom stay in minutes (15–600); omitted uses the place's usual stay. */
  stayMinutes?: number;
}

/** Why the traveler removed a stop (UC-10 feedback, D10). Only `NotInterested` counts as a dislike. */
export type StopRemovalReason = 'NotInterested' | 'NoTime' | 'AlreadyVisited';

/** One removed visit with its reason, sent next to `stops` on PUT /itineraries/{id}/items (`removedStops`). */
export interface RemovedStopInput {
  poiId: number;
  reason: StopRemovalReason;
}

export const LEG_TRANSPORT_MODES: readonly LegTransportMode[] = ['Walking', 'Motorbike', 'Car'];
export const TRANSPORT_MODES: readonly TransportMode[] = ['Walking', 'Motorbike', 'Car', 'PublicTransit'];

export interface CreateSchedulingRequestPayload {
  startAt: string; // ISO 8601 format e.g. 2026-10-20T08:00:00+07:00
  timeZoneId: string; // Asia/Ho_Chi_Minh
  startLatitude: number;
  startLongitude: number;
  explorationLatitude: number;
  explorationLongitude: number;
  endPoiId: number | null;
  returnToStart: boolean;
  availableMinutes: number; // 60 to 720
  transportMode: TransportMode;
  searchRadiusKm: number; // 1 to 50
  budgetVnd: number | null;
  mandatoryPoiIds?: number[];
  restPreference: RestPreference;
  startLocationName?: string | null;
  lunchBreak?: boolean;
}

export interface SchedulingItemDto {
  sequenceNo: number;
  poiId: number | null;
  poiName: string | null;
  itemKind: ItineraryItemKind;
  plannedArrival: string;
  plannedDeparture: string;
  stayDurationMinutes: number;
  travelDurationToNextMinutes: number | null;
  estimatedCost: number | null;
  isMandatory: boolean;
  recommendationReason: string | null;
  /** UC-10: the template sentence at create time; the AI sentence once the background explanation is saved. */
  friendlyExplanation?: string | null;
  travelDistanceToNextMeters?: number | null;
  transportModeToNext?: TransportMode | null;
  costKind?: CostKind;
}

/**
 * ADR-002 (G2): how the backend produced the schedule. Missing or null for itineraries saved before
 * provenance existed. `solverKind` is `Csp`, `CspFallback`, `Heuristic` or `MiniRouting`, and null for
 * the traveler's own order (`solverOutcome = 'manual_order'`).
 */
export interface SchedulingProvenanceDto {
  solverOutcome: string;
  solverKind: string | null;
  objectiveMode: string | null;
  /** True when the CSP explored every option; null when the CSP did not run. */
  searchCompleted: boolean | null;
  /** True when the order was changed for the time of day after the solver. */
  timeOfDayRefined: boolean;
}

export function isValidSchedulingProvenance(value: unknown): value is SchedulingProvenanceDto {
  if (!isRecord(value)) return false;
  return (
    isString(value.solverOutcome) &&
    isOptional(value.solverKind, isString) &&
    isOptional(value.objectiveMode, isString) &&
    isOptional(value.searchCompleted, isBoolean) &&
    isBoolean(value.timeOfDayRefined)
  );
}

export interface ItineraryBoundaryLegDto {
  durationMinutes: number;
  distanceMeters: number | null;
  transportMode: TransportMode;
}

export interface SchedulingResponseDto {
  schedulingRequestId: number;
  itineraryId: number;
  title: string;
  status: string;
  totalEstimatedCost: number;
  totalDurationMinutes: number;
  items: SchedulingItemDto[];
  isDemoFixture?: boolean;
  provenance?: SchedulingProvenanceDto | null;
  /** UC-10: true when the items carry template sentences and the AI sentences are written in the background. */
  explanationPending?: boolean;
  initialLeg?: ItineraryBoundaryLegDto | null;
  returnLeg?: ItineraryBoundaryLegDto | null;
  overflow?: ItineraryOverflowDto | null;
  /** UC-10 multi-day trip linkage; absent or null for single-day itineraries. */
  tripId?: number | null;
  dayNo?: number | null;
  dayCount?: number | null;
}

export interface SchedulingFormValues {
  destinationId: string;
  startDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  availableHours: number; // 1 to 12
  searchRadiusKm: number; // 1 to 50
  returnToStart: boolean;
  transportMode: TransportMode;
  restPreference: RestPreference;
  budgetVnd: number | '';
}

export const TRIPMATE_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export function getVietnamCalendarDate(now?: Date): string {
  const d = now ?? new Date();
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: TRIPMATE_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(d);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

export function getVietnamTomorrowDateString(now?: Date): string {
  const today = getVietnamCalendarDate(now);
  const [y, m, d] = today.split('-').map(Number);
  const nextDate = new Date(Date.UTC(y, m - 1, d + 1));
  const nextY = nextDate.getUTCFullYear();
  const nextM = String(nextDate.getUTCMonth() + 1).padStart(2, '0');
  const nextD = String(nextDate.getUTCDate()).padStart(2, '0');
  return `${nextY}-${nextM}-${nextD}`;
}

export function buildVietnamStartAtIso(date: string, time: string): string {
  return `${date}T${time}:00+07:00`;
}

export function isFutureVietnamStartAt(date: string, time: string, now?: Date): boolean {
  if (!date || !time) return false;
  const startInstant = new Date(buildVietnamStartAtIso(date, time)).getTime();
  const currentInstant = (now ?? new Date()).getTime();
  return !isNaN(startInstant) && startInstant > currentInstant;
}

export function getTodayDateString(now?: Date): string {
  return getVietnamCalendarDate(now);
}

export function getTomorrowDateString(now?: Date): string {
  return getVietnamTomorrowDateString(now);
}

export interface ItineraryDetailItemDto {
  itemId: number;
  sequenceNo: number;
  poiId: number | null;
  poiName: string | null;
  category: string | null;
  kind: ItineraryItemKind;
  plannedArrival: string;
  plannedDeparture: string;
  travelDurationFromPreviousMinutes: number | null;
  stayDurationMinutes: number;
  estimatedCost: number | null;
  isMandatory: boolean;
  recommendationReason: string | null;
  friendlyExplanation?: string | null;
  isUnavailable: boolean;
  latitude?: number | null;
  longitude?: number | null;
  costKind?: CostKind;
  /** Road distance of the leg into this stop; null for itineraries planned before Review 2. */
  travelDistanceFromPreviousMeters?: number | null;
  /** Mode used to reach this stop. */
  transportModeFromPrevious?: TransportMode | null;
  address?: string | null;
  isDurationCompressed?: boolean;
  isStayCustom?: boolean;
  addedByFill?: boolean;
  thumbnailUrl?: string | null;
}

export interface ItineraryOverflowDto {
  windowEndUtc: string;
  plannedReturnUtc: string | null;
  lateMinutes: number;
  unplacedPoiIds: number[];
}

export interface ItineraryLocationDto {
  latitude: number;
  longitude: number;
  address: string | null;
  name?: string | null;
}

export interface ItineraryBookedServiceDto {
  id: number;
  serviceId: number;
  poiId: number | null;
  serviceName: string;
  serviceOption: string | null;
  status: string;
  startAtUtc: string;
  endAtUtc: string | null;
  quantity: number;
  estimatedAmount: number;
  actualAmount: number | null;
}

function isBookedService(value: unknown): value is ItineraryBookedServiceDto {
  if (!isRecord(value)) return false;
  return isValidItineraryId(value.id) && typeof value.id === 'number' &&
    isValidItineraryId(value.serviceId) && typeof value.serviceId === 'number' &&
    (value.poiId === null || (typeof value.poiId === 'number' && isValidItineraryId(value.poiId))) &&
    typeof value.serviceName === 'string' && isOptional(value.serviceOption, isString) &&
    typeof value.status === 'string' && typeof value.startAtUtc === 'string' && Number.isFinite(Date.parse(value.startAtUtc)) &&
    (value.endAtUtc === null || (typeof value.endAtUtc === 'string' && Number.isFinite(Date.parse(value.endAtUtc)))) &&
    typeof value.quantity === 'number' && Number.isSafeInteger(value.quantity) && value.quantity > 0 &&
    typeof value.estimatedAmount === 'number' && Number.isFinite(value.estimatedAmount) && value.estimatedAmount >= 0 &&
    (value.actualAmount === null || (typeof value.actualAmount === 'number' && Number.isFinite(value.actualAmount) && value.actualAmount >= 0));
}

export interface ItineraryDetailDto {
  bookedServices?: ItineraryBookedServiceDto[];
  itineraryId: number;
  schedulingRequestId: number;
  title: string | null;
  version: number;
  status: string;
  validFrom: string | null;
  validTo: string | null;
  canManage: boolean;
  totalEstimatedCost: number;
  totalDurationMinutes: number;
  items: ItineraryDetailItemDto[];
  isDemoFixture?: boolean;
  /** Someone is navigating this trip on the mobile app: regenerate/adjust are locked. */
  isNavigationInProgress?: boolean;
  /** Trip default transport mode. */
  transportMode?: TransportMode | null;
  startLocation?: ItineraryLocationDto | null;
  endLocation?: ItineraryLocationDto | null;
  /** Budget per person of the scheduling request; null = no budget given (§3.1). */
  budgetVnd?: number | null;
  provenance?: SchedulingProvenanceDto | null;
  initialLeg?: ItineraryBoundaryLegDto | null;
  returnLeg?: ItineraryBoundaryLegDto | null;
  overflow?: ItineraryOverflowDto | null;
  /** UC-10 multi-day trip linkage; absent or null for single-day itineraries. */
  tripId?: number | null;
  dayNo?: number | null;
  dayCount?: number | null;
}

const isTransportMode = isOneOf(TRANSPORT_MODES);
const isCostKind = isOneOf(COST_KINDS);
/** `costKind` may be missing on older responses, but never null or an unknown value. */
const isOptionalCostKind = (value: unknown) => value === undefined || isCostKind(value);

function isLocation(v: unknown): boolean {
  if (!isRecord(v)) return false;
  return (
    isNumber(v.latitude) &&
    isNumber(v.longitude) &&
    isOptional(v.address, isString) &&
    isOptional(v.name, isString)
  );
}

function isValidBoundaryLeg(value: unknown): value is ItineraryBoundaryLegDto {
  if (!isRecord(value)) return false;
  return (
    isNumber(value.durationMinutes) &&
    value.durationMinutes >= 0 &&
    isOptional(value.distanceMeters, (d): d is number => isNumber(d) && d >= 0) &&
    isTransportMode(value.transportMode)
  );
}

function isValidOverflow(value: unknown): value is ItineraryOverflowDto {
  if (!isRecord(value)) return false;
  return (
    isString(value.windowEndUtc) &&
    (value.plannedReturnUtc === null ||
      value.plannedReturnUtc === undefined ||
      isString(value.plannedReturnUtc)) &&
    typeof value.lateMinutes === 'number' &&
    Number.isInteger(value.lateMinutes) &&
    value.lateMinutes >= 0 &&
    Array.isArray(value.unplacedPoiIds) &&
    value.unplacedPoiIds.every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
  );
}

export function isValidItineraryId(itineraryId: unknown): boolean {
  if (typeof itineraryId === 'number') {
    return Number.isSafeInteger(itineraryId) && itineraryId > 0;
  }
  if (typeof itineraryId === 'string') {
    const trimmed = itineraryId.trim();
    if (!/^\d+$/.test(trimmed)) return false;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed > 0;
  }
  return false;
}

export function isValidItineraryDetailDto(data: unknown): data is ItineraryDetailDto {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<ItineraryDetailDto>;
  if (
    typeof candidate.itineraryId !== 'number' ||
    typeof candidate.schedulingRequestId !== 'number' ||
    (candidate.title !== undefined &&
      candidate.title !== null &&
      typeof candidate.title !== 'string') ||
    typeof candidate.version !== 'number' ||
    typeof candidate.status !== 'string' ||
    (candidate.validFrom !== undefined &&
      candidate.validFrom !== null &&
      typeof candidate.validFrom !== 'string') ||
    (candidate.validTo !== undefined &&
      candidate.validTo !== null &&
      typeof candidate.validTo !== 'string') ||
    typeof candidate.canManage !== 'boolean' ||
    typeof candidate.totalEstimatedCost !== 'number' ||
    typeof candidate.totalDurationMinutes !== 'number' ||
    !Array.isArray(candidate.items)
  ) {
    return false;
  }
  if (candidate.bookedServices !== undefined && (!Array.isArray(candidate.bookedServices) || !candidate.bookedServices.every(isBookedService))) return false;
  if (candidate.isDemoFixture !== undefined && typeof candidate.isDemoFixture !== 'boolean') {
    return false;
  }
  if (
    candidate.isNavigationInProgress !== undefined &&
    typeof candidate.isNavigationInProgress !== 'boolean'
  ) {
    return false;
  }
  if (
    !isOptional(candidate.transportMode, isTransportMode) ||
    !isOptional(candidate.startLocation, isLocation) ||
    !isOptional(candidate.endLocation, isLocation) ||
    !isOptional(candidate.budgetVnd, isNumber) ||
    !isOptional(candidate.provenance, isValidSchedulingProvenance) ||
    !isOptional(candidate.initialLeg, isValidBoundaryLeg) ||
    !isOptional(candidate.returnLeg, isValidBoundaryLeg) ||
    !isOptional(candidate.overflow, isValidOverflow) ||
    !isOptional(candidate.tripId, isPositiveSafeInt) ||
    !isOptional(candidate.dayNo, isPositiveSafeInt) ||
    !isOptional(candidate.dayCount, isPositiveSafeInt)
  ) {
    return false;
  }
  for (const item of candidate.items) {
    if (!item || typeof item !== 'object') return false;
    const i = item as Partial<ItineraryDetailItemDto>;
    if (
      typeof i.itemId !== 'number' ||
      typeof i.sequenceNo !== 'number' ||
      (i.poiId !== undefined && i.poiId !== null && typeof i.poiId !== 'number') ||
      (i.poiName !== undefined && i.poiName !== null && typeof i.poiName !== 'string') ||
      (i.category !== undefined && i.category !== null && typeof i.category !== 'string') ||
      (i.kind !== 'Visit' && i.kind !== 'Rest') ||
      typeof i.plannedArrival !== 'string' ||
      typeof i.plannedDeparture !== 'string' ||
      (i.travelDurationFromPreviousMinutes !== undefined &&
        i.travelDurationFromPreviousMinutes !== null &&
        typeof i.travelDurationFromPreviousMinutes !== 'number') ||
      typeof i.stayDurationMinutes !== 'number' ||
      (i.estimatedCost !== undefined &&
        i.estimatedCost !== null &&
        typeof i.estimatedCost !== 'number') ||
      typeof i.isMandatory !== 'boolean' ||
      (i.recommendationReason !== undefined &&
        i.recommendationReason !== null &&
        typeof i.recommendationReason !== 'string') ||
      !isOptional(i.friendlyExplanation, isString) ||
      typeof i.isUnavailable !== 'boolean' ||
      !isOptional(i.latitude, isNumber) ||
      !isOptional(i.longitude, isNumber) ||
      !isOptionalCostKind(i.costKind) ||
      !isOptional(i.travelDistanceFromPreviousMeters, isNumber) ||
      !isOptional(i.transportModeFromPrevious, isTransportMode) ||
      !isOptional(i.address, isString) ||
      !isOptional(i.isDurationCompressed, isBoolean) ||
      !isOptional(i.isStayCustom, isBoolean) ||
      !isOptional(i.addedByFill, isBoolean) ||
      !isOptional(i.thumbnailUrl, isString)
    ) {
      return false;
    }
  }
  return true;
}

export function isValidSchedulingResponseDto(data: unknown): data is SchedulingResponseDto {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<SchedulingResponseDto>;
  if (
    typeof candidate.schedulingRequestId !== 'number' ||
    typeof candidate.itineraryId !== 'number' ||
    typeof candidate.title !== 'string' ||
    typeof candidate.status !== 'string' ||
    typeof candidate.totalEstimatedCost !== 'number' ||
    typeof candidate.totalDurationMinutes !== 'number' ||
    !Array.isArray(candidate.items)
  ) {
    return false;
  }
  if (candidate.isDemoFixture !== undefined && typeof candidate.isDemoFixture !== 'boolean') {
    return false;
  }
  if (!isOptional(candidate.provenance, isValidSchedulingProvenance)) {
    return false;
  }
  if (!isOptional(candidate.explanationPending, isBoolean)) {
    return false;
  }
  if (
    !isOptional(candidate.initialLeg, isValidBoundaryLeg) ||
    !isOptional(candidate.returnLeg, isValidBoundaryLeg) ||
    !isOptional(candidate.overflow, isValidOverflow) ||
    !isOptional(candidate.tripId, isPositiveSafeInt) ||
    !isOptional(candidate.dayNo, isPositiveSafeInt) ||
    !isOptional(candidate.dayCount, isPositiveSafeInt)
  ) {
    return false;
  }
  for (const item of candidate.items) {
    if (!item || typeof item !== 'object') return false;
    const i = item as Partial<SchedulingItemDto>;
    if (
      typeof i.sequenceNo !== 'number' ||
      (i.poiId !== undefined && i.poiId !== null && typeof i.poiId !== 'number') ||
      (i.poiName !== undefined && i.poiName !== null && typeof i.poiName !== 'string') ||
      (i.itemKind !== 'Visit' && i.itemKind !== 'Rest') ||
      typeof i.plannedArrival !== 'string' ||
      typeof i.plannedDeparture !== 'string' ||
      typeof i.stayDurationMinutes !== 'number' ||
      (i.travelDurationToNextMinutes !== undefined &&
        i.travelDurationToNextMinutes !== null &&
        typeof i.travelDurationToNextMinutes !== 'number') ||
      (i.estimatedCost !== undefined && i.estimatedCost !== null && typeof i.estimatedCost !== 'number') ||
      typeof i.isMandatory !== 'boolean' ||
      (i.recommendationReason !== undefined &&
        i.recommendationReason !== null &&
        typeof i.recommendationReason !== 'string') ||
      !isOptional(i.friendlyExplanation, isString) ||
      !isOptional(i.travelDistanceToNextMeters, isNumber) ||
      !isOptional(i.transportModeToNext, isTransportMode) ||
      !isOptionalCostKind(i.costKind)
    ) {
      return false;
    }
  }
  return true;
}

/** Shortest trip a Traveler can plan (minutes). */
/** The most the server accepts for a budget (9,999,999,999.99 VND); the form takes whole VND only (QA-09). */
export const MAX_BUDGET_VND = 9_999_999_999;

/** What is wrong with a budget the traveler typed, or null when it can be sent. Empty means no limit. */
export function budgetErrorOf(value: number | ''): string | null {
  if (value === '') return null;
  if (!Number.isFinite(value) || value <= 0) return 'Ngân sách dự kiến phải lớn hơn 0 VNĐ.';
  if (!Number.isInteger(value)) return 'Ngân sách dự kiến phải là số nguyên VNĐ.';
  if (value > MAX_BUDGET_VND) return 'Ngân sách dự kiến tối đa 9.999.999.999 VNĐ.';
  return null;
}

export const MIN_AVAILABLE_MINUTES = 60;

/** Longest trip: planning is single-day only, at most 16 hours. */
export const MAX_AVAILABLE_MINUTES = 16 * 60;

const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Validates the free "Thời lượng" input (hours + minutes). Returns the total in minutes,
 * or a Vietnamese error message.
 */
export function parseAvailableDuration(
  hours: string,
  minutes: string,
): { minutes: number; error: null } | { minutes: null; error: string } {
  const parse = (value: string): number | null => {
    const trimmed = value.trim();
    if (trimmed === '') return 0;
    return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
  };
  const h = parse(hours);
  const m = parse(minutes);
  if (h === null || m === null || m > 59) {
    return { minutes: null, error: 'Nhập số giờ nguyên và số phút từ 0 đến 59.' };
  }
  const total = h * 60 + m;
  if (total < MIN_AVAILABLE_MINUTES) {
    return { minutes: null, error: 'Thời lượng tối thiểu là 1 giờ.' };
  }
  if (total > MAX_AVAILABLE_MINUTES) {
    return { minutes: null, error: 'Lịch trình tối đa 16 giờ trong một ngày.' };
  }
  return { minutes: total, error: null };
}

/** Computes available trip minutes from a `startTime` → `endTime` (`HH:mm`) window, allowing overnight wrap up to 16h. */
export function calculateDurationFromRange(
  startDate: string,
  startTime: string,
  endTime: string,
):
  | { minutes: number; dayOffset: 0 | 1; endDate: string | null; error: null }
  | { minutes: null; dayOffset: null; endDate: null; error: string } {
  if (!TIME_24H_REGEX.test(startTime)) {
    return { minutes: null, dayOffset: null, endDate: null, error: 'Nhập giờ xuất phát hợp lệ (HH:mm, VD: 08:00).' };
  }
  if (!TIME_24H_REGEX.test(endTime)) {
    return { minutes: null, dayOffset: null, endDate: null, error: 'Nhập giờ kết thúc hợp lệ (HH:mm, VD: 16:00).' };
  }
  const [startH, startM] = startTime.split(':').map(Number);
  const [endH, endM] = endTime.split(':').map(Number);
  const startTotal = startH * 60 + startM;
  const endTotal = endH * 60 + endM;
  const dayOffset: 0 | 1 = endTotal > startTotal ? 0 : 1;
  const minutes = endTotal > startTotal ? endTotal - startTotal : 1440 - startTotal + endTotal;

  if (minutes < MIN_AVAILABLE_MINUTES) {
    return { minutes: null, dayOffset: null, endDate: null, error: 'Thời lượng tối thiểu là 1 giờ.' };
  }
  if (minutes > MAX_AVAILABLE_MINUTES) {
    // 08:00 → 00:30 runs past midnight and is too long; 10:00 → 09:00 is nobody's 23-hour day, the times are swapped.
    if (dayOffset === 1 && endH >= 6) {
      return { minutes: null, dayOffset: null, endDate: null, error: 'Giờ kết thúc phải sau giờ xuất phát.' };
    }
    return { minutes: null, dayOffset: null, endDate: null, error: 'Lịch trình tối đa 16 giờ trong một ngày.' };
  }
  const endDate = calculateTripEnd(startDate, startTime, minutes)?.date ?? null;
  return { minutes, dayOffset, endDate, error: null };
}

/** Shifts a valid `HH:mm` clock value forward by `deltaMinutes` modulo 24h. */
export function shiftTimeByMinutes(time: string, deltaMinutes: number): string | null {
  if (!TIME_24H_REGEX.test(time)) return null;
  const [h, m] = time.split(':').map(Number);
  const total = (((h * 60 + m + deltaMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Formats trip duration in minutes cleanly in Vietnamese, e.g. `480` → `'8 giờ'`, `195` → `'3 giờ 15 phút'`. */
export function formatTripDurationVi(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return `${h} giờ`;
  if (h === 0) return `${m} phút`;
  return `${h} giờ ${m} phút`;
}

/**
 * Planned end of a trip given its Vietnam wall-clock start ("YYYY-MM-DD", "HH:mm"): the end
 * time, its date (dd/MM) and how many calendar days after the start it falls.
 */
export function calculateTripEnd(
  startDate: string,
  startTime: string,
  availableMinutes: number,
): { time: string; date: string; dayOffset: number } | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(startTime);
  if (!dateMatch || !timeMatch) return null;
  // Wall-clock arithmetic in UTC fields: no device time zone or DST involved.
  const start = Date.UTC(
    Number(dateMatch[1]),
    Number(dateMatch[2]) - 1,
    Number(dateMatch[3]),
    Number(timeMatch[1]),
    Number(timeMatch[2]),
  );
  const end = new Date(start + availableMinutes * 60_000);
  const startDay = Date.UTC(Number(dateMatch[1]), Number(dateMatch[2]) - 1, Number(dateMatch[3]));
  const endDay = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  const pad = (value: number) => String(value).padStart(2, '0');
  return {
    time: `${pad(end.getUTCHours())}:${pad(end.getUTCMinutes())}`,
    date: `${pad(end.getUTCDate())}/${pad(end.getUTCMonth() + 1)}`,
    dayOffset: Math.round((endDay - startDay) / 86_400_000),
  };
}

/** Vietnam calendar day of an ISO instant as "YYYY-MM-DD" (for grouping stops by day). */
export function vietnamDayKey(isoString?: string): string | null {
  if (!isoString) return null;
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TRIPMATE_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/** "Thứ Sáu, 16/10" in Vietnam time. */
export function formatVietnamDayLabel(isoString?: string): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: TRIPMATE_TIME_ZONE,
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
  }).format(d);
}

export function formatVietnamTime(isoString?: string): string {
  if (!isoString) return '--:--';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '--:--';
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: TRIPMATE_TIME_ZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return '--:--';
  }
}

// ─── Review 2: stop feasibility and suggestions (§3.4, §3.5) ─────────────────────────────────

export const STOP_INFEASIBLE_REASONS = [
  'ClosedAtArrival',
  'ExceedsEndTime',
  'ExceedsBudget',
  'OutsideRadius',
  'Inactive',
  'NoOpeningHours',
] as const;

export type StopInfeasibleReason = (typeof STOP_INFEASIBLE_REASONS)[number];

export const isStopInfeasibleReason = isOneOf(STOP_INFEASIBLE_REASONS);

export const DISTANCE_SOURCES = ['Road', 'StraightLine'] as const;

/** Problem-details extensions of 422 `itinerary.stop_infeasible`. */
export interface StopInfeasibleDetails {
  poiId: number | null;
  /** null when the API sent no reason or one this client does not know. */
  reason: StopInfeasibleReason | null;
  plannedArrival: string | null;
  /** "HH:mm" */
  closesAt: string | null;
  overflowMinutes: number | null;
  overflowVnd: number | null;
}

export interface TripadvisorRatingDto {
  locationId: number;
  rating: number | null;
  reviewCount: number;
  ratingImageUrl: string | null;
  /** Kept for the contract; TripMate never links out to Tripadvisor. */
  url: string | null;
  /**
   * true = there are recent reviews to read; false = none (Tripadvisor serves only a recent pool, so a
   * place can count reviews with nothing to show); null or absent = not checked.
   */
  hasRecentReviews?: boolean | null;
}

export type SuggestionKind = 'Food' | 'Replace' | 'Fill';

export type SuggestionQuery =
  | { kind: 'Food'; afterItemId: number }
  /** `indoorOnly` (TM-234): reviewed indoor attractions of any category, the bad-weather alternative. */
  | { kind: 'Replace'; replaceItemId: number; indoorOnly?: boolean }
  | { kind: 'Fill' };

export interface ItinerarySuggestionDto {
  poiId: number;
  name: string;
  category: string | null;
  thumbnailUrl: string | null;
  address: string | null;
  costKind: CostKind;
  estimatedCost: number | null;
  distanceFromPreviousMeters: number | null;
  /** How much longer the whole trip becomes (negative when shorter). */
  detourMinutes: number | null;
  distanceSource: (typeof DISTANCE_SOURCES)[number];
  estimatedArrival: string | null;
  openAtArrival: boolean | null;
  /** "HH:mm" */
  closesAt: string | null;
  /** null = routing unavailable, fit unknown. */
  fitsItinerary: boolean | null;
  unfitReason: StopInfeasibleReason | null;
  unfitPoiId: number | null;
  overflowMinutes: number | null;
  overflowVnd: number | null;
  tripadvisor: TripadvisorRatingDto | null;
  insertIndex?: number | null;
  stayDurationMinutes?: number | null;
}

export interface ItinerarySuggestionsDto {
  itineraryId: number;
  kind: SuggestionKind;
  searchRadiusKm: number;
  items: ItinerarySuggestionDto[];
  spareMinutes?: number | null;
  /** Fill only: the traveler's pace and how many sightseeing places it allows per day (food stops excluded). */
  travelPace?: 'Relaxed' | 'Moderate' | 'Fast' | null;
  paceStopCount?: number | null;
  paceStopLimit?: number | null;
}

export function isValidTripadvisorRating(v: unknown): v is TripadvisorRatingDto {
  if (!isRecord(v)) return false;
  const t = v as Partial<TripadvisorRatingDto>;
  return (
    isNumber(t.locationId) &&
    isOptional(t.rating, isNumber) &&
    isNumber(t.reviewCount) &&
    isOptional(t.ratingImageUrl, isString) &&
    isOptional(t.url, isString) &&
    isOptional(t.hasRecentReviews, isBoolean)
  );
}

function isValidSuggestion(v: unknown): boolean {
  if (!isRecord(v)) return false;
  const s = v as Partial<ItinerarySuggestionDto>;
  return (
    isNumber(s.poiId) &&
    isString(s.name) &&
    isOptional(s.category, isString) &&
    isOptional(s.thumbnailUrl, isString) &&
    isOptional(s.address, isString) &&
    isCostKind(s.costKind) &&
    isOptional(s.estimatedCost, isNumber) &&
    isOptional(s.distanceFromPreviousMeters, isNumber) &&
    isOptional(s.detourMinutes, isNumber) &&
    isOneOf(DISTANCE_SOURCES)(s.distanceSource) &&
    isOptional(s.estimatedArrival, isString) &&
    isOptional(s.openAtArrival, isBoolean) &&
    isOptional(s.closesAt, isString) &&
    isOptional(s.fitsItinerary, isBoolean) &&
    isOptional(s.unfitReason, isStopInfeasibleReason) &&
    isOptional(s.unfitPoiId, isNumber) &&
    isOptional(s.overflowMinutes, isNumber) &&
    isOptional(s.overflowVnd, isNumber) &&
    isOptional(s.tripadvisor, isValidTripadvisorRating) &&
    isOptional(s.insertIndex, isNumber) &&
    isOptional(s.stayDurationMinutes, isNumber)
  );
}

export function isValidItinerarySuggestionsDto(v: unknown): v is ItinerarySuggestionsDto {
  if (!isRecord(v)) return false;
  const d = v as Partial<ItinerarySuggestionsDto>;
  return (
    isNumber(d.itineraryId) &&
    (d.kind === 'Food' || d.kind === 'Replace' || d.kind === 'Fill') &&
    isNumber(d.searchRadiusKm) &&
    Array.isArray(d.items) &&
    d.items.every(isValidSuggestion) &&
    isOptional(d.spareMinutes, isNumber) &&
    isOptional(d.travelPace, (pace) => pace === 'Relaxed' || pace === 'Moderate' || pace === 'Fast') &&
    isOptional(d.paceStopCount, isNumber) &&
    isOptional(d.paceStopLimit, isNumber)
  );
}

// ---------- UC-10 weather packing tips (specs/UC-10-weather-packing-tips-web-spec.md) ----------

export interface WeatherTipDto {
  code: string;
  severity: 'Info' | 'Warning';
  text: string;
}

export interface WeatherTipsSummaryDto {
  minTempC: number;
  maxTempC: number;
  maxRainProbabilityPercent: number;
  maxUvIndex: number;
}

export interface WeatherTipsDto {
  /** Local date of the plan, `yyyy-MM-dd`. */
  date: string;
  timeZoneId: string;
  forecastAtUtc: string;
  summary: WeatherTipsSummaryDto;
  tips: WeatherTipDto[];
}

function isWeatherTip(value: unknown): value is WeatherTipDto {
  return (
    isRecord(value) &&
    isString(value.code) &&
    (value.severity === 'Info' || value.severity === 'Warning') &&
    isString(value.text)
  );
}

/**
 * Reads `{ weatherTips: ... }` from GET /itineraries/{id}/weather-tips. Anything that is not a complete, correctly
 * typed forecast (including the backend's own `null`) gives `null`, so the card stays hidden instead of half-showing.
 */
export function parseWeatherTipsResponse(body: unknown): WeatherTipsDto | null {
  if (!isRecord(body) || !isRecord(body.weatherTips)) return null;
  const tips = body.weatherTips;
  const summary = tips.summary;
  if (
    !isString(tips.date) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(tips.date) ||
    !isString(tips.timeZoneId) ||
    !isString(tips.forecastAtUtc) ||
    !isRecord(summary) ||
    !isNumber(summary.minTempC) ||
    !isNumber(summary.maxTempC) ||
    !isNumber(summary.maxRainProbabilityPercent) ||
    !isNumber(summary.maxUvIndex) ||
    !Array.isArray(tips.tips) ||
    !tips.tips.every(isWeatherTip)
  ) {
    return null;
  }

  return {
    date: tips.date,
    timeZoneId: tips.timeZoneId,
    forecastAtUtc: tips.forecastAtUtc,
    summary: {
      minTempC: summary.minTempC,
      maxTempC: summary.maxTempC,
      maxRainProbabilityPercent: summary.maxRainProbabilityPercent,
      maxUvIndex: summary.maxUvIndex,
    },
    tips: tips.tips.map((tip) => ({ code: tip.code, severity: tip.severity, text: tip.text })),
  };
}

// ---------- TM-234 pre-trip readiness check (Capstone_BE specs/TM-234-spec.md §7.1) ----------

export interface PreTripRiskDto {
  /** `pre_trip.storm`, `pre_trip.poi_inactive` or `pre_trip.poi_closed`. */
  code: string;
  severity: 'Warning';
  text: string;
}

export interface PreTripStopRiskDto {
  itineraryItemId: number;
  poiId: number;
  name: string;
  risks: PreTripRiskDto[];
}

export interface PreTripCheckDto {
  itineraryId: number;
  /** Local date of the first stop, `yyyy-MM-dd`; null when nothing was checked (finished, not Active, booked tour). */
  date: string | null;
  timeZoneId: string;
  checkedAtUtc: string;
  /** False when the forecast could not be used: only closures were checked. */
  weatherAvailable: boolean;
  /** Only the stops with at least one risk. */
  stops: PreTripStopRiskDto[];
  tips: WeatherTipDto[];
}

export const PRE_TRIP_STORM_CODE = 'pre_trip.storm';

function isPreTripRisk(value: unknown): value is PreTripRiskDto {
  return isRecord(value) && isString(value.code) && value.severity === 'Warning' && isString(value.text);
}

function isPreTripStop(value: unknown): value is PreTripStopRiskDto {
  return (
    isRecord(value) &&
    isNumber(value.itineraryItemId) &&
    isNumber(value.poiId) &&
    isString(value.name) &&
    Array.isArray(value.risks) &&
    value.risks.every(isPreTripRisk)
  );
}

/** Reads GET /itineraries/{id}/pre-trip-check; anything off-contract gives `null`, which shows nothing. */
export function parsePreTripCheckResponse(body: unknown): PreTripCheckDto | null {
  if (
    !isRecord(body) ||
    !isNumber(body.itineraryId) ||
    !(body.date === null || (isString(body.date) && /^\d{4}-\d{2}-\d{2}$/.test(body.date))) ||
    !isString(body.timeZoneId) ||
    !isString(body.checkedAtUtc) ||
    !isBoolean(body.weatherAvailable) ||
    !Array.isArray(body.stops) ||
    !body.stops.every(isPreTripStop) ||
    !Array.isArray(body.tips) ||
    !body.tips.every(isWeatherTip)
  ) {
    return null;
  }

  return {
    itineraryId: body.itineraryId,
    date: body.date,
    timeZoneId: body.timeZoneId,
    checkedAtUtc: body.checkedAtUtc,
    weatherAvailable: body.weatherAvailable,
    stops: body.stops.map((stop) => ({
      itineraryItemId: stop.itineraryItemId,
      poiId: stop.poiId,
      name: stop.name,
      risks: stop.risks.map((risk) => ({ code: risk.code, severity: risk.severity, text: risk.text })),
    })),
    tips: body.tips.map((tip) => ({ code: tip.code, severity: tip.severity, text: tip.text })),
  };
}

export type PlanOptionKind =
  | 'ShorterVisits'
  | 'EndLater'
  | 'StartEarlier'
  | 'DropPlaces'
  | 'IncreaseBudget'
  | 'StartLater';

export interface BlockedPlaceDto {
  poiId: number;
  poiName: string;
  reason: string;
  closesAt: string | null;
  /** UC-10 D5: the days a place closed that day opens (0 = Sunday); null for any other reason. */
  openDays?: number[] | null;
}

export interface PlanOptionDto {
  kind: PlanOptionKind;
  startAtUtc: string;
  availableMinutes: number;
  mandatoryPoiIds: number[];
  allowShorterVisits: boolean;
  budgetVnd: number | null;
  endAtUtc: string;
  droppedPoiIds: number[];
}

export interface PlanFeasibilityDto {
  feasible: boolean;
  requiredMinutes: number | null;
  options: PlanOptionDto[];
  blockedPlaces: BlockedPlaceDto[];
}

function normalizeOptionKind(value: unknown): PlanOptionKind | null {
  if (typeof value === 'number') {
    const ordered: readonly PlanOptionKind[] = [
      'ShorterVisits',
      'EndLater',
      'StartEarlier',
      'DropPlaces',
      'IncreaseBudget',
      'StartLater',
    ];
    return ordered[value] ?? null;
  }
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  switch (normalized) {
    case 'shortervisits':
    case 'shorter_visits':
      return 'ShorterVisits';
    case 'endlater':
    case 'end_later':
      return 'EndLater';
    case 'startearlier':
    case 'start_earlier':
      return 'StartEarlier';
    case 'dropplaces':
    case 'drop_places':
      return 'DropPlaces';
    case 'increasebudget':
    case 'increase_budget':
      return 'IncreaseBudget';
    case 'startlater':
    case 'start_later':
      return 'StartLater';
    default:
      return null;
  }
}

export function parsePlanFeasibilityResponse(body: unknown): PlanFeasibilityDto | null {
  if (!isRecord(body) || !isBoolean(body.feasible)) return null;
  const blockedRaw = Array.isArray(body.blockedPlaces) ? body.blockedPlaces : [];
  const optionsRaw = Array.isArray(body.options) ? body.options : [];
  const blockedPlaces: BlockedPlaceDto[] = [];
  for (const item of blockedRaw) {
    if (!isRecord(item) || !isNumber(item.poiId)) continue;
    blockedPlaces.push({
      poiId: item.poiId,
      poiName: isString(item.poiName) ? item.poiName.trim() : '',
      reason: isString(item.reason) ? item.reason.trim() : '',
      closesAt: isString(item.closesAt) ? item.closesAt.trim() : null,
      openDays: Array.isArray(item.openDays)
        ? item.openDays.filter((day): day is number => isNumber(day) && Number.isInteger(day) && day >= 0 && day <= 6)
        : null,
    });
  }
  const options: PlanOptionDto[] = [];
  for (const opt of optionsRaw) {
    if (!isRecord(opt)) continue;
    const kind = normalizeOptionKind(opt.kind);
    if (!kind) continue;
    options.push({
      kind,
      startAtUtc: isString(opt.startAtUtc) ? opt.startAtUtc : '',
      availableMinutes: isNumber(opt.availableMinutes) ? opt.availableMinutes : 0,
      mandatoryPoiIds: Array.isArray(opt.mandatoryPoiIds) ? opt.mandatoryPoiIds.filter(isNumber) : [],
      allowShorterVisits: opt.allowShorterVisits === true,
      budgetVnd: isNumber(opt.budgetVnd) ? opt.budgetVnd : null,
      endAtUtc: isString(opt.endAtUtc) ? opt.endAtUtc : '',
      droppedPoiIds: Array.isArray(opt.droppedPoiIds) ? opt.droppedPoiIds.filter(isNumber) : [],
    });
  }
  return {
    feasible: body.feasible,
    requiredMinutes: isNumber(body.requiredMinutes) ? body.requiredMinutes : null,
    options,
    blockedPlaces,
  };
}

export function addDaysToVietnamDate(yyyyMmDd: string, days: number): string {
  const date = new Date(`${yyyyMmDd}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return getVietnamTomorrowDateString();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// ---------- UC-10 multi-day trips (2–4 days) ----------

export const MIN_TRIP_DAYS = 2;
export const MAX_TRIP_DAYS = 4;
export const MAX_MANDATORY_POIS_PER_DAY = 6;
export const MAX_TRIP_TITLE_LENGTH = 200;

export interface TripDayHoursInput {
  startTime?: string;
  endTime?: string;
}

export interface CreateTripPayload {
  title?: string | null;
  startDate: string; // YYYY-MM-DD
  days: TripDayHoursInput[];
  timeZoneId: string;
  startLatitude: number;
  startLongitude: number;
  startLocationName?: string | null;
  explorationLatitude: number;
  explorationLongitude: number;
  searchRadiusKm: number;
  endPoiId: number | null;
  lodgingPoiId: number | null;
  transportMode: TransportMode;
  budgetVnd: number | null;
  mandatoryPoiIds?: number[];
  restPreference: RestPreference;
  allowShorterVisits?: boolean;
  lunchBreak?: boolean;
}

export interface TripPlaceDto {
  poiId: number;
  name: string;
}

export interface TripDayDto {
  dayNo: number;
  date: string; // YYYY-MM-DD
  itineraryId: number;
  schedulingRequestId: number;
  status: string;
  validFrom: string | null;
  validTo: string | null;
  lateMinutes: number;
  totalEstimatedCost: number;
  stopCount: number;
}

export interface TripResponseDto {
  tripId: number;
  title: string | null;
  startDate: string; // YYYY-MM-DD
  dayCount: number;
  timeZoneId: string;
  budgetVnd: number | null;
  lodging: TripPlaceDto | null;
  days: TripDayDto[];
  unplacedPlaces: TripPlaceDto[];
}

const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isPositiveSafeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isNonNegativeSafeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isValidTripPlace(value: unknown): value is TripPlaceDto {
  return isRecord(value) && isPositiveSafeInt(value.poiId) && isString(value.name);
}

function isValidTripDay(value: unknown): value is TripDayDto {
  if (!isRecord(value)) return false;
  return (
    isPositiveSafeInt(value.dayNo) &&
    isString(value.date) &&
    ISO_DATE_ONLY_REGEX.test(value.date) &&
    isPositiveSafeInt(value.itineraryId) &&
    isPositiveSafeInt(value.schedulingRequestId) &&
    isString(value.status) &&
    isOptional(value.validFrom, isString) &&
    isOptional(value.validTo, isString) &&
    isNonNegativeSafeInt(value.lateMinutes) &&
    isNumber(value.totalEstimatedCost) &&
    isNonNegativeSafeInt(value.stopCount)
  );
}

export function isValidTripResponseDto(data: unknown): data is TripResponseDto {
  if (!isRecord(data)) return false;
  return (
    isPositiveSafeInt(data.tripId) &&
    isOptional(data.title, isString) &&
    isString(data.startDate) &&
    ISO_DATE_ONLY_REGEX.test(data.startDate) &&
    isPositiveSafeInt(data.dayCount) &&
    data.dayCount >= MIN_TRIP_DAYS &&
    data.dayCount <= MAX_TRIP_DAYS &&
    isString(data.timeZoneId) &&
    isOptional(data.budgetVnd, isNumber) &&
    isOptional(data.lodging, isValidTripPlace) &&
    Array.isArray(data.days) &&
    data.days.length > 0 &&
    data.days.every(isValidTripDay) &&
    Array.isArray(data.unplacedPlaces) &&
    data.unplacedPlaces.every(isValidTripPlace)
  );
}

/** Validates one day window of a multi-day trip: 1 to 16 hours, ending on the same calendar day. */
export function validateTripDayWindow(
  startTime: string,
  endTime: string,
): { minutes: number; error: null } | { minutes: null; error: string } {
  if (!TIME_24H_REGEX.test(startTime)) {
    return { minutes: null, error: 'Nhập giờ bắt đầu hợp lệ (HH:mm, VD: 08:00).' };
  }
  if (!TIME_24H_REGEX.test(endTime)) {
    return { minutes: null, error: 'Nhập giờ kết thúc hợp lệ (HH:mm, VD: 20:00).' };
  }
  const [startH, startM] = startTime.split(':').map(Number);
  const [endH, endM] = endTime.split(':').map(Number);
  const startTotal = startH * 60 + startM;
  const endTotal = endH * 60 + endM;
  if (endTotal <= startTotal) {
    return {
      minutes: null,
      error: 'Giờ kết thúc phải sau giờ bắt đầu trong cùng ngày.',
    };
  }
  const minutes = endTotal - startTotal;
  if (minutes < MIN_AVAILABLE_MINUTES) {
    return { minutes: null, error: 'Mỗi ngày cần tối thiểu 1 giờ.' };
  }
  if (minutes > MAX_AVAILABLE_MINUTES) {
    return { minutes: null, error: 'Mỗi ngày tối đa 16 giờ.' };
  }
  return { minutes, error: null };
}

/** Formats a `YYYY-MM-DD` start date + day count as `dd/MM – dd/MM` without local timezone drift. */
export function formatTripDateSpanFromStart(startDate: string, dayCount: number): string | null {
  if (!ISO_DATE_ONLY_REGEX.test(startDate) || !Number.isSafeInteger(dayCount) || dayCount < 1) {
    return null;
  }
  const endDate = addDaysToVietnamDate(startDate, dayCount - 1);
  if (!ISO_DATE_ONLY_REGEX.test(endDate)) return null;
  const [, sm, sd] = startDate.split('-');
  const [, em, ed] = endDate.split('-');
  return dayCount === 1 ? `${sd}/${sm}` : `${sd}/${sm} – ${ed}/${em}`;
}
