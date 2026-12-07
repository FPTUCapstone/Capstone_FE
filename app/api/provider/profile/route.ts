import { proxyProviderProfile } from '@/features/hotel-service-provider/server/workflowProxy';

export const GET = (request: Request) => proxyProviderProfile(request);
