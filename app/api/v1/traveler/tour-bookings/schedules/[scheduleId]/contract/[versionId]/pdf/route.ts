import { proxyTravelerContractPdf } from '@/features/bookings/services/tourBookingProxy';

export async function GET(request: Request, context: { params: Promise<{ scheduleId: string; versionId: string }> }) {
  const { scheduleId, versionId } = await context.params;
  return proxyTravelerContractPdf(request, [scheduleId, versionId]);
}
