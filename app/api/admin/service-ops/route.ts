import { serviceOperations } from '@/features/hotel-service-provider/server/workflowProxy';

export function GET(request: Request) { return serviceOperations(request, 'admin'); }
