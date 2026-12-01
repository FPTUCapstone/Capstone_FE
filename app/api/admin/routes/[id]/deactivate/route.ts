import { proxyRouteById } from '@/features/admin/routes/services/route-proxy';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  return proxyRouteById(request, id, 'deactivate');
}
