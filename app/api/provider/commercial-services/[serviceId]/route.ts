import { proxyProviderManagedServices } from '@/features/hotel-service-provider/server/workflowProxy';

type RouteContext = { params: Promise<{ serviceId: string }> };

export async function PUT(request: Request, { params }: RouteContext) {
  const { serviceId } = await params;
  return proxyProviderManagedServices(request, serviceId);
}
