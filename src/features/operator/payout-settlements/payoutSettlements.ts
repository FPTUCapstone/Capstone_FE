// Mirrors the backend's PayoutSettlementListItemDto/PayoutSettlementsResponseDto — the same
// shape the admin side's `src/features/admin/payout-settlements/payoutSettlements.ts` parses.
// Duplicated rather than imported: this repo's admin and operator feature slices do not import
// each other (same reason each keeps its own small format/error-code module instead of a shared
// one — see the DAILY-PAYOUT-TRANSFER FE spec's Behaviour rules).
// 'Awaiting Window' (BR-141): a paid booking is held 24h after payment confirmation before it
// is eligible for any run. No PayoutSettlement row exists for it yet — the backend synthesizes
// this status for UC-72. This operator history endpoint (PD-13) does not emit it itself, but
// shares the admin side's DTO shape, so the parser below still has to accept a null
// settlementId/runDate. 'Resolved' (v2, backend spec v7) replaces the old 'Carried Over' status.
export const PAYOUT_SETTLEMENT_STATUSES = [
  'Awaiting Window',
  'Scheduled',
  'Processing',
  'Settled',
  'SettlementFailed',
  'Resolved',
] as const;
// v2 (backend spec v7, BR-142/BR-177): Advance/Final replace the old 'Main'/'Retained' kinds.
export const PAYOUT_SETTLEMENT_KINDS = ['Advance', 'Final'] as const;

export type PayoutSettlementStatus = (typeof PAYOUT_SETTLEMENT_STATUSES)[number];
export type PayoutSettlementKind = (typeof PAYOUT_SETTLEMENT_KINDS)[number];

export type PayoutSettlementListItem = {
  settlementId: number | null;
  bookingId: number;
  bookingCode?: string | null;
  tourOperatorUserId: number;
  runDate: string | null;
  kind: PayoutSettlementKind;
  payoutAmount: number;
  status: PayoutSettlementStatus;
  transferReference: string | null;
};

export type PayoutSettlementsResponse = {
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  items: PayoutSettlementListItem[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isSafeInteger = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value);
const isNonNegativeInteger = (value: unknown): value is number => isSafeInteger(value) && value >= 0;
const isMoney = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isNullableString = (value: unknown): value is string | null => value === null || typeof value === 'string';
const isOptionalNullableString = (value: unknown): value is string | null | undefined =>
  value === undefined || value === null || typeof value === 'string';
const isRunDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isNullableSafeInteger = (value: unknown): value is number | null => value === null || isSafeInteger(value);
const isNullableRunDate = (value: unknown): value is string | null => value === null || isRunDate(value);

export function parsePayoutSettlementListItem(value: unknown): PayoutSettlementListItem {
  if (
    !isRecord(value) ||
    !isNullableSafeInteger(value.settlementId) ||
    !isSafeInteger(value.bookingId) ||
    !isOptionalNullableString(value.bookingCode) ||
    !isSafeInteger(value.tourOperatorUserId) ||
    !isNullableRunDate(value.runDate) ||
    !PAYOUT_SETTLEMENT_KINDS.includes(value.kind as PayoutSettlementKind) ||
    !isMoney(value.payoutAmount) ||
    !PAYOUT_SETTLEMENT_STATUSES.includes(value.status as PayoutSettlementStatus) ||
    !isNullableString(value.transferReference)
  ) {
    throw new Error('Invalid payout settlement item.');
  }
  return value as PayoutSettlementListItem;
}

export function parsePayoutSettlementsResponse(value: unknown): PayoutSettlementsResponse {
  if (
    !isRecord(value) ||
    !isSafeInteger(value.pageNumber) ||
    !isSafeInteger(value.pageSize) ||
    !isNonNegativeInteger(value.totalCount) ||
    !Array.isArray(value.items)
  ) {
    throw new Error('Invalid payout settlements response.');
  }
  return {
    pageNumber: value.pageNumber,
    pageSize: value.pageSize,
    totalCount: value.totalCount,
    items: value.items.map(parsePayoutSettlementListItem),
  };
}

export const formatVnd = (value: number): string =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);

/** RunDate is a calendar date (no time-of-day), so this formats it as-is rather than converting
 * a timezone, which would risk shifting it to a different day. */
export function formatRunDate(value: string): string {
  return new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }).format(
    new Date(`${value}T00:00:00Z`),
  );
}

export const PAYOUT_STATUS_LABELS: Readonly<Record<PayoutSettlementStatus, string>> = {
  'Awaiting Window': 'Đang chờ hết thời gian giữ',
  Scheduled: 'Đã lên lịch',
  Processing: 'Đang xử lý',
  Settled: 'Đã chi trả',
  SettlementFailed: 'Chi trả thất bại',
  Resolved: 'Đã xử lý',
};
export const PAYOUT_KIND_LABELS: Readonly<Record<PayoutSettlementKind, string>> = {
  Advance: 'Tạm ứng',
  Final: 'Quyết toán',
};
