import {
  isCouponDemoAllowedInCurrentEnv,
  INITIAL_DEMO_COUPONS,
  DEMO_ELIGIBLE_TOURS,
} from '../data/operatorCouponDemoFixtures';
import {
  OPERATOR_COUPON_MESSAGES,
  type CouponActionResult,
  type CouponDto,
  type CouponStatus,
  type CouponValidationErrors,
  type CreateCouponPayload,
  type EligibleTourDto,
  type UpdateCouponPayload,
} from '../types/couponLifecycle';
import { couponVi } from '../resources/vi';
import {
  getEligibleCouponTours,
  getOperatorCoupon,
  listOperatorCoupons,
  listOperatorCouponsPaged,
  setOperatorCouponActivation,
  updateOperatorCoupon,
  type OperatorCouponRecord,
} from './couponApi';

function vietnamDate(instant: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(instant));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function mapOperatorCoupon(record: OperatorCouponRecord): CouponDto {
  const now = Date.now();
  const status: CouponStatus = record.status === 'Expired' || Date.parse(record.validToUtc) <= now ? 'Expired'
    : record.status === 'Disabled' ? 'Inactive'
      : Date.parse(record.validFromUtc) > now ? 'Scheduled' : 'Active';
  return {
    id: String(record.couponId), couponCode: record.code, name: record.name,
    operatorUserId: record.ownerOperatorUserId, discountType: record.discountType,
    discountValue: record.discountValue, maxDiscountAmount: record.maxDiscountAmount,
    minSpend: record.minOrderAmount, usageLimit: record.usageLimit,
    usageLimitPerTraveler: record.usageLimitPerUser, usageCount: record.usedCount,
    validFrom: vietnamDate(record.validFromUtc), validTo: vietnamDate(record.validToUtc),
    validFromUtc: record.validFromUtc, validToUtc: record.validToUtc,
    appliesToAllTours: false, appliedTourIds: record.applicableTourIds.map(String),
    status, createdAt: record.createdAtUtc, updatedAt: record.updatedAtUtc,
  };
}

function productionFailure<T = CouponDto>(error: unknown): CouponActionResult<T> {
  const status = error && typeof error === 'object' && 'status' in error
    ? Number((error as { status: unknown }).status) : 0;
  if (status === 401 || status === 403) return {
    status: 'UNAUTHORIZED', message: status === 401
      ? couponVi.errors.sessionExpired
      : couponVi.list.authorizationRequired,
  };
  if (status === 404) return { status: 'NOT_FOUND', message: OPERATOR_COUPON_MESSAGES.NOT_FOUND };
  if (status === 409) return { status: 'CONFLICT', message: couponVi.errors.usageConflict };
  if (status === 400 || status === 422) {
    const backendErrors = error && typeof error === 'object' && 'fieldErrors' in error
      ? (error as { fieldErrors?: Record<string, string> }).fieldErrors : undefined;
    const fieldMap: Record<string, string> = {
      Name: 'name', DiscountType: 'discountType', DiscountValue: 'discountValue',
      MaxDiscountAmount: 'maxDiscountAmount', MinOrderAmount: 'minSpend',
      UsageLimit: 'usageLimit', UsageLimitPerUser: 'usageLimitPerTraveler',
      ValidFromUtc: 'validFrom', ValidToUtc: 'validTo', ApplicableTourIds: 'appliedTourIds',
    };
    const errors = backendErrors
      ? Object.fromEntries(Object.entries(backendErrors).map(([key, value]) => [fieldMap[key] ?? key, value]))
      : undefined;
    return {
      status: 'VALIDATION_ERROR', message: couponVi.errors.reviewDetails, errors,
    };
  }
  return { status: 'SYSTEM_ERROR', message: OPERATOR_COUPON_MESSAGES.SYSTEM_ERROR };
}

function matchesActor(record: OperatorCouponRecord, actorId?: number | string): boolean {
  return hasValidActorIdentity(actorId) && String(record.ownerOperatorUserId) === String(actorId);
}

function invalidCouponResponse<T = CouponDto>(): CouponActionResult<T> {
  return { status: 'SYSTEM_ERROR', message: couponVi.errors.invalidResponse };
}

/**
 * In-memory state store for Demo fixtures during interactive testing and exploration.
 * Never used in production mode.
 */
let demoCouponsStore: CouponDto[] = [...INITIAL_DEMO_COUPONS];

