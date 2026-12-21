import type { Metadata } from 'next';
import { PartnerRouteGuard } from '@/features/operator/access/PartnerRouteGuard';
import { OperatorDashboard } from '@/features/operator/dashboard/OperatorDashboard';

export const metadata: Metadata = {
  title: 'Tổng quan đối tác | TripMate',
};

export default function PartnerPage() { return <PartnerRouteGuard route="dashboard"><OperatorDashboard /></PartnerRouteGuard>; }
