import type { Metadata } from 'next';

import { TravelerServiceRequestsPage, type PaymentReturn } from '@/features/commercial-services/TravelerServiceRequestsPage';
import { positiveId } from '@/features/stays/stayApi';

export const metadata: Metadata = {
  title: 'Yêu cầu dịch vụ của tôi',
  description: 'Theo dõi trạng thái xác nhận các yêu cầu thuê xe và đặt bàn nhà hàng trên TripMate.',
};

export default async function ServiceRequestsPage({ searchParams }: {
  searchParams: Promise<{ itineraryId?: string; payment?: string; booking?: string }>;
}) {
  const { itineraryId, payment, booking } = await searchParams;
  const bookingId = positiveId(booking);
  const result: PaymentReturn['result'] | undefined = payment === 'return' || payment === 'cancelled' ? payment : undefined;
  const paymentReturn = bookingId && result ? { result, bookingId } : undefined;
  return <TravelerServiceRequestsPage itineraryId={positiveId(itineraryId) ?? undefined} paymentReturn={paymentReturn} />;
}
