import type { Metadata } from 'next';
import { Suspense } from 'react';

import { BookingInvoicePage } from '@/features/bookings/components/BookingInvoicePage';

export const metadata: Metadata = {
  title: 'Hoá đơn thanh toán',
  description: 'Xem, tải PDF và gửi lại email báo cáo hoá đơn thanh toán gói tour trên TripMate.',
};

interface BookingInvoiceRouteProps {
  params: Promise<{ id: string }>;
}

export default async function BookingInvoiceRoute({ params }: BookingInvoiceRouteProps) {
  const { id } = await params;
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f8fafc]">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#103B39] border-t-transparent" />
        </div>
      }
    >
      <BookingInvoicePage bookingId={id} />
    </Suspense>
  );
}
