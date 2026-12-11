import { proxyOperatorOverdueRefundSummary } from '@/features/operator/overdue-refunds/overdueRefundProxy';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return proxyOperatorOverdueRefundSummary(request);
}
