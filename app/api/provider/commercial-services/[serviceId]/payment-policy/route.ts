import { proxyProviderPaymentPolicy } from '@/features/hotel-service-provider/server/workflowProxy';

type RouteContext = { params: Promise<{ serviceId: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  return proxyProviderPaymentPolicy(request, (await params).serviceId);
}

export async function PUT(request: Request, { params }: RouteContext) {
  return proxyProviderPaymentPolicy(request, (await params).serviceId);
}
