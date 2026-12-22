import { proxyAdminListTourMarketPrices } from '@/features/admin/tour-market-prices/api/adminTourMarketPriceProxy';

export async function GET(request: Request): Promise<Response> {
  return proxyAdminListTourMarketPrices(request);
}
