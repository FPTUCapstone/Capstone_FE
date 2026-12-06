import type { Metadata } from 'next';

import { OperatorRegistrationForm } from '@/features/operator/application/OperatorRegistrationForm';
import { PartnerRouteGuard } from '@/features/operator/access/PartnerRouteGuard';

export const metadata: Metadata = { title: 'Đăng ký đơn vị tổ chức tour' };

export default function PartnerRegisterPage() {
  return (
    <PartnerRouteGuard route="register">
      <OperatorRegistrationForm />
    </PartnerRouteGuard>
  );
}
