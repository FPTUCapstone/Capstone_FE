/**
 * UC-38: Create Coupon
 * UC-39: Update Coupon
 * Supporting Workspace: Promotional Coupons List
 *
 * Canonical SRS Reference: Report 3 §3.8.3.1, §3.8.3.2.
 * Business Rules: BR-22, BR-97, BR-98, BR-99, BR-100, BR-102.
 * Messages: MSG01, MSG29, MSG112, MSG113, MSG114, MSG126, MSG127, MSG143.
 */

import { couponVi } from '../resources/vi';

export type CouponStatus = 'Active' | 'Scheduled' | 'Inactive' | 'Expired';

export type DiscountType = 'Percentage' | 'Flat';

export interface EligibleTourDto {
  id: string;
  tourCode: string;
  title: string;
  destination?: string;
  basePrice: number;
  status: string;
  operatorUserId: number | string;
}

export interface CouponDto {
  id: string;
  couponCode: string;
  name: string;
  operatorUserId: number | string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount?: number | null;
  minSpend?: number | null;
  usageLimit: number | null;
  usageLimitPerTraveler?: number | null;
  validFrom: string; // YYYY-MM-DD
  validTo: string; // YYYY-MM-DD
  validFromUtc?: string;
  validToUtc?: string;
  appliesToAllTours: boolean;
  appliedTourIds: string[];
  appliedTours?: EligibleTourDto[];
  usageCount: number;
  status: CouponStatus;
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
}

export interface CreateCouponPayload {
  couponCode: string;
  name: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount?: number | null;
  minSpend?: number | null;
  usageLimit: number;
  usageLimitPerTraveler?: number | null;
  validFrom: string;
  validTo: string;
  appliesToAllTours: boolean;
  appliedTourIds: string[];
}

export interface UpdateCouponPayload {
  name: string;
  discountType?: DiscountType;
  discountValue: number;
  maxDiscountAmount?: number | null;
  minSpend?: number | null;
  usageLimit: number | null;
  usageLimitPerTraveler?: number | null;
  validFrom: string;
  validTo: string;
  appliesToAllTours: boolean;
  appliedTourIds: string[];
  status?: CouponStatus;
}

export type CouponValidationErrors = Record<string, string | undefined>;

export type CouponActionStatus =
  | 'SUCCESS'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'PENDING_BE_INTEGRATION'
  | 'SYSTEM_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT';

export interface CouponActionResult<T = CouponDto> {
  status: CouponActionStatus;
  data?: T;
  message?: string;
  errors?: CouponValidationErrors;
  isDemo?: boolean;
}

export const OPERATOR_COUPON_DEFAULT_PAGE_SIZE = 20;

export const OPERATOR_COUPON_MESSAGES = {
  REQUIRED_FIELD: couponVi.errors.requiredField,
  NAME_TOO_LONG: couponVi.errors.nameTooLong,
  REQUIRED_SUMMARY: couponVi.errors.requiredSummary,
  DUPLICATE_CODE: couponVi.errors.duplicateCode,
  INVALID_NUMERIC: couponVi.errors.invalidNumeric,
  USAGE_LIMIT_BELOW_USAGE_COUNT: couponVi.errors.usageLimitBelowCount,
  INVALID_VALIDITY_PERIOD: couponVi.errors.invalidValidityPeriod,
  EXPIRED_REACTIVATION_BLOCKED: couponVi.errors.expiredReactivationBlocked,
  UNAUTHORIZED_TOUR_SCOPE: couponVi.errors.unauthorizedTourScope,
  NO_ELIGIBLE_TOURS: couponVi.errors.noEligibleTours,
  UNAUTHORIZED_OWNER: couponVi.errors.unauthorizedOwner,
  CREATE_SUCCESS: couponVi.create.notices.success,
  UPDATE_SUCCESS: couponVi.update.notices.success,
  DEACTIVATE_SUCCESS: couponVi.update.notices.statusSuccess,
  ACTIVATE_SUCCESS: couponVi.update.notices.statusSuccess,
  SYSTEM_ERROR: couponVi.errors.systemError,
  PENDING_BE_INTEGRATION: couponVi.errors.pendingBe,
  NOT_FOUND: couponVi.errors.notFound,
} as const;
