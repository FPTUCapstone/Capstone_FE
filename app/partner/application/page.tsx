import type { Metadata } from 'next';
import { OperatorApplicationStatusPage } from '@/features/operator/application/OperatorApplicationStatusPage';
import { PartnerRouteGuard } from '@/features/operator/access/PartnerRouteGuard';
export const metadata: Metadata = { title: 'Trạng thái hồ sơ đối tác' };
export default function PartnerApplicationPage() { return <PartnerRouteGuard route="application"><OperatorApplicationStatusPage /></PartnerRouteGuard>; }
