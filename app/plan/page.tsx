import type { Metadata } from 'next';
import { CreateSchedulingRequestPage } from '@/features/scheduling/components/CreateSchedulingRequestPage';
import { PageTransition } from '@/components/navigation/PageTransition';
import { positiveId } from '@/features/stays/stayApi';

export const metadata: Metadata = {
  title: 'Lập lịch trình du lịch thông minh',
  description:
    'Lập lịch trình tự động tối ưu hóa theo thời gian thực với thuật toán CSP và sở thích cá nhân trên TripMate.',
};

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ stayPoiId?: string; poiId?: string; fromRequest?: string }> }) {
  const params = await searchParams;
  const stayPoiId = positiveId(params.stayPoiId) ?? undefined;
  const initialPoiId = positiveId(params.poiId) ?? undefined;
  const fromRequestId = positiveId(params.fromRequest) ?? undefined;
  return (
    <PageTransition>
      <CreateSchedulingRequestPage
        stayPoiId={stayPoiId}
        initialPoiId={initialPoiId}
        fromRequestId={fromRequestId}
      />
    </PageTransition>
  );
}