/**
 * Resets the in-memory demo coupon store back to initial fixtures.
 * Useful for automated tests and isolated resets.
 */
export function resetDemoCouponsStore(): void {
  demoCouponsStore = [...INITIAL_DEMO_COUPONS];
}

/**
 * Returns today's ISO date string (YYYY-MM-DD) in the canonical Vietnam timezone (Asia/Ho_Chi_Minh, CR-07).
 */
export function getTodayDateString(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((part) => part.type === 'year')?.value ?? '1970';
  const month = parts.find((part) => part.type === 'month')?.value ?? '01';
  const day = parts.find((part) => part.type === 'day')?.value ?? '01';

  return `${year}-${month}-${day}`;
}

/**
 * Determines whether a coupon's validity period has expired relative to today (BR-22, BR-97).
 * Note: validTo === today is NOT expired (same-day / final-day coupons remain valid through today).
 */
export function isCouponExpired(
  validTo: string,
  today: string = getTodayDateString()
): boolean {
  if (!validTo) return false;
  return validTo < today;
}

/**
 * Derives the temporal display/runtime status of a coupon from its stored status and validity dates.
 */
export function deriveCouponTemporalStatus(
  coupon: Pick<CouponDto, 'status' | 'validFrom' | 'validTo'>,
  today: string = getTodayDateString()
): CouponStatus {
  if (isCouponExpired(coupon.validTo, today)) {
    return 'Expired';
  }
  if (coupon.status === 'Inactive') {
    return 'Inactive';
  }
  if (coupon.validFrom > today) {
    return 'Scheduled';
  }
  return 'Active';
}

/**
 * Verifies that an authenticated actor identity is present and non-empty.
 * Ownership-sensitive operations fail closed when actor identity is missing.
 */
function hasValidActorIdentity(
  currentUserId: number | string | undefined | null
): currentUserId is number | string {
  if (currentUserId === undefined || currentUserId === null) return false;
  if (typeof currentUserId === 'number') {
    return Number.isFinite(currentUserId) && currentUserId > 0;
  }
  return currentUserId.trim().length > 0;
}

/**
 * Returns demo tours owned by the given actor (A5).
 * Fails closed (empty array) when actor is missing/invalid.
 */
export function getDemoOwnedTours(
  currentUserId: number | string | undefined | null
): EligibleTourDto[] {
  if (!hasValidActorIdentity(currentUserId)) {
    return [];
  }
  return DEMO_ELIGIBLE_TOURS.filter(
    (tour) => String(tour.operatorUserId) === String(currentUserId)
  );
}

/**
 * Verifies that a numeric usage counter limit is a finite positive integer (Report 3 V2 §3.8.3.1, §3.8.3.2 -> MSG143).
 * Never rounds or truncates fractional inputs.
 */
function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/**
 * Verifies that a monetary / discount amount is a finite positive number (> 0).
 * Rejects NaN, +Infinity, -Infinity, zero, and negative numbers.
 */
function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * Verifies that an optional minimum-spend amount is a finite non-negative number (>= 0).
 * Rejects NaN, +Infinity, -Infinity, and negative numbers while allowing 0.
 */
function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/**
 * Validates Coupon creation payload per Report 3 §3.8.3.1 and BR-97, BR-98, BR-100, BR-102, BR-22.
 */
