export interface BookingCancellationParticipant {
  participantId: number;
  fullName: string;
  participantType: 'Adult' | 'Child' | 'Infant' | string;
  isCancelled: boolean;
  cancelledAtUtc: string | null;
  paidShare: number;
}

export interface BookingCancellationPreview {
  bookingId: number;
  /** BR-158: every participant ever on the booking (cancelled ones flagged). */
  participants?: BookingCancellationParticipant[];
  partialCancellationAvailable?: boolean;
  partialUnavailableReason?: string | null;
  scope?: 'Full' | 'Partial';
  refundBaseAmount?: number;
  refundPercent?: number | null;
  quantity?: number;
  canCancel: boolean;
  blockingReasonCode: string | null;
  blockingReason: string | null;
  estimatedRefundAmount: number;
  refundStatus: string;
  bookingStatus: string;
  paymentStatus: string;
  tourTitle: string;
  totalAmount: number;
}

export interface BookingCancellationInput {
  reasonCategory?: string;
  reasonDetail?: string;
  confirmed: boolean;
  /** BR-158: cancel only these participants; omit for a full cancellation. */
  participantIds?: number[];
}

export interface BookingCancellationResponse {
  bookingId: number;
  status: string;
  refundAmount: number;
  refundStatus: string;
  cancelledAtUtc: string;
  refundId: number | null;
  cancelledParticipantIds?: number[] | null;
  remainingQuantity?: number | null;
}

export type CancellationResult<T> = { ok: true; data: T } | { ok: false; errorCode: string };

async function readResult<T>(response: Response): Promise<CancellationResult<T>> {
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return { ok: true, data: body as T };
  const errorCode =
    body && typeof body === 'object' && 'errorCode' in body && typeof body.errorCode === 'string'
      ? body.errorCode
      : 'CANCELLATION_UNAVAILABLE';
  return { ok: false, errorCode };
}

export async function fetchBookingCancellationPreview(
  bookingId: string,
  participantIds?: readonly number[],
): Promise<CancellationResult<BookingCancellationPreview>> {
  try {
    const query = participantIds && participantIds.length > 0
      ? `?${participantIds.map((id) => `participantIds=${encodeURIComponent(String(id))}`).join('&')}`
      : '';
    const response = await fetch(`/api/v1/bookings/${encodeURIComponent(bookingId)}/cancellation-preview${query}`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    return readResult<BookingCancellationPreview>(response);
  } catch {
    return { ok: false, errorCode: 'CANCELLATION_UNAVAILABLE' };
  }
}

export async function submitBookingCancellation(
  bookingId: string,
  input: BookingCancellationInput,
  idempotencyKey: string,
): Promise<CancellationResult<BookingCancellationResponse>> {
  try {
    const response = await fetch(`/api/v1/bookings/${encodeURIComponent(bookingId)}/cancellation`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(input),
    });
    return readResult<BookingCancellationResponse>(response);
  } catch {
    return { ok: false, errorCode: 'CANCELLATION_UNAVAILABLE' };
  }
}
