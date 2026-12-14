import { proxyPoiVisitTipsUpdate } from '@/features/admin/update-poi/services/update-poi-proxy';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PUT(request: Request, context: RouteContext) {
  const { id } = await context.params;
  return proxyPoiVisitTipsUpdate(request, id);
}
