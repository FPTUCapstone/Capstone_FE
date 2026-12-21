import type { Metadata } from 'next';
import { PartnerWorkspaceLayout } from '@/features/operator/common/components/PartnerWorkspaceLayout';
import { PageContentContainer } from '@/features/operator/common/components/PageContentContainer';
import { TourContractPanel } from '@/features/operator/tours/components/TourContractPanel';

export const metadata: Metadata = {
  title: 'Hợp đồng khách hàng | Đối tác',
};

export default function TravelerContractPage() {
  return (
    <PartnerWorkspaceLayout activeTab="traveler-contract">
      <PageContentContainer>
        <TourContractPanel />
      </PageContentContainer>
    </PartnerWorkspaceLayout>
  );
}
