import type { Metadata } from 'next';
import Link from 'next/link';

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
  return (
    <>
      <TravelServicesTabs active="stays" itineraryId={tripId} />
      {!detailId && (
        <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 lg:px-8">
          <Link
            href={tripId ? `/services/requests?itineraryId=${tripId}` : '/services/requests'}
            className="rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-semibold text-brand-teal"
          >
            Xem yêu cầu thuê xe và nhà hàng
          </Link>
        </div>
      )}
      <StayRequestList requestId={detailId} itineraryId={tripId} />
    </>
  );
}
