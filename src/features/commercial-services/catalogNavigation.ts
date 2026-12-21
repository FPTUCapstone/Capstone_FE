import type { CommercialCategory } from './commercialServiceApi';

export interface CatalogNavigation {
  itineraryId?: number;
  initialQuery?: string;
  initialPage?: number;
}

export function serviceHref(state: CatalogNavigation, destination: number | CommercialCategory) {
  const params = new URLSearchParams();
  if (typeof destination === 'string') params.set('category', destination);
  if (state.itineraryId) params.set('itineraryId', String(state.itineraryId));
  if (state.initialQuery) params.set('q', state.initialQuery);
  if (state.initialPage && state.initialPage > 1) params.set('page', String(state.initialPage));
  const path = typeof destination === 'number' ? `/services/${destination}` : '/services';
  return params.size ? `${path}?${params}` : path;
}
