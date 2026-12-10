import { proxyStaffServiceRefunds } from '@/features/hotel-service-provider/server/workflowProxy';

export async function GET(request: Request) {
  return proxyStaffServiceRefunds(request);
}
