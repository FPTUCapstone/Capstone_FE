export interface BookingParticipantView {
  participantId: number;
  fullName: string;
  participantType: string;
  phoneNumber: string | null;
  email: string | null;
  idDocumentType: 'CCCD' | 'Passport' | 'Other' | null;
  idDocumentNumberMasked: string | null;
  nationality: string | null;
  isCancelled: boolean;
  cancelledAtUtc: string | null;
}

export interface BookingParticipantsView {
  bookingId: number;
  bookingCode: string;
  bookingStatus: string;
  canEdit: boolean;
  editBlockedReason: string | null;
  editDeadlineUtc: string;
  participants: BookingParticipantView[];
}

export interface BookingParticipantUpdate {
  fullName: string;
  phoneNumber: string | null;
  email: string | null;
  idDocumentType: 'CCCD' | 'Passport' | 'Other' | null;
  /** Omit to keep the stored document number. */
  idDocumentNumber?: string;
  nationality: string | null;
}

export type ParticipantsResult<T> =
  | { ok: true; data: T }
  | { ok: false; errorCode: string; message: string | null };

async function read<T>(response: Response): Promise<ParticipantsResult<T>> {
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return { ok: true, data: body as T };
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  return {
    ok: false,
    errorCode: typeof record.errorCode === 'string' ? record.errorCode : 'PARTICIPANTS_UNAVAILABLE',
    message: typeof record.message === 'string' ? record.message : null,
  };
}

export async function fetchBookingParticipants(
  bookingId: string,
  signal?: AbortSignal,
): Promise<ParticipantsResult<BookingParticipantsView>> {
  try {
    const response = await fetch(`/api/v1/bookings/${encodeURIComponent(bookingId)}/participants`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal,
    });
    return read<BookingParticipantsView>(response);
  } catch {
    return { ok: false, errorCode: 'PARTICIPANTS_UNAVAILABLE', message: null };
  }
}

export async function updateBookingParticipant(
  bookingId: string,
  participantId: number,
  update: BookingParticipantUpdate,
): Promise<ParticipantsResult<BookingParticipantView>> {
  try {
    const response = await fetch(
      `/api/v1/bookings/${encodeURIComponent(bookingId)}/participants/${encodeURIComponent(String(participantId))}`,
      {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(update),
      },
    );
    return read<BookingParticipantView>(response);
  } catch {
    return { ok: false, errorCode: 'PARTICIPANTS_UNAVAILABLE', message: null };
  }
}
