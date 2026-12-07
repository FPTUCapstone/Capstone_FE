import { proxyProviderServiceCoverImage } from '@/features/hotel-service-provider/server/workflowProxy';

type RouteContext = { params: Promise<{ serviceId: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  const { serviceId } = await params;
  return proxyProviderServiceCoverImage(request, serviceId);
}
