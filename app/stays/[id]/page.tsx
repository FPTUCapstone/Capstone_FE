import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { TravelServicesTabs } from '@/features/commercial-services/TravelServicesTabs';
import { StayDetail } from '@/features/stays/TravelerStays';
import { positiveId } from '@/features/stays/stayApi';

export const metadata: Metadata = {
  title: 'Chi tiết & Gửi yêu cầu lưu trú',
  description: 'Xem thông tin cơ sở lưu trú và gửi yêu cầu hỏi phòng trực tiếp tới cơ sở.',
};

export default async function StayPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ itineraryId?: string }>;
}) {
  const poiId = positiveId((await params).id);
  if (!poiId) notFound();
  const itineraryId = positiveId((await searchParams).itineraryId) ?? undefined;
  return (
    <>
      <TravelServicesTabs active="stays" itineraryId={itineraryId} />
      <StayDetail poiId={poiId} itineraryId={itineraryId} />
    </>
  );
}
