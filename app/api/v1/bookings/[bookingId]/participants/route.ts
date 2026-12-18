import { proxyGetBookingParticipants } from "@/features/bookings/services/participantsProxy";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ bookingId: string }> },
) {
  const { bookingId } = await context.params;
  return proxyGetBookingParticipants(request, bookingId);
}
