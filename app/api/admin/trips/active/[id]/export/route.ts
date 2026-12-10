import { proxyActiveTripExport } from '@/features/admin/active-trip-details/activeTripDetailsProxy';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyActiveTripExport(id);
}
