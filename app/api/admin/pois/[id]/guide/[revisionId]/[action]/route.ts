import { proxyGuide } from '@/features/admin/update-poi/services/update-poi-proxy';

export async function POST(request: Request, context: { params: Promise<{ id: string; revisionId: string; action: string }> }) {
  const { id, revisionId, action } = await context.params;
  return proxyGuide(request, id, { revisionId, action });
}
