import { proxyResendBookingInvoiceEmail } from '@/features/bookings/services/invoiceProxy';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ bookingId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  const { bookingId } = await context.params;
  return proxyResendBookingInvoiceEmail(request, bookingId);
}
