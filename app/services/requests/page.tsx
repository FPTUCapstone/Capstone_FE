import type { Metadata } from 'next';

import { TravelerServiceRequestsPage } from '@/features/commercial-services/TravelerServiceRequestsPage';
import { positiveId } from '@/features/stays/stayApi';

export const metadata: Metadata = {
  title: 'Yêu cầu dịch vụ của tôi | TripMate',
  description: 'Theo dõi trạng thái xác nhận các yêu cầu thuê xe và đặt bàn nhà hàng trên TripMate.',
};

export default async function ServiceRequestsPage({ searchParams }: {
  searchParams: Promise<{ itineraryId?: string }>;
}) {
  const { itineraryId } = await searchParams;
  return <TravelerServiceRequestsPage itineraryId={positiveId(itineraryId) ?? undefined} />;
}
