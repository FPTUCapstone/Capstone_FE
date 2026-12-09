import { proxyTravelerContractPdf } from '@/features/bookings/services/tourBookingProxy';

export async function GET(request: Request, context: { params: Promise<{ bookingId: string }> }) {
  return proxyTravelerContractPdf(request, [(await context.params).bookingId], true);
}
