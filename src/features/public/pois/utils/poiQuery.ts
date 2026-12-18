import { POI_STYLES, type PoiOrigin, type PoiSearchState, type PoiSort, type PoiStyle } from '../types/poi';

export const POI_PAGE_SIZE = 20;

const ALLOWED_PROXY_QUERY = new Set([
  'search',
  'categoryId',
  'city',
  'originLatitude',
  'originLongitude',
  'maxDistanceKm',
  'openNow',
  'sort',
  'page',
  'pageSize',
]);

const POI_SORTS: PoiSort[] = ['popular', 'name', 'distance', 'rating'];

// TM-248: weighted rating, so a place with two 5-star reviews does not outrank a well-reviewed one.
export const DEFAULT_POI_SORT: PoiSort = 'popular';

function positiveInteger(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function sanitizeProxyQuery(input: URLSearchParams): URLSearchParams {
  const output = new URLSearchParams();
  input.forEach((value, key) => {
    if (ALLOWED_PROXY_QUERY.has(key)) output.append(key, value);
  });
  return output;
}

export function parsePoiSearchState(params: URLSearchParams): PoiSearchState {
  const feed = params.get('feed');
  const style = params.get('style');
  const rawSort = params.get('sort');
  return {
    ...(feed === 'popular' || feed === 'personalized' || feed === 'favorites' || feed === 'nearby' ? { feed } : {}),
    ...(style && Object.hasOwn(POI_STYLES, style) && feed === 'personalized' ? { style: style as PoiStyle } : {}),
    search: (params.get('search') ?? '').trim(),
    categoryId: positiveInteger(params.get('categoryId')),
    city: (params.get('city') ?? '').trim() || null,
    openNow: params.get('openNow') === 'true',
    sort: POI_SORTS.includes(rawSort as PoiSort) ? (rawSort as PoiSort) : DEFAULT_POI_SORT,
    ...(params.get('pageSize') === '40' ? { pageSize: 40 as const } : {}),
    page: positiveInteger(params.get('page')) ?? 1,
  };
}

export function buildPoiQuery(state: PoiSearchState, origin: PoiOrigin = {}): URLSearchParams {
  const query = new URLSearchParams();
  const search = state.search.trim();
  const hasOrigin = Number.isFinite(origin.latitude) && Number.isFinite(origin.longitude);
  const safeSort = state.sort === 'distance' && !hasOrigin ? DEFAULT_POI_SORT : state.sort;

  if (search) query.set('search', search);
  if (state.categoryId) query.set('categoryId', String(state.categoryId));
  if (state.city) query.set('city', state.city);
  if (state.openNow) query.set('openNow', 'true');
  query.set('sort', safeSort);
  query.set('page', String(Math.max(1, state.page)));
  query.set('pageSize', String(state.pageSize === 40 ? 40 : POI_PAGE_SIZE));

  if (hasOrigin) {
    query.set('originLatitude', origin.latitude!.toFixed(6));
    query.set('originLongitude', origin.longitude!.toFixed(6));
    if (origin.maxDistanceKm && origin.maxDistanceKm > 0) {
      query.set('maxDistanceKm', String(origin.maxDistanceKm));
    }
  }

  return query;
}

// Only the authenticated endpoint accepts feed and style. Keep the public proxy free of personal data.
export function discoveryQuery(state: PoiSearchState, origin: PoiOrigin, personalized: boolean): URLSearchParams {
  const query = buildPoiQuery(state, origin);
  if (state.feed === 'favorites') query.set('feed', 'favorites');
  else if (personalized) {
    query.set('feed', 'personalized');
    if (state.style) query.set('style', state.style);
  }
  return query;
}

export function toPublicUrlParams(state: PoiSearchState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.feed) params.set('feed', state.feed);
  if (state.feed === 'personalized' && state.style) params.set('style', state.style);
  if (state.search) params.set('search', state.search);
  if (state.categoryId) params.set('categoryId', String(state.categoryId));
  if (state.city) params.set('city', state.city);
  if (state.openNow) params.set('openNow', 'true');
  if (state.sort !== DEFAULT_POI_SORT) params.set('sort', state.sort);
  if (state.pageSize === 40) params.set('pageSize', '40');
  if (state.page > 1) params.set('page', String(state.page));
  return params;
}
