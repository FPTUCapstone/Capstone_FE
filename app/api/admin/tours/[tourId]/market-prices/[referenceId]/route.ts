import {
  proxyAdminDeleteTourMarketPrice,
  proxyAdminUpdateTourMarketPrice,
} from '@/features/admin/tour-market-prices/api/adminTourMarketPriceProxy';

export async function PUT(
  request: Request,
  context: { params: Promise<{ tourId: string; referenceId: string }> },
): Promise<Response> {
  const { tourId, referenceId } = await context.params;
  return proxyAdminUpdateTourMarketPrice(request, tourId, referenceId);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ tourId: string; referenceId: string }> },
): Promise<Response> {
  const { tourId, referenceId } = await context.params;
  return proxyAdminDeleteTourMarketPrice(request, tourId, referenceId);
}
