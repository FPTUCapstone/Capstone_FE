import type { Metadata } from 'next';

import { parseMyRequestsTab } from '@/features/commercial-services/myRequestsHref';
import { TravelerServiceRequestsPage, type PaymentReturn } from '@/features/commercial-services/TravelerServiceRequestsPage';
import { positiveId } from '@/features/stays/stayApi';

export const metadata: Metadata = {
  title: 'Yêu cầu của tôi',
  description: 'Theo dõi trạng thái các yêu cầu hỏi phòng lưu trú, thuê xe và đặt bàn nhà hàng trên TripMate.',
};

export default async function ServiceRequestsPage({ searchParams }: {
  searchParams: Promise<{ itineraryId?: string; tab?: string; payment?: string; booking?: string }>;
}) {
  const { itineraryId, tab, payment, booking } = await searchParams;
  const bookingId = positiveId(booking);
  const result: PaymentReturn['result'] | undefined = payment === 'return' || payment === 'cancelled' ? payment : undefined;
  const paymentReturn = bookingId && result ? { result, bookingId } : undefined;
  return (
    <TravelerServiceRequestsPage
      tab={parseMyRequestsTab(tab)}
      itineraryId={positiveId(itineraryId) ?? undefined}
      paymentReturn={paymentReturn}
      focusBookingId={bookingId ?? undefined}
    />
  );
}
