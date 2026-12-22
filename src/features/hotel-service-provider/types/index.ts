export type BookingRequestStatus =
  | 'PendingConfirmation'
  | 'AwaitingPayment'
  | 'PaymentExpired'
  | 'Confirmed'
  | 'Rejected'
  | 'Cancelled'
  | 'Expired'
  | 'Completed'
  | 'NoShow';
// TM-231: `Deposit` is retired for new bookings but may still appear on bookings made before the change.
export type PaymentPolicy = 'PayAtVenue' | 'Full' | 'Deposit';
export type BookingPaymentStatus = 'Unpaid' | 'Paid' | 'DepositPaid';
export type BookingRefundStatus = 'None' | 'Pending' | 'Completed';
export type BookingCancelledBy = 'Traveler' | 'Provider' | 'System';
export const CANCELLATION_REASON_MAX_LENGTH = 1000;
export const REFUND_REFERENCE_MAX_LENGTH = 100;
export type ServiceCategory = 'Hotel' | 'VehicleRental' | 'Restaurant';

export interface BookingRequestItem {
  id: string;
  requestCode: string;
  serviceId: number;
  serviceName: string;
  serviceOption: string;
  requestedDate: string;
  requestedTime: string;
  quantity: number;
  travelerName: string;
  travelerPhone?: string;
  travelerEmail?: string;
  specialRequests?: string;
  status: BookingRequestStatus;
  estimatedAmount: number;
  actualAmount?: number;
  commissionAmount?: number;
  rejectionReason?: string;
  submittedAt?: string;
  decidedAt?: string;
  outcomeRecordedAt?: string;
  outcomeRecordedBy?: string;
  responseDeadlineUtc?: string;
  outcomeAvailableAtUtc?: string;
  noShowAvailableAtUtc?: string;
  autoCompleteAtUtc?: string;
  rowVersion: string;
  // TM-231 payment, cancellation and refund state. The parser always fills the defaults (pay at venue, unpaid, no refund).
  paymentPolicy?: PaymentPolicy;
  amountDueOnline?: number;
  amountPaid?: number;
  paymentStatus?: BookingPaymentStatus;
  paymentDeadlineUtc?: string;
  cancelledBy?: BookingCancelledBy;
  cancellationReason?: string;
  cancelledAtUtc?: string;
  refundStatus?: BookingRefundStatus;
  refundAmount?: number;
  refundReference?: string;
  useStage?: string;
  /** TM-253: the server's answer to "can the provider cancel now"; absent from older backends. */
  canCancel?: boolean;
  /** Restaurant records close through the service record (seat, bill, no-show after the hold time). */
  serviceCategory?: string;
  refundReported?: number;
  refundDisputedAt?: string;
}

export interface BookingFilterParams {
  status?: BookingRequestStatus | 'All';
  startDate?: string;
  endDate?: string;
  keyword?: string;
  page?: number;
  pageSize?: number;
}
export interface CommercialPoiItem {
  code?: string;
  address?: string;
  status?: 'Active' | 'Inactive';
  isLinkedToOtherProvider?: boolean;
  id: number;
  name: string;
  category: string;
}
export interface CreateStaffPayload {
  fullName: string;
  email: string;
  phoneNumber: string;
}
export interface CreateServiceProviderPayload extends CreateStaffPayload {
  businessName: string;
  category: ServiceCategory;
  linkedPoiIds: number[];
}
export interface ProvisionedAccount {
  userId: number;
  fullName: string;
  email: string;
  phoneNumber: string;
  role: 'Staff' | 'ServiceProvider';
  status: 'Active';
  mustChangePassword: boolean;
  serviceProviderId?: number;
  linkedPoiIds: number[];
  emailDeliveryStatus: string;
}
export interface CreateServiceProviderResult {
  success: boolean;
  account?: ProvisionedAccount;
  errorCode?: string;
  errorMessage?: string;
}
export interface DecisionPayload {
  decision: 'Confirmed' | 'Rejected';
  reason?: string;
  rowVersion: string;
  /** Another start the provider can serve, sent with a rejection (ISO, UTC). */
  suggestedStartsAt?: string;
}
export interface OutcomePayload {
  outcome: 'Completed' | 'NoShow';
  actualAmount?: number;
  rowVersion: string;
}
export interface CancelPayload {
  reason: string;
  rowVersion: string;
}
export interface RefundPayload {
  reference: string;
  rowVersion: string;
}

export type StatementStatus =
  | 'Issued'
  | 'PaymentReported'
  | 'Paid'
  | 'Overdue';

export const BANK_TRANSFER_REFERENCE_MAX_LENGTH = 100;

export interface CompletedBookingBreakdown {
  id: string;
  bookingCode: string;
  roomOption: string;
  guestName: string;
  checkoutDate: string;
  actualAmount: number;
  commissionAmount: number;
}

export interface StatementItem {
  id: string;
  statementCode: string;
  providerId: number;
  providerName: string;
  period: string; // e.g. "11/2026"
  periodStartDate: string;
  periodEndDate: string;
  completedCount: number;
  totalRevenue: number;
  commissionAmount: number;
  dueDate: string;
  status: StatementStatus;
  bankReference?: string;
  reportedBankReference?: string;
  verifiedBankReference?: string;
  reportedAt?: string;
  confirmedAt?: string;
  confirmedByStaffId?: number;
  breakdown?: CompletedBookingBreakdown[];
}

export interface ProviderStatementSummary {
  dueTotal: number;
  overdueCount: number;
  issuedCount: number;
  reportedTotal: number;
  reportedCount: number;
  paidTotal: number;
  paidCount: number;
}

export interface StatementFilterParams {
  providerId?: string | 'All';
  period?: string | 'All';
  status?: StatementStatus | 'All';
  keyword?: string;
  page?: number;
  pageSize?: number;
}

export interface ReportPaymentPayload {
  statementId: string;
  bankReference: string;
}

export interface ConfirmReceiptPayload {
  statementId: string;
  staffId: number;
  verifiedAt: string;
}
