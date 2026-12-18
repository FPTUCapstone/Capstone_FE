import type { BookingCancelledBy } from '../types';
import { record, WorkflowError, workflowRequest } from './workflowClient';

/** TM-231 S6: a refund a provider still owes. No traveler contact data is part of it. */
export interface PendingServiceRefund {
  bookingId: number;
  requestCode: string;
  serviceId: number;
  serviceName: string;
  providerName: string;
  status: string;
  cancelledBy?: BookingCancelledBy;
  amountPaid: number;
  refundAmount: number;
  pendingSinceUtc: string;
  daysPending: number;
  refundVersion?: string;
  refundReference?: string;
  refundReported?: number;
  refundDisputedAt?: string;
}

export interface PendingRefundFilters {
  olderThanDays?: number;
  page?: number;
  pageSize?: number;
}

const CANCELLED_BY: readonly BookingCancelledBy[] = ['Traveler', 'Provider', 'System'];
const positiveInt = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0;
const nonNegative = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0;

function row(value: unknown): PendingServiceRefund {
  const data = record(value);
  if (!positiveInt(data.bookingId) || typeof data.requestCode !== 'string' || !positiveInt(data.serviceId)
    || typeof data.serviceName !== 'string' || typeof data.providerName !== 'string' || typeof data.status !== 'string'
    || (data.cancelledBy !== undefined && data.cancelledBy !== null && !CANCELLED_BY.includes(data.cancelledBy as BookingCancelledBy))
    || !nonNegative(data.amountPaid) || !nonNegative(data.refundAmount) || typeof data.pendingSinceUtc !== 'string'
    || !Number.isSafeInteger(data.daysPending) || (data.daysPending as number) < 0) throw new WorkflowError();
  return {
    bookingId: data.bookingId as number,
    requestCode: data.requestCode,
    serviceId: data.serviceId as number,
    serviceName: data.serviceName,
    providerName: data.providerName,
    status: data.status,
    cancelledBy: typeof data.cancelledBy === 'string' ? data.cancelledBy as BookingCancelledBy : undefined,
    amountPaid: data.amountPaid as number,
    refundAmount: data.refundAmount as number,
    pendingSinceUtc: data.pendingSinceUtc,
    daysPending: data.daysPending as number,
    refundVersion: typeof data.refundVersion === 'string' ? data.refundVersion : undefined,
    refundReference: typeof data.refundReference === 'string' ? data.refundReference : undefined,
    refundReported: nonNegative(data.refundReported) ? Number(data.refundReported) : undefined,
    refundDisputedAt: typeof data.refundDisputedAt === 'string' ? data.refundDisputedAt : undefined,
  };
}

export const StaffRefundService = {
  async resolve(item: PendingServiceRefund, decision: 'verified' | 'retry', evidence: string) {
    await workflowRequest('/api/admin/service-bookings/refunds', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: item.bookingId, version: item.refundVersion, decision, evidence }),
    });
  },
  async list(filters: PendingRefundFilters = {}) {
    const query = new URLSearchParams();
    if (filters.olderThanDays !== undefined) query.set('olderThanDays', String(filters.olderThanDays));
    query.set('pageNumber', String(filters.page ?? 1));
    query.set('pageSize', String(filters.pageSize ?? 20));
    const data = record(await workflowRequest(`/api/admin/service-bookings/refunds?${query}`));
    if (!Array.isArray(data.items) || !Number.isSafeInteger(data.totalCount) || (data.totalCount as number) < 0
      || !positiveInt(data.pageNumber) || !positiveInt(data.pageSize)) throw new WorkflowError();
    return { items: data.items.map(row), totalCount: data.totalCount as number, page: data.pageNumber as number, pageSize: data.pageSize as number };
  },
};
