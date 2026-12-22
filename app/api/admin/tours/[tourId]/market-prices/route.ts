import {
  proxyAdminCreateTourMarketPrice,
  proxyAdminGetTourMarketPrices,
} from '@/features/admin/tour-market-prices/api/adminTourMarketPriceProxy';

export async function GET(
  request: Request,
  context: { params: Promise<{ tourId: string }> },
): Promise<Response> {
  const { tourId } = await context.params;
  return proxyAdminGetTourMarketPrices(request, tourId);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ tourId: string }> },
): Promise<Response> {
  const { tourId } = await context.params;
  return proxyAdminCreateTourMarketPrice(request, tourId);
}
