import { proxyProviderManagedServices } from '@/features/hotel-service-provider/server/workflowProxy';

export const GET = (request: Request) => proxyProviderManagedServices(request, undefined, true);
