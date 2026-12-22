import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { myRequestsHref } from '@/features/commercial-services/myRequestsHref';
import { TravelServicesTabs } from '@/features/commercial-services/TravelServicesTabs';
import { StayRequestList } from '@/features/stays/TravelerStays';
import { positiveId } from '@/features/stays/stayApi';

export const metadata: Metadata = {
  title: 'Yêu cầu lưu trú của tôi',
  description: 'Theo dõi phản hồi và báo giá của các yêu cầu lưu trú đã gửi trên TripMate.',
};

export default async function StayRequestsPage({ searchParams }: { searchParams: Promise<{ requestId?: string; itineraryId?: string }> }) {
  const { requestId, itineraryId } = await searchParams;
  const tripId = positiveId(itineraryId) ?? undefined;
  const detailId = positiveId(requestId) ?? undefined;
  // The stay request list now lives on the shared "Yêu cầu của tôi" page.
  if (!detailId) redirect(myRequestsHref('stays', tripId));
  return (
    <>
      <TravelServicesTabs active="stays" mode="requests" itineraryId={tripId} />
      <StayRequestList requestId={detailId} itineraryId={tripId} />
    </>
  );
}