export function validateCreateCoupon(
  payload: CreateCouponPayload,
  options?: {
    existingCodes?: string[];
    ownedTourIds?: string[];
    today?: string;
  }
): CouponValidationErrors {
  const errors: CouponValidationErrors = {};

  // Mandatory text fields (Report 3 §3.8.3.1 -> MSG01)
  if (!payload.couponCode || payload.couponCode.trim().length === 0) {
    errors.couponCode = OPERATOR_COUPON_MESSAGES.REQUIRED_FIELD;
  }
  if (!payload.name || payload.name.trim().length === 0) {
    errors.name = OPERATOR_COUPON_MESSAGES.REQUIRED_FIELD;
  } else if (payload.name.trim().length > 120) {
    errors.name = OPERATOR_COUPON_MESSAGES.NAME_TOO_LONG;
  }
  if (!payload.discountType) {
    errors.discountType = OPERATOR_COUPON_MESSAGES.REQUIRED_FIELD;
  }

  // Numeric fields validation (MSG143)
  if (!isPositiveFiniteNumber(payload.discountValue)) {
    errors.discountValue = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
  } else if (payload.discountType === 'Percentage' && payload.discountValue > 100) {
    errors.discountValue = 'Mức giảm phần trăm không được vượt quá 100%.';
  } else if (payload.discountType === 'Percentage' && payload.discountValue < 1) {
    errors.discountValue = 'Mức giảm phần trăm phải từ 1% đến 100%.';
  } else if (
    payload.discountType === 'Flat'
    && isPositiveFiniteNumber(payload.minSpend)
    && payload.discountValue > payload.minSpend
  ) {
    errors.discountValue = 'Mức giảm cố định không được lớn hơn mức chi tối thiểu.';
  }

  if (payload.maxDiscountAmount !== undefined && payload.maxDiscountAmount !== null) {
    if (!isPositiveFiniteNumber(payload.maxDiscountAmount)) {
      errors.maxDiscountAmount = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
    }
  }

  if (payload.minSpend !== undefined && payload.minSpend !== null) {
    if (!isNonNegativeFiniteNumber(payload.minSpend)) {
      errors.minSpend = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
    }
  }

  if (!isPositiveInteger(payload.usageLimit)) {
    errors.usageLimit = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
  }

  if (payload.usageLimitPerTraveler !== undefined && payload.usageLimitPerTraveler !== null) {
    if (!isPositiveInteger(payload.usageLimitPerTraveler)) {
      errors.usageLimitPerTraveler = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
    } else if (isPositiveInteger(payload.usageLimit) && payload.usageLimitPerTraveler > payload.usageLimit) {
      errors.usageLimitPerTraveler = 'Giới hạn mỗi du khách không được lớn hơn tổng lượt dùng.';
    }
  }

  // Validity period validation (BR-22 -> MSG29): Valid From must not be later than Valid To (validFrom <= validTo)
  const today = options?.today || getTodayDateString();
  if (!payload.validFrom) {
    errors.validFrom = OPERATOR_COUPON_MESSAGES.REQUIRED_FIELD;
  }
  if (!payload.validTo) {
    errors.validTo = OPERATOR_COUPON_MESSAGES.REQUIRED_FIELD;
  }
  if (payload.validFrom && payload.validTo) {
    if (payload.validFrom > payload.validTo || payload.validTo < today) {
      errors.validTo = OPERATOR_COUPON_MESSAGES.INVALID_VALIDITY_PERIOD;
    }
  }

  // Tour scope & ownership validation (BR-98, BR-102 -> MSG126)
  // Fail closed when ownership context is missing or the operator owns zero eligible tours,
  // regardless of whether appliesToAllTours is true or specific tours are selected.
  const hasVerifiedOwnedTours =
    Array.isArray(options?.ownedTourIds) && options.ownedTourIds.length > 0;

  if (!hasVerifiedOwnedTours) {
    if (!payload.appliesToAllTours && payload.appliedTourIds && payload.appliedTourIds.length > 0) {
      errors.appliedTourIds = OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_TOUR_SCOPE;
    } else {
      errors.appliedTourIds = OPERATOR_COUPON_MESSAGES.NO_ELIGIBLE_TOURS;
    }
  } else if (!payload.appliesToAllTours) {
    if (!payload.appliedTourIds || payload.appliedTourIds.length === 0) {
      errors.appliedTourIds = 'Chọn ít nhất một gói tour hoặc áp dụng cho tất cả tour.';
    } else {
      const hasUnownedTour = payload.appliedTourIds.some(
        (id) => !options.ownedTourIds!.includes(id)
      );
      if (hasUnownedTour) {
        errors.appliedTourIds = OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_TOUR_SCOPE;
      }
    }
  }

  // Duplicate code check (BR-97 -> MSG113)
  if (
    payload.couponCode &&
    options?.existingCodes &&
    options.existingCodes.length > 0
  ) {
    const normalizedInput = payload.couponCode.trim().toUpperCase();
    const isDuplicate = options.existingCodes.some(
      (code) => code.trim().toUpperCase() === normalizedInput
    );
    if (isDuplicate) {
      errors.couponCode = OPERATOR_COUPON_MESSAGES.DUPLICATE_CODE;
    }
  }

  return errors;
}

/**
 * Validates Coupon update payload per Report 3 §3.8.3.2 and BR-99, BR-98, BR-22.
 */
