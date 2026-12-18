import { proxyPlatformBookingDetail } from '@/features/admin/platform-bookings/platformBookingsProxy';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyPlatformBookingDetail(request, id);
}
