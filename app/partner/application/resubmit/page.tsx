import type { Metadata } from 'next';

import { ResubmitApplicationForm } from '@/features/operator/application/ResubmitApplicationForm';
import { PartnerRouteGuard } from '@/features/operator/access/PartnerRouteGuard';

export const metadata: Metadata = { title: 'Nộp lại hồ sơ' };

export default function ResubmitApplicationPage() {
  return (
    <PartnerRouteGuard route="resubmit">
      <ResubmitApplicationForm />
    </PartnerRouteGuard>
  );
}
