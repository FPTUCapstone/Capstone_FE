import { proxyTourMarketPriceSummaries } from '@/features/public/tours/services/tourMarketPriceProxy';

export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  return proxyTourMarketPriceSummaries(searchParams.get('tourIds'));
}
