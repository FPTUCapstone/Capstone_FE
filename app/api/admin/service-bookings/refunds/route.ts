import { proxyStaffServiceRefunds, reviewStaffRefund } from '@/features/hotel-service-provider/server/workflowProxy';

export async function POST(request: Request) { return reviewStaffRefund(request); }

export async function GET(request: Request) {
  return proxyStaffServiceRefunds(request);
}
