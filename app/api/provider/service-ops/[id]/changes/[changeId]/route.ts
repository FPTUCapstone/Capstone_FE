import { serviceChanges } from '@/features/hotel-service-provider/server/workflowProxy';

export async function POST(request: Request, { params }: { params: Promise<{ id: string; changeId: string }> }) {
  const { id, changeId } = await params;
  return serviceChanges(request, id, changeId);
}
