import { proxyAdminTrends } from '@/features/admin/reports/services/trendsProxy';

export async function GET(request: Request) {
  return proxyAdminTrends(request);
}