export function validateUpdateCoupon(
  currentCoupon: CouponDto,
  payload: UpdateCouponPayload,
  options?: {
    ownedTourIds?: string[];
    today?: string;
    now?: Date;
  }
): CouponValidationErrors {
  if (currentCoupon.validFromUtc && currentCoupon.validToUtc) {
    const errors: CouponValidationErrors = {};
    const now = options?.now?.getTime() ?? Date.now();
    if (!payload.name.trim()) errors.name = OPERATOR_COUPON_MESSAGES.REQUIRED_FIELD;
    else if (payload.name.trim().length > 120) errors.name = OPERATOR_COUPON_MESSAGES.NAME_TOO_LONG;
    if (payload.discountType !== currentCoupon.discountType) errors.discountType = couponVi.update.couponCodeNote;
    if (!isPositiveFiniteNumber(payload.discountValue)
      || (currentCoupon.discountType === 'Percentage' && (payload.discountValue < 1 || payload.discountValue > 100))
      || (currentCoupon.discountType === 'Flat' && isPositiveFiniteNumber(payload.minSpend) && payload.discountValue > payload.minSpend)) {
      errors.discountValue = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
    }
    if (currentCoupon.discountType === 'Percentage' && !isPositiveFiniteNumber(payload.maxDiscountAmount)) {
      errors.maxDiscountAmount = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
    }
    if (payload.minSpend !== null && payload.minSpend !== undefined && !isNonNegativeFiniteNumber(payload.minSpend)) {
      errors.minSpend = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
    }
    if (payload.usageLimit !== null && (!isPositiveInteger(payload.usageLimit)
      || payload.usageLimit < currentCoupon.usageCount)) {
      errors.usageLimit = OPERATOR_COUPON_MESSAGES.USAGE_LIMIT_BELOW_USAGE_COUNT;
    }
    if (payload.usageLimitPerTraveler !== null && payload.usageLimitPerTraveler !== undefined) {
      if (!isPositiveInteger(payload.usageLimitPerTraveler)) {
        errors.usageLimitPerTraveler = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
      } else if (payload.usageLimit !== null && isPositiveInteger(payload.usageLimit) && payload.usageLimitPerTraveler > payload.usageLimit) {
        errors.usageLimitPerTraveler = 'Giới hạn mỗi du khách không được lớn hơn tổng lượt dùng.';
      }
    }
    const from = Date.parse(payload.validFrom);
    const to = Date.parse(payload.validTo);
    if (!Number.isFinite(from)) errors.validFrom = OPERATOR_COUPON_MESSAGES.INVALID_VALIDITY_PERIOD;
    if (!Number.isFinite(to) || to <= now || to <= from) errors.validTo = OPERATOR_COUPON_MESSAGES.INVALID_VALIDITY_PERIOD;
    if (Date.parse(currentCoupon.validFromUtc) <= now && from !== Date.parse(currentCoupon.validFromUtc)) {
      errors.validFrom = couponVi.errors.startLockedCannotChange;
    }
    const owned = options?.ownedTourIds ?? [];
    if (!owned.length) {
      errors.appliedTourIds = OPERATOR_COUPON_MESSAGES.NO_ELIGIBLE_TOURS;
    } else if (!payload.appliesToAllTours && !payload.appliedTourIds.length) {
      errors.appliedTourIds = couponVi.errors.selectAtLeastOneTour;
    } else if (!payload.appliesToAllTours && payload.appliedTourIds.some((id) => !owned.includes(id))) {
      errors.appliedTourIds = OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_TOUR_SCOPE;
    }
    return errors;
  }
  const errors: CouponValidationErrors = {};

  // Mandatory fields (Report 3 §3.8.3.2 -> MSG01)
  if (!payload.name || payload.name.trim().length === 0) {
    errors.name = OPERATOR_COUPON_MESSAGES.REQUIRED_FIELD;
  } else if (payload.name.trim().length > 120) {
    errors.name = OPERATOR_COUPON_MESSAGES.NAME_TOO_LONG;
  }

  // Numeric fields validation (MSG143)
  const discountType = payload.discountType || currentCoupon.discountType;
  if (!isPositiveFiniteNumber(payload.discountValue)) {
    errors.discountValue = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
  } else if (discountType === 'Percentage' && payload.discountValue > 100) {
    errors.discountValue = couponVi.errors.invalidPercentage;
  } else if (discountType === 'Percentage' && payload.discountValue < 1) {
    errors.discountValue = 'Mức giảm phần trăm phải từ 1% đến 100%.';
  } else if (
    discountType === 'Flat'
    && isPositiveFiniteNumber(payload.minSpend)
    && payload.discountValue > payload.minSpend
  ) {
    errors.discountValue = 'Mức giảm cố định không được lớn hơn mức chi tối thiểu.';
  }

  if (payload.maxDiscountAmount !== undefined && payload.maxDiscountAmount !== null) {
    if (!isPositiveFiniteNumber(payload.maxDiscountAmount)) {
      errors.maxDiscountAmount = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
    }
  }

  if (payload.minSpend !== undefined && payload.minSpend !== null) {
    if (!isNonNegativeFiniteNumber(payload.minSpend)) {
      errors.minSpend = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
    }
  }

  // BR-99: Usage Limit must be a positive integer and not reduced below recorded Usage Count (MSG143)
  if (payload.usageLimit !== null && !isPositiveInteger(payload.usageLimit)) {
    errors.usageLimit = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
  } else if (payload.usageLimit !== null && payload.usageLimit < currentCoupon.usageCount) {
    errors.usageLimit = OPERATOR_COUPON_MESSAGES.USAGE_LIMIT_BELOW_USAGE_COUNT;
  }

  if (payload.usageLimitPerTraveler !== undefined && payload.usageLimitPerTraveler !== null) {
    if (!isPositiveInteger(payload.usageLimitPerTraveler)) {
      errors.usageLimitPerTraveler = OPERATOR_COUPON_MESSAGES.INVALID_NUMERIC;
    } else if (payload.usageLimit !== null && isPositiveInteger(payload.usageLimit) && payload.usageLimitPerTraveler > payload.usageLimit) {
      errors.usageLimitPerTraveler = 'Giới hạn mỗi du khách không được lớn hơn tổng lượt dùng.';
    }
  }

  // Validity period validation (BR-22 -> MSG29): Valid From must not be later than Valid To (validFrom <= validTo)
  const today = options?.today || getTodayDateString();
  if (!payload.validFrom) {
    errors.validFrom = OPERATOR_COUPON_MESSAGES.REQUIRED_FIELD;
  }
  if (!payload.validTo) {
    errors.validTo = OPERATOR_COUPON_MESSAGES.REQUIRED_FIELD;
  }
  if (payload.validFrom && payload.validTo) {
    if (payload.validFrom > payload.validTo || payload.validTo < today) {
      errors.validTo = OPERATOR_COUPON_MESSAGES.INVALID_VALIDITY_PERIOD;
    }
  }

  // Tour scope & ownership validation (BR-98, BR-102 -> MSG126)
  // Fail closed when ownership context is missing or the operator owns zero eligible tours,
  // regardless of whether appliesToAllTours is true or specific tours are selected.
  const hasVerifiedOwnedTours =
    Array.isArray(options?.ownedTourIds) && options.ownedTourIds.length > 0;

  if (!hasVerifiedOwnedTours) {
    if (!payload.appliesToAllTours && payload.appliedTourIds && payload.appliedTourIds.length > 0) {
      errors.appliedTourIds = OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_TOUR_SCOPE;
    } else {
      errors.appliedTourIds = OPERATOR_COUPON_MESSAGES.NO_ELIGIBLE_TOURS;
    }
  } else if (!payload.appliesToAllTours) {
    if (!payload.appliedTourIds || payload.appliedTourIds.length === 0) {
      errors.appliedTourIds = 'Chọn ít nhất một gói tour hoặc áp dụng cho tất cả tour.';
    } else {
      const hasUnownedTour = payload.appliedTourIds.some(
        (id) => !options.ownedTourIds!.includes(id)
      );
      if (hasUnownedTour) {
        errors.appliedTourIds = OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_TOUR_SCOPE;
      }
    }
  }

  return errors;
}

