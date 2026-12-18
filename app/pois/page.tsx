import type { Metadata } from 'next';
import { Suspense } from 'react';
import { unstable_cache } from 'next/cache';
import { fetchBackend } from '@/lib/server/backend';
import { parsePagedPois } from '@/features/public/pois/services/poiApi';
import { buildPoiQuery, parsePoiSearchState } from '@/features/public/pois/utils/poiQuery';

import { ExplorePoisPage } from '@/features/public/pois/components/ExplorePoisPage';
import { PoiListSkeleton } from '@/features/public/pois/components/PoiStates';
import { PageTransition } from '@/components/navigation/PageTransition';

export const metadata: Metadata = {
  title: 'Khám phá địa điểm',
  description: 'Khám phá các điểm tham quan đang hoạt động cùng TripMate.',
};

// Only the anonymous, unfiltered first page is shared. GPS and preferences stay out of this cache.
const loadPublicPage = unstable_cache(async () => {
  const query = buildPoiQuery(parsePoiSearchState(new URLSearchParams()));
  const response = await fetchBackend('/api/v1/pois?' + query);
  if (!response.ok) throw new Error('POI service unavailable');
  return parsePagedPois(await response.json());
}, ['pois-public-first-page-v1'], { revalidate: 30 });

export default async function PoisPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const isDefault = Object.keys(await searchParams).length === 0;
  const demo = process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_ENABLE_DEMO_FIXTURES === 'true';
  const initialPage = isDefault && !demo ? loadPublicPage().catch(() => null) : undefined;
  return (
    <PageTransition>
      <Suspense
        fallback={
          <main className="mx-auto min-h-screen max-w-[1440px] bg-[#F7F5EF] px-4 py-5 sm:px-6 sm:py-6 lg:px-8" lang="vi">
            <h1 className="mb-4 text-xl font-black tracking-tight text-[#1C2928] sm:text-2xl">Khám phá địa điểm</h1>
            <PoiListSkeleton />
          </main>
        }
      >
        <ExplorePoisPage initialPage={initialPage} />
      </Suspense>
    </PageTransition>
  );
}
