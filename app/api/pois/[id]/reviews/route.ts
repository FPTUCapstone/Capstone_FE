import { proxyPoiRequest } from '@/features/public/pois/services/poiProxy';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[1-9]\d{0,17}$/.test(id)) return new Response(null, { status: 400 });
  return proxyPoiRequest([id, 'reviews']);
}
