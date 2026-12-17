import { serviceOperations } from '@/features/hotel-service-provider/server/workflowProxy';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return serviceOperations(request, 'provider', (await params).id);
}
export const POST = GET;
