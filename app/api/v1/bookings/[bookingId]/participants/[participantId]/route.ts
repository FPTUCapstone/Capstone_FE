import { proxyPutBookingParticipant } from "@/features/bookings/services/participantsProxy";

export const dynamic = "force-dynamic";

export async function PUT(
  request: Request,
  context: { params: Promise<{ bookingId: string; participantId: string }> },
) {
  const { bookingId, participantId } = await context.params;
  return proxyPutBookingParticipant(request, bookingId, participantId);
}
