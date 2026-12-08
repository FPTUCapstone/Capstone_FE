import { proxyAdminAnalytics } from '@/features/admin/dashboard/analyticsProxy';

export async function GET(request: Request) {
  return proxyAdminAnalytics(request);
}
