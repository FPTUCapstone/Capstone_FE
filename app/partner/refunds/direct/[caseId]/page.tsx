import type { Metadata } from 'next';

import { BookingRouteGuard } from '@/features/operator/bookings/guards/BookingRouteGuard';
import { PageContentContainer } from '@/features/operator/common/components/PageContentContainer';
import { PartnerWorkspaceLayout } from '@/features/operator/common/components/PartnerWorkspaceLayout';
import { OperatorDirectRefundCasePage } from '@/features/refunds/operator/OperatorDirectRefundCasePage';

export const metadata: Metadata = {
  title: 'Hoàn tiền trực tiếp | TripMate',
  description: 'Tải chứng từ chuyển khoản và báo đã chuyển tiền cho hồ sơ hoàn tiền trực tiếp.',
};

export default async function OperatorDirectRefundPage({
  params,
}: {
  params: Promise<{ caseId: string }>;
}) {
  const { caseId } = await params;
  const id = Number(caseId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 text-center text-[#486581]">
        <h1 className="text-xl font-bold text-[#8c1030]">Mã hồ sơ không hợp lệ</h1>
        <p className="mt-2 text-sm">Cần có mã hồ sơ hoàn tiền hợp lệ.</p>
      </main>
    );
  }

  return (
    <BookingRouteGuard>
      <PartnerWorkspaceLayout activeTab="refunds">
        <PageContentContainer>
          <OperatorDirectRefundCasePage caseId={caseId} />
        </PageContentContainer>
      </PartnerWorkspaceLayout>
    </BookingRouteGuard>
  );
}
