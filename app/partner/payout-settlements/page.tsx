import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PartnerRouteGuard } from '@/features/operator/access/PartnerRouteGuard';
import { PartnerWorkspaceLayout } from '@/features/operator/common/components/PartnerWorkspaceLayout';
import { PageContentContainer } from '@/features/operator/common/components/PageContentContainer';
import { PayoutSettlementHistoryScreen } from '@/features/operator/payout-settlements/PayoutSettlementHistoryScreen';

export const metadata: Metadata = {
  title: 'Lịch sử đối soát chi trả | Đối tác',
  description: 'Các khoản chi trả đã lên lịch và đã thực hiện theo từng đơn đặt tour.',
};

export default function PartnerPayoutSettlementsPage() {
  return (
    <PartnerRouteGuard route="dashboard">
      <PartnerWorkspaceLayout
        activeTab="payouts"
        breadcrumbs={[
          { label: 'Tài khoản nhận tiền', href: '/partner/payouts' },
          { label: 'Lịch sử đối soát chi trả' },
        ]}
      >
        <PageContentContainer>
          <Suspense
            fallback={
              <div className="p-8 text-center text-xs text-slate-500">
                Đang tải lịch sử đối soát…
              </div>
            }
          >
            <PayoutSettlementHistoryScreen />
          </Suspense>
        </PageContentContainer>
      </PartnerWorkspaceLayout>
    </PartnerRouteGuard>
  );
}
