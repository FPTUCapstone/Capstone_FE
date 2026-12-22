import { proxyOpeningExceptions } from '@/features/admin/update-poi/services/update-poi-proxy';

interface RouteContext {
  params: Promise<{ id: string; date: string }>;
}

export async function PUT(request: Request, context: RouteContext) {
  const { id, date } = await context.params;
  return proxyOpeningExceptions(request, id, date);
}

export async function DELETE(request: Request, context: RouteContext) {
  const { id, date } = await context.params;
  return proxyOpeningExceptions(request, id, date);
}
