import type { Metadata } from 'next';
import { cache } from 'react';

import { PoiDetailPage } from '@/features/public/pois/components/PoiDetailPage';
import { parsePoiDetail } from '@/features/public/pois/services/poiApi';
import { fetchBackend } from '@/lib/server/backend';

const publicDetail = cache(async (id: string) => {
  if (!/^[1-9]\d{0,17}$/.test(id) || !process.env.TRIPMATE_API_BASE_URL ||
      (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_ENABLE_DEMO_FIXTURES === 'true')) return null;
  try {
    const response = await fetchBackend('/api/v1/pois/' + id, { headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    const detail = parsePoiDetail(await response.json());
    return detail.status === 'Active' && String(detail.id) === id ? detail : null;
  } catch { return null; }
});

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const poi = await publicDetail(id);
  return {
    title: poi?.name ?? 'Chi tiết địa điểm',
    description: poi?.description?.slice(0, 160) || 'Thông tin chi tiết điểm tham quan trên TripMate.',
    alternates: /^[1-9]\d{0,17}$/.test(id) ? { canonical: 'https://tripmate.com.vn/pois/' + id } : undefined,
  };
}

export default async function PoiPage({ params }: PageProps) {
  const { id } = await params;
  return <PoiDetailPage id={id} initialDetail={await publicDetail(id)} />;
}