export interface OperatorCouponPageDto {
  items: CouponDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  tabCounts: {
    ALL: number;
    Active: number;
    Scheduled: number;
    Inactive: number;
    Expired: number;
  };
  totalRedemptions: number;
}

/**
 * Retrieves a server-paginated page of the authenticated operator's coupons with global tab counts.
 */
export async function getOperatorCouponsPage(options?: {
  allowDemo?: boolean;
  currentUserId?: number | string;
  status?: 'ALL' | CouponStatus;
  search?: string;
  page?: number;
  pageSize?: number;
  signal?: AbortSignal;
}): Promise<CouponActionResult<OperatorCouponPageDto>> {
  const page = Math.max(1, options?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options?.pageSize ?? 20));
  const statusFilter = options?.status ?? 'ALL';
  const search = options?.search?.trim() ?? '';
  const allowDemo = Boolean(options?.allowDemo) && isCouponDemoAllowedInCurrentEnv();

  if (allowDemo) {
    if (!hasValidActorIdentity(options?.currentUserId)) {
      return { status: 'UNAUTHORIZED', message: OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_OWNER, isDemo: true };
    }
    const owned = demoCouponsStore.filter((c) => String(c.operatorUserId) === String(options.currentUserId));
    const tabCounts = {
      ALL: owned.length,
      Active: owned.filter((c) => c.status === 'Active').length,
      Scheduled: owned.filter((c) => c.status === 'Scheduled').length,
      Inactive: owned.filter((c) => c.status === 'Inactive').length,
      Expired: owned.filter((c) => c.status === 'Expired').length,
    };
    const totalRedemptions = owned.reduce((sum, c) => sum + (c.usageCount || 0), 0);
    const query = search.toLowerCase();
    const filtered = owned.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (query && !`${c.couponCode} ${c.name}`.toLowerCase().includes(query)) return false;
      return true;
    });
    const totalCount = filtered.length;
    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / pageSize);
    const start = (page - 1) * pageSize;
    return {
      status: 'SUCCESS',
      data: {
        items: filtered.slice(start, start + pageSize),
        page,
        pageSize,
        totalCount,
        totalPages,
        tabCounts,
        totalRedemptions,
      },
      isDemo: true,
    };
  }

  if (!hasValidActorIdentity(options?.currentUserId)) {
    return { status: 'UNAUTHORIZED', message: OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_OWNER };
  }

  try {
    const response = await listOperatorCouponsPaged({
      status: statusFilter === 'ALL' ? undefined : statusFilter,
      search: search || undefined,
      page,
      pageSize,
      signal: options?.signal,
    });
    if (!response.items.every((record) => matchesActor(record, options?.currentUserId))) {
      return invalidCouponResponse<OperatorCouponPageDto>();
    }
    return {
      status: 'SUCCESS',
      data: {
        items: response.items.map(mapOperatorCoupon),
        page: response.page,
        pageSize: response.pageSize,
        totalCount: response.totalCount,
        totalPages: response.totalPages,
        tabCounts: {
          ALL: response.tabCounts.all,
          Active: response.tabCounts.active,
          Scheduled: response.tabCounts.scheduled,
          Inactive: response.tabCounts.inactive,
          Expired: response.tabCounts.expired,
        },
        totalRedemptions: response.totalRedemptions,
      },
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return productionFailure<OperatorCouponPageDto>(error);
  }
}

