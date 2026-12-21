import type { Metadata } from 'next';

import { CommercialServicesCatalog } from '@/features/commercial-services/CommercialServicesCatalog';
import type { CommercialCategory } from '@/features/commercial-services/commercialServiceApi';
import { positiveId } from '@/features/stays/stayApi';

export const metadata: Metadata = {
  title: 'Dịch vụ du lịch — Lưu trú, Thuê xe & Nhà hàng',
  description: 'Khám phá và gửi yêu cầu thuê xe, đặt bàn nhà hàng hoặc hỏi phòng lưu trú cùng TripMate.',
};

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; itineraryId?: string; q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const category: CommercialCategory =
    params.category === 'Restaurant' ? 'Restaurant' : 'Vehicle';
  const itineraryId = positiveId(params.itineraryId) ?? undefined;
  return <CommercialServicesCatalog category={category} itineraryId={itineraryId}
    initialQuery={typeof params.q === 'string' ? params.q.trim() : ''}
    initialPage={positiveId(params.page) ?? 1} />;
}
