import { proxyGuide } from '@/features/admin/update-poi/services/update-poi-proxy';

async function handle(request: Request, context: { params: Promise<{ id: string }> }) {
  return proxyGuide(request, (await context.params).id);
}

export { handle as GET, handle as PUT };