/**
 * Retrieves the authenticated operator's coupons from the backend.
 */
export async function getOperatorCoupons(options?: {
  allowDemo?: boolean;
  currentUserId?: number | string;
}): Promise<CouponActionResult<CouponDto[]>> {
  const allowDemo = Boolean(options?.allowDemo) && isCouponDemoAllowedInCurrentEnv();
  if (allowDemo) {
    if (!hasValidActorIdentity(options?.currentUserId)) {
      return { status: 'UNAUTHORIZED', message: OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_OWNER, data: [], isDemo: true };
    }
    const owned = demoCouponsStore.filter((c) => String(c.operatorUserId) === String(options.currentUserId));
    return { status: 'SUCCESS', data: owned, isDemo: true };
  }
  if (!hasValidActorIdentity(options?.currentUserId)) {
    return { status: 'UNAUTHORIZED', message: OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_OWNER, data: [] };
  }

  try {
    const records = await listOperatorCoupons();
    if (!records.every((record) => matchesActor(record, options?.currentUserId))) {
      return { ...invalidCouponResponse(), data: [] };
    }
    return { status: 'SUCCESS', data: records.map(mapOperatorCoupon) };
  } catch (error) {
    return { ...productionFailure(error), data: [] };
  }
}

/**
 * Retrieves eligible owned tour packages for scope selection (UC-38 & UC-39).
 * In demo mode: returns only tours owned by the authenticated currentUserId (A6).
 */
