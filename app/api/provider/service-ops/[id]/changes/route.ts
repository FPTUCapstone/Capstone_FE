import { serviceChanges } from '@/features/hotel-service-provider/server/workflowProxy';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return serviceChanges(request, (await params).id);
}
export const POST = GET;
