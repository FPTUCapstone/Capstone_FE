import { proxyPoiRequest } from '@/features/public/pois/services/poiProxy';

export const dynamic = 'force-dynamic';

/** Explore filter areas (UC-12 "Selected area"): the cities that have Active places. */
export function GET() {
  return proxyPoiRequest(['cities']);
}