export async function getEligibleTours(options?: {
  allowDemo?: boolean;
  currentUserId?: number | string;
}): Promise<CouponActionResult<EligibleTourDto[]>> {
  const allowDemo = Boolean(options?.allowDemo) && isCouponDemoAllowedInCurrentEnv();

  if (allowDemo) {
    if (!hasValidActorIdentity(options?.currentUserId)) {
      return {
        status: 'UNAUTHORIZED',
        message: OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_OWNER,
        data: [],
        isDemo: true,
      };
    }

    const ownedTours = getDemoOwnedTours(options.currentUserId);
    return {
      status: 'SUCCESS',
      data: ownedTours,
      isDemo: true,
    };
  }

  if (!hasValidActorIdentity(options?.currentUserId)) {
    return { status: 'UNAUTHORIZED', message: OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_OWNER, data: [], isDemo: false };
  }

  try {
    const tours = await getEligibleCouponTours();
    return {
      status: 'SUCCESS', data: tours.map((tour): EligibleTourDto => ({
        id: String(tour.id), tourCode: String(tour.id), title: tour.title,
        destination: tour.destination ?? undefined, basePrice: tour.basePrice,
        status: 'Published', operatorUserId: options?.currentUserId ?? 0,
      })), isDemo: false,
    };
  } catch (error) {
    return { ...productionFailure(error), data: [], isDemo: false };
  }
}

/**
 * Retrieves a single coupon by ID or Coupon Code.
 * Enforces ownership (BR-102) using authenticated currentUserId; fails closed if actor is missing.
 */
export async function getOperatorCouponById(
  id: string,
  options?: {
    currentUserId?: number | string;
  }
): Promise<CouponActionResult<CouponDto>> {
  if (!hasValidActorIdentity(options?.currentUserId)) {
    return { status: 'UNAUTHORIZED', message: OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_OWNER };
  }

  try {
    const record = await getOperatorCoupon(id);
    if (String(record.couponId) !== id || !matchesActor(record, options?.currentUserId)) {
      return invalidCouponResponse();
    }
    return { status: 'SUCCESS', data: mapOperatorCoupon(record) };
  } catch (error) {
    return productionFailure(error);
  }
}

/**
 * UC-38: Create Coupon
 * Requires authenticated currentUserId in Demo mode (never falls back to 101).
 */
export async function createCoupon(
  payload: CreateCouponPayload,
  options?: {
    allowDemo?: boolean;
    currentUserId?: number | string;
    today?: string;
  }
): Promise<CouponActionResult<CouponDto>> {
  const allowDemo = Boolean(options?.allowDemo) && isCouponDemoAllowedInCurrentEnv();

  if (allowDemo) {
    if (!hasValidActorIdentity(options?.currentUserId)) {
      return {
        status: 'UNAUTHORIZED',
        message: OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_OWNER,
        isDemo: true,
      };
    }

    const existingCodes = demoCouponsStore.map((c) => c.couponCode);
    const ownedTours = getDemoOwnedTours(options.currentUserId);
    const ownedTourIds = ownedTours.map((t) => t.id);
    const today = options?.today || getTodayDateString();

    const errors = validateCreateCoupon(payload, { existingCodes, ownedTourIds, today });
    if (Object.keys(errors).length > 0) {
      return {
        status: 'VALIDATION_ERROR',
        errors,
        message: OPERATOR_COUPON_MESSAGES.REQUIRED_SUMMARY,
        isDemo: true,
      };
    }

    const initialStatus = deriveCouponTemporalStatus(
      {
        status: 'Active',
        validFrom: payload.validFrom,
        validTo: payload.validTo,
      },
      today
    );
    const cleanCode = payload.couponCode.trim().toUpperCase();
    const newId = `cp-${cleanCode.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now().toString(36)}`;

    const newCoupon: CouponDto = {
      id: newId,
      couponCode: cleanCode,
      name: payload.name.trim(),
      operatorUserId: options.currentUserId,
      discountType: payload.discountType,
      discountValue: Number(payload.discountValue),
      maxDiscountAmount:
        payload.maxDiscountAmount !== undefined && payload.maxDiscountAmount !== null
          ? Number(payload.maxDiscountAmount)
          : null,
      minSpend:
        payload.minSpend !== undefined && payload.minSpend !== null
          ? Number(payload.minSpend)
          : null,
      usageLimit: Number(payload.usageLimit),
      usageLimitPerTraveler:
        payload.usageLimitPerTraveler !== undefined && payload.usageLimitPerTraveler !== null
          ? Number(payload.usageLimitPerTraveler)
          : null,
      validFrom: payload.validFrom,
      validTo: payload.validTo,
      appliesToAllTours: payload.appliesToAllTours,
      appliedTourIds: payload.appliesToAllTours ? [] : payload.appliedTourIds,
      usageCount: 0,
      status: initialStatus,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isDemo: true,
    };

    demoCouponsStore = [newCoupon, ...demoCouponsStore];

    return {
      status: 'SUCCESS',
      data: newCoupon,
      message: OPERATOR_COUPON_MESSAGES.CREATE_SUCCESS,
      isDemo: true,
    };
  }

  return {
    status: 'PENDING_BE_INTEGRATION',
    message: OPERATOR_COUPON_MESSAGES.PENDING_BE_INTEGRATION,
    isDemo: false,
  };
}

