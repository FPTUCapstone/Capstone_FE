import { describe, expect, it } from 'vitest';

import { discoveryQuery, buildPoiQuery, parsePoiSearchState, sanitizeProxyQuery, toPublicUrlParams } from './poiQuery';

describe('POI query helpers', () => {
  it('round-trips the 40-item option and ignores arbitrary page sizes', () => {
    const state = parsePoiSearchState(new URLSearchParams('pageSize=40'));
    expect(buildPoiQuery(state).get('pageSize')).toBe('40');
    expect(toPublicUrlParams(state).get('pageSize')).toBe('40');
    expect(buildPoiQuery(parsePoiSearchState(new URLSearchParams('pageSize=999'))).get('pageSize')).toBe('20');
  });

  it('keeps styles only for personal feeds and excludes them from the public API', () => {
    const state = parsePoiSearchState(new URLSearchParams('city=Huế&feed=personalized&style=photo&page=2'));
    expect(toPublicUrlParams(state).get('style')).toBe('photo');
    expect(discoveryQuery(state, {}, true).get('style')).toBe('photo');
    expect(discoveryQuery(state, {}, false).has('style')).toBe(false);
    expect(parsePoiSearchState(new URLSearchParams('feed=favorites&style=photo')).style).toBeUndefined();
    expect(parsePoiSearchState(new URLSearchParams('feed=personalized&style=constructor')).style).toBeUndefined();
  });

  it('keeps only supported upstream query parameters', () => {
    const input = new URLSearchParams({
      search: ' Sơn Trà ',
      categoryId: '3',
      page: '2',
      accessToken: 'must-not-forward',
    });

    expect(sanitizeProxyQuery(input).toString()).toBe(
      'search=+S%C6%A1n+Tr%C3%A0+&categoryId=3&page=2',
    );
  });

  it('normalizes invalid URL state to safe public defaults', () => {
    const state = parsePoiSearchState(
      new URLSearchParams({
        search: '  Hội An  ',
        page: '-4',
        sort: 'unsupported',
        openNow: 'yes',
        categoryId: '0',
      }),
    );

    expect(state).toEqual({
      search: 'Hội An',
      categoryId: null,
      city: null,
      openNow: false,
      sort: 'popular',
      page: 1,
    });
  });

  it('reads the city filter and the popular sort, and trims the city', () => {
    const state = parsePoiSearchState(new URLSearchParams({ city: '  Đà Nẵng ', sort: 'popular' }));

    expect(state.city).toBe('Đà Nẵng');
    expect(state.sort).toBe('popular');
  });

  it('forwards the city to the backend and keeps it in the public URL', () => {
    const state = {
      search: '',
      categoryId: null,
      city: 'Hội An',
      openNow: false,
      sort: 'popular' as const,
      page: 2,
    };

    expect(buildPoiQuery(state).get('city')).toBe('Hội An');
    expect(toPublicUrlParams(state).toString()).toBe('city=H%E1%BB%99i+An&page=2');
    expect(sanitizeProxyQuery(new URLSearchParams({ city: 'Huế', token: 'x' })).toString()).toBe(
      'city=Hu%E1%BA%BF',
    );
  });

  it('does not send distance sorting without a complete origin', () => {
    const query = buildPoiQuery(
      {
        search: '',
        categoryId: null,
        city: null,
        openNow: false,
        sort: 'distance',
        page: 1,
      },
      { latitude: 16.0544 },
    );

    expect(query.get('sort')).toBe('popular');
    expect(query.has('originLatitude')).toBe(false);
    expect(query.has('originLongitude')).toBe(false);
  });

  it('includes a complete origin and optional distance radius', () => {
    const query = buildPoiQuery(
      {
        search: 'Biển',
        categoryId: 2,
        city: null,
        openNow: true,
        sort: 'distance',
        page: 3,
      },
      { latitude: 16.0544, longitude: 108.2022, maxDistanceKm: 10 },
    );

    expect(Object.fromEntries(query)).toMatchObject({
      search: 'Biển',
      categoryId: '2',
      openNow: 'true',
      sort: 'distance',
      page: '3',
      pageSize: '20',
      originLatitude: '16.054400',
      originLongitude: '108.202200',
      maxDistanceKm: '10',
    });
  });
});
