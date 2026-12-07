export type InvoiceStatus =
  | 'Paid'
  | 'DepositPaid'
  | 'PartiallyRefunded'
  | 'Refunded';

export type InvoicePaymentStage = 'Full' | 'Deposit' | 'Balance';

export interface InvoiceSellerDto {
  companyName: string;
  taxCode?: string | null;
  businessLicenseNo?: string | null;
  contactAddress?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  platformName: string;
}

export interface InvoiceBuyerDto {
  fullName: string;
  email?: string | null;
  phoneNumber?: string | null;
}

export interface InvoiceTourSummaryDto {
  tourId: number;
  title: string;
  destinationSummary: string;
  durationDays: number;
  departureStartAtUtc: string;
  departureEndAtUtc: string;
  meetingPoint?: string | null;
  ticketCode?: string | null;
  participantCount: number;
}

export interface InvoiceLineItemDto {
  description: string;
  participantType: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface InvoicePaymentItemDto {
  paymentId: number;
  receiptNumber: string;
  orderCode: number;
  gateway: string;
  gatewayTransactionRef?: string | null;
  amount: number;
  currency: string;
  paidAtUtc: string;
  paymentStage: InvoicePaymentStage;
}

export interface BookingInvoiceDto {
  invoiceNumber: string;
  bookingId: number;
  bookingCode: string;
  bookingStatus: string;
  paymentStatus: string;
  invoiceStatus: InvoiceStatus;
  issuedAtUtc: string;
  bookedAtUtc: string;
  currency: string;
  subtotalAmount: number;
  discountAmount: number;
  voucherCode?: string | null;
  voucherName?: string | null;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  refundedAmount: number;
  seller: InvoiceSellerDto;
  buyer: InvoiceBuyerDto;
  tour: InvoiceTourSummaryDto;
  lineItems: InvoiceLineItemDto[];
  transactions: InvoicePaymentItemDto[];
}

export interface ResendBookingInvoiceEmailDto {
  invoiceNumber: string;
  recipientEmail: string;
  sentAtUtc: string;
  deliveryStatus: string;
}

export class InvoiceApiError extends Error {
  constructor(
    message: string,
    public readonly status: number = 0,
    public readonly errorCode?: string,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'InvoiceApiError';
  }
}
