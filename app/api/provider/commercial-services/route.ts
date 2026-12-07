import {
  proxyProviderAvailability,
  proxyProviderManagedServices,
} from '@/features/hotel-service-provider/server/workflowProxy';

export const GET = (request: Request) => proxyProviderAvailability(request);
export const POST = (request: Request) => proxyProviderManagedServices(request);
