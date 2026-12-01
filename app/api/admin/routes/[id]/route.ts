import { proxyRouteById } from '@/features/admin/routes/services/route-proxy';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  return proxyRouteById(request, id);
}

export async function PUT(request: Request, context: RouteContext) {
  const { id } = await context.params;
  return proxyRouteById(request, id);
}
