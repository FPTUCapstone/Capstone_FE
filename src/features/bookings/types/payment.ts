import type { BookingPaymentPlan, PaymentInstallmentType } from './booking';

export type PaymentProvider = 'PayOS' | 'Mock';

export type PaymentTransactionStatus =
  | 'Pending'
  | 'Success'
  | 'Cancelled'
  | 'Expired'
  | 'Failed';

export interface CreatePaymentResponseDto {
  paymentId: number;
  bookingId: number | string;
  gateway?: PaymentProvider;
  /** Present for PayOS and retained for compatibility with existing checkout views. */
  orderCode?: number;
  /** The Backend owns payment-link lifetime. */
  paymentLinkExpiresAtUtc?: string | null;
  /** The existing UC-27 booking hold deadline. */
  bookingPaymentExpiresAtUtc?: string | null;
  /** @deprecated use paymentLinkExpiresAtUtc. */
  expiresAt?: string;
  amount: number;
  currency: string;
  checkoutUrl: string;
  status: PaymentTransactionStatus;
  installmentType?: PaymentInstallmentType;
  balanceDueAtUtc?: string | null;
}

export interface BookingPaymentStatusDto {
  bookingId: number | string;
  /** Display fallback until a booking-detail read is introduced. */
  bookingCode?: string;
  bookingStatus:
    | 'PendingPayment'
    | 'DepositPaid'
    | 'Confirmed'
    | 'Cancelled'
    | 'Completed'
    | 'Expired'
    | 'Interrupted';
  paymentStatus:
    | 'Unpaid'
    | 'Pending'
    | 'DepositPaid'
    | 'Paid'
    | 'DepositForfeited'
    | 'Failed'
    | 'Refunded'
    | 'PartiallyRefunded';
  paymentId?: number | null;
  gateway?: PaymentProvider | null;
  transactionStatus?: PaymentTransactionStatus | null;
  amount?: number;
  currency?: string;
  checkoutUrl?: string | null;
  paymentLinkExpiresAtUtc?: string | null;
  bookingPaymentExpiresAtUtc?: string | null;
  /** @deprecated use bookingPaymentExpiresAtUtc. Retained for existing result UI. */
  paymentExpiresAt?: string | null;
  paymentPlan?: BookingPaymentPlan;
  installmentType?: PaymentInstallmentType | null;
  depositAmount?: number | null;
  balanceAmount?: number;
  paidAmount?: number;
  remainingAmount?: number;
  balanceDueAtUtc?: string | null;
  canPayBalance?: boolean;
  serverNowUtc?: string | null;
  /** Compatibility view derived by the browser client from the canonical response. */
  activePayment?: ActivePaymentDto | null;
}

export interface ActivePaymentDto {
  paymentId: number;
  gateway: string;
  amount: number;
  currency: string;
  checkoutUrl: string;
  expiresAt: string;
  status: PaymentTransactionStatus;
  orderCode?: number;
}

export type MockOutcomeType = 'Success' | 'Cancelled' | 'Expired';

export interface MockPaymentOutcomeRequestDto {
  outcome: MockOutcomeType;
}

export interface MockPaymentOutcomeResponseDto {
  paymentId: number;
  bookingId: number | string;
  status: PaymentTransactionStatus;
  bookingStatus: string;
}

export class PaymentApiError extends Error {
  constructor(
    message: string,
    public readonly status: number = 0,
    public readonly errorCode?: string,
  ) {
    super(message);
    this.name = 'PaymentApiError';
  }
}
