import type { Metadata } from 'next';

import { StayCatalog } from '@/features/stays/TravelerStays';
import { positiveId } from '@/features/stays/stayApi';

export const metadata: Metadata = {
  title: 'Dịch vụ du lịch — Lưu trú, Thuê xe & Nhà hàng',
  description: 'Tìm khách sạn, homestay và gửi yêu cầu lưu trú trực tiếp tới cơ sở cùng TripMate.',
};

export default async function StaysPage({ searchParams }: { searchParams: Promise<{ itineraryId?: string; status?: string }> }) {
  const { itineraryId, status } = await searchParams;
  return <StayCatalog key={status} initialStatus={status === 'open' ? 'open' : 'all'} itineraryId={positiveId(itineraryId) ?? undefined} />;
}
