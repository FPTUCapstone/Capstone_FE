import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { CommercialServiceDetailBooking } from '@/features/commercial-services/CommercialServiceDetailBooking';
import { positiveId } from '@/features/stays/stayApi';

export const metadata: Metadata = {
  title: 'Chi tiết & Gửi yêu cầu dịch vụ | TripMate',
  description: 'Xem thông tin chi tiết, khung giờ trống và gửi yêu cầu thuê xe hoặc đặt bàn nhà hàng.',
};

export default async function ServiceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ itineraryId?: string }>;
}) {
  const { id } = await params;
  const serviceId = positiveId(id);
  if (!serviceId) notFound();
  const itineraryId = positiveId((await searchParams).itineraryId) ?? undefined;
  return <CommercialServiceDetailBooking serviceId={serviceId} itineraryId={itineraryId} />;
}
