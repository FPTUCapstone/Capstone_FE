import { proxyPoiDetail, proxyPoiUpdate } from '@/features/admin/update-poi/services/update-poi-proxy';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  return proxyPoiDetail(request, id);
}

export async function PUT(request: Request, context: RouteContext) {
  const { id } = await context.params;
  return proxyPoiUpdate(request, id);
}
