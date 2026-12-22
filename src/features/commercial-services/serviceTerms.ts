import type { ServicePaymentPolicy } from './commercialServiceApi';

/**
 * TM-253 service terms (Backend spec `TM-253-service-terms-and-deadlines-spec.md`). These mirror server rules so the
 * form can explain them before sending; the server stays authoritative and rejects anything else.
 */

/** A request must start at least this long after it is sent (`ServiceBooking.MinimumRequestLead`). */
export const MINIMUM_REQUEST_LEAD_MS = 60 * 60_000;
/** The provider answers at the latest this long before the start (`ServiceBooking.ResponseLeadBeforeStart`). */
export const RESPONSE_LEAD_BEFORE_START_MS = 30 * 60_000;
const RESPONSE_WINDOW_MS = 24 * 60 * 60_000;

export type ServiceCancellationRule = 'Tiered48h24h' | 'FreeBeforeStart';

/** min(sent + 24 h, start − 30 min): the deadline a request sent now would get. */
export function responseDeadlineFor(startsAt: string, nowMs: number = Date.now()): Date {
  return new Date(Math.min(nowMs + RESPONSE_WINDOW_MS, Date.parse(startsAt) - RESPONSE_LEAD_BEFORE_START_MS));
}

export function isRequestableStart(startsAt: string, nowMs: number = Date.now()): boolean {
  return Date.parse(startsAt) - nowMs >= MINIMUM_REQUEST_LEAD_MS;
}

/** Prepaid services follow the refund tiers; nothing is paid online for a pay-at-venue booking. */
export function cancellationRuleFor(paymentPolicy?: ServicePaymentPolicy | null): ServiceCancellationRule {
  return paymentPolicy === 'Full' || paymentPolicy === 'Deposit' ? 'Tiered48h24h' : 'FreeBeforeStart';
}

export const CANCELLATION_RULE_LINES: Record<ServiceCancellationRule, string[]> = {
  Tiered48h24h: [
    'Hủy từ 48 giờ trở lên trước giờ bắt đầu: hoàn 100% số tiền đã thanh toán.',
    'Hủy từ 24 đến dưới 48 giờ trước giờ bắt đầu: hoàn 50%.',
    'Hủy dưới 24 giờ trước giờ bắt đầu: không hoàn tiền.',
    'Đối tác hủy: hoàn 100%. Không hủy được khi đã bắt đầu sử dụng hoặc đang có tranh chấp.',
  ],
  FreeBeforeStart: [
    'Hủy miễn phí trước giờ bắt đầu, vì bạn chưa thanh toán trực tuyến.',
    'Nếu không đến, đối tác ghi nhận khách không đến; bạn có thể phản đối qua TripMate.',
  ],
};
