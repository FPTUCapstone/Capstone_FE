import { proxyTourMarketPrices } from '@/features/public/tours/services/tourMarketPriceProxy';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return proxyTourMarketPrices(id);
}
