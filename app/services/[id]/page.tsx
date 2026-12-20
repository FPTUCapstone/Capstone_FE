import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { CommercialServiceDetailBooking } from '@/features/commercial-services/CommercialServiceDetailBooking';
import { positiveId } from '@/features/stays/stayApi';

export const metadata: Metadata = {
  title: 'Chi tiết & Gửi yêu cầu dịch vụ',
  description: 'Xem thông tin chi tiết, khung giờ trống và gửi yêu cầu thuê xe hoặc đặt bàn nhà hàng.',
};

export default async function ServiceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ itineraryId?: string; q?: string; page?: string }>;
}) {
  const { id } = await params;
  const serviceId = positiveId(id);
  if (!serviceId) notFound();
  const filters = await searchParams;
  const itineraryId = positiveId(filters.itineraryId) ?? undefined;
  return <CommercialServiceDetailBooking serviceId={serviceId} itineraryId={itineraryId}
    initialQuery={typeof filters.q === 'string' ? filters.q.trim() : ''}
    initialPage={positiveId(filters.page) ?? 1} />;
}
