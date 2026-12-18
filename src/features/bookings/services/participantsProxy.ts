import "server-only";

import { fetchBackend } from "@/lib/server/backend";

import { bookingAccessToken } from "./bookingBffAuth";

const POSITIVE_ID = /^[1-9]\d*$/;
const PARTICIPANT_ERROR_CODES = new Set([
  "booking_participant.access_required",
  "booking_participant.not_found",
  "booking_participant.edit_closed",
  "booking_participant.invalid_input",
]);

function json(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

function isId(value: string): boolean {
  return POSITIVE_ID.test(value) && Number.isSafeInteger(Number(value));
}

function stringOrNull(source: Record<string, unknown>, key: string): string | null {
  const value = source[key];
  return typeof value === "string" ? value : null;
}

async function authFailure(signal: AbortSignal): Promise<{ token: string } | Response> {
  const auth = await bookingAccessToken(signal);
  if ("status" in auth) {
    return json(
      {
        errorCode:
          auth.status === 403 ? "FORBIDDEN" : auth.status === 401 ? "UNAUTHENTICATED" : "PARTICIPANTS_UNAVAILABLE",
      },
      auth.status,
    );
  }
  return auth;
}

async function relay(response: Response): Promise<Response> {
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) {
    const data = body && typeof body === "object" && "data" in body ? (body as { data: unknown }).data : body;
    return json(data, 200);
  }
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const errorCode = typeof record.errorCode === "string" ? record.errorCode : null;
  if (errorCode && PARTICIPANT_ERROR_CODES.has(errorCode) && response.status >= 400 && response.status < 500) {
    // The Backend message is user-facing Vietnamese copy (e.g. the 24-hour edit cutoff).
    return json({ errorCode, message: typeof record.title === "string" ? record.title : null }, response.status);
  }
  return json({ errorCode: "PARTICIPANTS_UNAVAILABLE" }, 503);
}

/** BFF boundary: the Traveler lists the participants of their own booking. */
export async function proxyGetBookingParticipants(request: Request, bookingId: string): Promise<Response> {
  if (!isId(bookingId)) return json({ errorCode: "booking_participant.not_found" }, 404);
  const auth = await authFailure(request.signal);
  if (auth instanceof Response) return auth;
  try {
    return relay(
      await fetchBackend(`/api/v1/bookings/${encodeURIComponent(bookingId)}/participants`, {
        method: "GET",
        headers: { Authorization: `Bearer ${auth.token}`, Accept: "application/json" },
        signal: request.signal,
      }),
    );
  } catch {
    return json({ errorCode: "PARTICIPANTS_UNAVAILABLE" }, 503);
  }
}

/** BFF boundary: the Traveler corrects one participant's details before departure. */
export async function proxyPutBookingParticipant(
  request: Request,
  bookingId: string,
  participantId: string,
): Promise<Response> {
  if (!isId(bookingId) || !isId(participantId)) {
    return json({ errorCode: "booking_participant.not_found" }, 404);
  }
  const auth = await authFailure(request.signal);
  if (auth instanceof Response) return auth;

  const incoming: unknown = await request.json().catch(() => ({}));
  const source = incoming && typeof incoming === "object" ? (incoming as Record<string, unknown>) : {};
  const documentType = stringOrNull(source, "idDocumentType");
  const body = {
    fullName: stringOrNull(source, "fullName") ?? "",
    phoneNumber: stringOrNull(source, "phoneNumber"),
    email: stringOrNull(source, "email"),
    idDocumentType: documentType && ["CCCD", "Passport", "Other"].includes(documentType) ? documentType : null,
    // null keeps the stored number; only forward a value the traveller actually typed.
    idDocumentNumber: "idDocumentNumber" in source ? stringOrNull(source, "idDocumentNumber") : null,
    nationality: stringOrNull(source, "nationality"),
  };

  try {
    return relay(
      await fetchBackend(
        `/api/v1/bookings/${encodeURIComponent(bookingId)}/participants/${encodeURIComponent(participantId)}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${auth.token}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(body),
          signal: request.signal,
        },
      ),
    );
  } catch {
    return json({ errorCode: "PARTICIPANTS_UNAVAILABLE" }, 503);
  }
}