/**
 * UC-39: Update Coupon
 * Note: Coupon code is read-only / immutable (BR-97).
 * Enforces ownership (BR-102) using authenticated currentUserId; fails closed if actor is missing.
 */
export async function updateCoupon(
  id: string,
  payload: UpdateCouponPayload,
  options?: {
    currentUserId?: number | string;
    eligibleTourIds?: string[];
  }
): Promise<CouponActionResult<CouponDto>> {
  if (!hasValidActorIdentity(options?.currentUserId)) {
    return { status: 'UNAUTHORIZED', message: OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_OWNER };
  }

  const ids = payload.appliesToAllTours ? options?.eligibleTourIds : payload.appliedTourIds;
  const tourIds = ids?.map(Number);
  if (!tourIds?.length || !tourIds.every((tourId) => Number.isSafeInteger(tourId) && tourId > 0)
    || !payload.discountType || !/Z$|[+-]\d\d:\d\d$/.test(payload.validFrom)
    || !/Z$|[+-]\d\d:\d\d$/.test(payload.validTo)) {
    return { status: 'VALIDATION_ERROR', message: 'Vui lòng kiểm tra thời gian hiệu lực và các tour đã chọn.' };
  }
  try {
    const saved = await updateOperatorCoupon(id, {
      name: payload.name.trim(), discountType: payload.discountType,
      discountValue: payload.discountValue,
      maxDiscountAmount: payload.discountType === 'Percentage' ? payload.maxDiscountAmount ?? null : null,
      minOrderAmount: payload.minSpend ?? 0,
      usageLimit: payload.usageLimit,
      usageLimitPerUser: payload.usageLimitPerTraveler ?? null,
      validFromUtc: payload.validFrom, validToUtc: payload.validTo,
      applicableTourIds: tourIds,
    });
    if (String(saved.couponId) !== id || !matchesActor(saved, options?.currentUserId)) return invalidCouponResponse();
    return { status: 'SUCCESS', data: mapOperatorCoupon(saved), message: OPERATOR_COUPON_MESSAGES.UPDATE_SUCCESS };
  } catch (error) {
    return productionFailure(error);
  }
}

/**
 * UC-39 Alternative Flow: Deactivate Coupon
 * Sets status to Inactive.
 * BR-100: Discounts already applied to previous bookings remain unchanged.
 */
export async function deactivateCoupon(
  id: string,
  options?: {
    currentUserId?: number | string;
  }
): Promise<CouponActionResult<CouponDto>> {
  if (!hasValidActorIdentity(options?.currentUserId)) {
    return { status: 'UNAUTHORIZED', message: OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_OWNER };
  }

  try {
    const saved = await setOperatorCouponActivation(id, false);
    if (String(saved.couponId) !== id || !matchesActor(saved, options?.currentUserId)) return invalidCouponResponse();
    return {
      status: 'SUCCESS', data: mapOperatorCoupon(saved),
      message: OPERATOR_COUPON_MESSAGES.DEACTIVATE_SUCCESS,
    };
  } catch (error) {
    return productionFailure(error);
  }
}

/**
 * Activate Coupon (reactivate an inactive coupon).
 * Enforces BR-97 / BR-22: Expired coupons (validTo < today) cannot be reactivated.
 */
export async function activateCoupon(
  id: string,
  options?: {
    currentUserId?: number | string;
  }
): Promise<CouponActionResult<CouponDto>> {
  if (!hasValidActorIdentity(options?.currentUserId)) {
    return { status: 'UNAUTHORIZED', message: OPERATOR_COUPON_MESSAGES.UNAUTHORIZED_OWNER };
  }

  try {
    const saved = await setOperatorCouponActivation(id, true);
    if (String(saved.couponId) !== id || !matchesActor(saved, options?.currentUserId)) return invalidCouponResponse();
    return {
      status: 'SUCCESS', data: mapOperatorCoupon(saved),
      message: OPERATOR_COUPON_MESSAGES.ACTIVATE_SUCCESS,
    };
  } catch (error) {
    return productionFailure(error);
  }
}
