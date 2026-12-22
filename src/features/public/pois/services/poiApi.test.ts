import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  fetchPoiCities,
  fetchDiscovery,
  fetchPoiDetail,
  fetchPois,
  parsePoiCities,
  parsePoiRecommendations,
  parsePagedPois,
  parsePoiCategories,
  parsePoiDetail,
} from './poiApi';

describe('POI API response parsing', () => {
  it('accepts nullable list fields without inventing values', () => {
    const page = parsePagedPois({
      page: 1,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
      items: [
        {
          id: 42,
          name: 'Mỹ Khê',
          categoryId: 3,
          categoryName: 'Bãi biển',
          latitude: 16.061,
          longitude: 108.246,
          address: null,
          indoorOutdoor: 'Outdoor',
          averageVisitDurationMinutes: 90,
          hasShelter: false,
          averageRating: null,
          reviewCount: 0,
          thumbnailUrl: null,
          distanceKm: null,
          isOpenNow: true,
        },
      ],
    });

    expect(page.items[0]).toMatchObject({
      id: 42,
      address: null,
      averageRating: null,
      thumbnailUrl: null,
      distanceKm: null,
    });
  });

  it('rejects malformed detail payloads at the service boundary', () => {
    expect(() => parsePoiDetail({ id: '42', name: 'Mỹ Khê' })).toThrow(
      'Dữ liệu địa điểm không hợp lệ.',
    );
  });

  it('accepts null times when the backend marks an opening-hours row closed', () => {
    const detail = parsePoiDetail({
      id: 1,
      name: 'Da Lat Flower Park',
      description: 'Công viên hoa thử nghiệm TM-98',
      status: 'Active',
      categoryId: 1,
      categoryName: 'Attraction',
      latitude: 11.941755,
      longitude: 108.438278,
      address: 'Đà Lạt, Lâm Đồng',
      indoorOutdoor: 'Mixed',
      averageVisitDurationMinutes: 90,
      hasShelter: true,
      scenicScore: null,
      photoRating: null,
      averageRating: null,
      reviewCount: 0,
      isOpenNow: true,
      openingHours: [
        { dayOfWeek: 0, openTime: null, closeTime: null, isClosed: true },
        { dayOfWeek: 1, openTime: '08:00:00', closeTime: '17:00:00', isClosed: false },
      ],
      photos: [],
      tags: [{ id: 1, name: 'Nature' }],
      createdAtUtc: '2026-09-09T11:20:00Z',
      updatedAtUtc: '2026-09-09T11:20:00Z',
    });

    expect(detail.openingHours[0]).toEqual({
      dayOfWeek: 0,
      openTime: null,
      closeTime: null,
      isClosed: true,
    });
  });

  it('accepts a valid detail with a null description', () => {
    const detail = parsePoiDetail({ id: 1, name: 'POI', description: null, status: 'Active', categoryId: 1, categoryName: 'Attraction', latitude: 1, longitude: 1, address: null, indoorOutdoor: 'Outdoor', averageVisitDurationMinutes: 60, hasShelter: false, scenicScore: null, photoRating: null, averageRating: null, reviewCount: 0, isOpenNow: true, openingHours: [], photos: [], tags: [], createdAtUtc: '2026-01-01T00:00:00Z', updatedAtUtc: '2026-01-01T00:00:00Z' });
    expect(detail.description).toBeNull();
  });

  it('reads the Review 2 price fields and tolerates their absence (§3.3)', () => {
    const base = { id: 1, name: 'POI', description: null, status: 'Active', categoryId: 1, categoryName: 'Attraction', latitude: 1, longitude: 1, address: null, indoorOutdoor: 'Outdoor', averageVisitDurationMinutes: 60, hasShelter: false, scenicScore: null, photoRating: null, averageRating: null, reviewCount: 0, isOpenNow: true, openingHours: [], photos: [], tags: [], createdAtUtc: '2026-01-01T00:00:00Z', updatedAtUtc: '2026-01-01T00:00:00Z' };

    const priced = parsePoiDetail({ ...base, estimatedVisitCost: 40000, costKind: 'AdmissionTicket' });
    expect(priced.estimatedVisitCost).toBe(40000);
    expect(priced.costKind).toBe('AdmissionTicket');

    const legacy = parsePoiDetail(base);
    expect(legacy.estimatedVisitCost).toBeNull();
    expect(legacy.costKind).toBeNull();

    expect(() => parsePoiDetail({ ...base, estimatedVisitCost: '40000' })).toThrow();
  });

  it('parses public POI category summaries and rejects malformed items', () => {
    expect(
      parsePoiCategories([
        { id: 67, name: 'Food & Drink', poiCount: 1520 },
        { id: 56, name: 'Bãi biển' },
      ]),
    ).toEqual([
      { id: 67, name: 'Food & Drink', poiCount: 1520 },
      { id: 56, name: 'Bãi biển' },
    ]);

    expect(() => parsePoiCategories([{ id: '67', name: 'Food & Drink' }])).toThrow(
      'Dữ liệu danh mục địa điểm không hợp lệ.',
    );
  });
});

describe('POI API error propagation and explicit demo isolation', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
    delete process.env.NEXT_PUBLIC_ENABLE_DEMO_FIXTURES;
    vi.unstubAllEnvs();
  });

  it('propagates 502/503 service unavailable as PoiApiError instead of returning fake fixtures', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      headers: { get: () => 'application/problem+json' },
      json: async () => ({ status: 503, title: 'Dịch vụ khám phá chưa được cấu hình.' }),
    });

    await expect(fetchPois(new URLSearchParams())).rejects.toThrow();
  });

  it('propagates 502 Bad Gateway on detail request as PoiApiError', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      headers: { get: () => 'application/problem+json' },
      json: async () => ({ status: 502, title: 'Không thể kết nối máy chủ khám phá.' }),
    });

    await expect(fetchPoiDetail('1')).rejects.toThrow();
  });

  it('propagates network failure as error without silently substituting fixtures', async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(fetchPois(new URLSearchParams())).rejects.toThrow('Không thể kết nối máy chủ khám phá.');
    await expect(fetchPoiDetail('1')).rejects.toThrow('Không thể kết nối máy chủ khám phá.');
  });

  it('propagates AbortError without converting to sample results', async () => {
    const abortErr = new DOMException('The user aborted a request.', 'AbortError');
    global.fetch = vi.fn().mockRejectedValue(abortErr);

    await expect(fetchPois(new URLSearchParams())).rejects.toThrow('The user aborted a request.');
  });

  it('returns demo fixtures in development mode only when NEXT_PUBLIC_ENABLE_DEMO_FIXTURES is explicitly true', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    process.env.NEXT_PUBLIC_ENABLE_DEMO_FIXTURES = 'true';

    const paged = await fetchPois(new URLSearchParams());
    expect(paged.items.length).toBeGreaterThan(0);
    expect(paged.items[0].name).toBeTruthy();

    const detail = await fetchPoiDetail('1');
    expect(detail.id).toBe(1);
    expect(detail.name).toBe('Bãi biển Mỹ Khê');
  });

  it('strictly ignores NEXT_PUBLIC_ENABLE_DEMO_FIXTURES in production mode', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    process.env.NEXT_PUBLIC_ENABLE_DEMO_FIXTURES = 'true';

    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      headers: { get: () => 'application/problem+json' },
      json: async () => ({ status: 503, title: 'Dịch vụ khám phá chưa được cấu hình.' }),
    });

    await expect(fetchPois(new URLSearchParams())).rejects.toThrow();
    await expect(fetchPoiDetail('1')).rejects.toThrow();
  });
});

describe('TM-248 POI city and recommendation parsing', () => {
  const summary = {
    id: 42,
    name: 'Mỹ Khê',
    categoryId: 3,
    categoryName: 'Bãi biển',
    latitude: 16.061,
    longitude: 108.246,
    address: null,
    indoorOutdoor: 'Outdoor',
    averageVisitDurationMinutes: 90,
    hasShelter: false,
    averageRating: 4.5,
    reviewCount: 12,
    thumbnailUrl: null,
    distanceKm: null,
    isOpenNow: true,
  };

  it('loads a single authenticated, uncached discovery page with match metadata', async () => {
    const response = {
      page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPreferences: true, personalizedCount: 1,
      items: [{ ...summary, recommendationReason: 'Bạn thích biển', isHighlight: true,
        estimatedVisitCost: 0, costKind: 'AdmissionTicket', hoursReliability: 'unknown' }],
    };
    const request = vi.fn().mockResolvedValue({ status: 200, json: async () => response });
    vi.stubGlobal('fetch', request);
    try {
      const result = await fetchDiscovery(new URLSearchParams('feed=personalized&style=nature'), 'traveler');
      expect(result).toMatchObject(response);
      expect(request).toHaveBeenCalledWith(expect.stringContaining('/pois/discover?feed=personalized&style=nature'),
        expect.objectContaining({ cache: 'no-store', headers: expect.objectContaining({ Authorization: 'Bearer traveler' }) }));
    } finally { vi.unstubAllGlobals(); }
  });

  it('keeps city and today opening hours when the backend sends them and tolerates older backends', () => {
    const page = parsePagedPois({
      page: 1,
      pageSize: 20,
      totalCount: 2,
      totalPages: 1,
      items: [
        {
          ...summary,
          city: 'Đà Nẵng',
          todayOpeningHours: { dayOfWeek: 2, openTime: '08:00:00', closeTime: '22:00:00', isClosed: false },
        },
        { ...summary, id: 43 },
      ],
    });

    expect(page.items[0].city).toBe('Đà Nẵng');
    expect(page.items[0].todayOpeningHours?.closeTime).toBe('22:00:00');
    expect(page.items[1].city).toBeNull();
    expect(page.items[1].todayOpeningHours).toBeNull();
  });

  it('parses the city options and rejects malformed ones', () => {
    expect(
      parsePoiCities([{ city: 'Huế', poiCount: 7, centerLatitude: 16.46, centerLongitude: 107.59 }]),
    ).toEqual([{ city: 'Huế', poiCount: 7, centerLatitude: 16.46, centerLongitude: 107.59 }]);
    expect(() => parsePoiCities([{ city: 'Huế' }])).toThrow('Dữ liệu thành phố không hợp lệ.');
    expect(() => parsePoiCities({})).toThrow('Dữ liệu thành phố không hợp lệ.');
  });

  it('parses AI recommendations with their reason and opening state', () => {
    const result = parsePoiRecommendations({
      items: [
        {
          poiId: 5,
          name: 'Bà Nà Hills',
          categoryName: 'Entertainment',
          thumbnailUrl: null,
          distanceKm: 4.2,
          estimatedVisitCost: 900000,
          averageRating: 4.6,
          recommendationReason: 'Phù hợp với sở thích Giải trí của bạn',
          city: 'Đà Nẵng',
          isOpenNow: true,
          todayOpeningHours: { dayOfWeek: 2, openTime: '08:00:00', closeTime: '17:00:00', isClosed: false },
        },
      ],
      totalAvailable: 1,
    });

    expect(result[0]).toMatchObject({
      poiId: 5,
      recommendationReason: 'Phù hợp với sở thích Giải trí của bạn',
      isOpenNow: true,
    });
    expect(() => parsePoiRecommendations({ items: [{ poiId: 'x' }] })).toThrow(
      'Dữ liệu gợi ý địa điểm không hợp lệ.',
    );
  });

  it('keeps the verification flag only when the backend sends it', () => {
    const base = {
      id: 1,
      name: 'Asia Park',
      description: null,
      status: 'Active',
      categoryId: 1,
      categoryName: 'Entertainment',
      latitude: 16.04,
      longitude: 108.22,
      address: null,
      indoorOutdoor: 'Mixed',
      averageVisitDurationMinutes: 180,
      hasShelter: true,
      scenicScore: null,
      photoRating: null,
      averageRating: null,
      reviewCount: 0,
      isOpenNow: false,
      openingHours: [],
      photos: [],
      tags: [],
      createdAtUtc: '2026-12-01T00:00:00Z',
      updatedAtUtc: '2026-12-01T00:00:00Z',
    };

    expect(parsePoiDetail({ ...base, isVerified: false }).isVerified).toBe(false);
    expect(parsePoiDetail({ ...base, isVerified: true }).isVerified).toBe(true);
    expect(parsePoiDetail(base).isVerified).toBeUndefined();
    expect(parsePoiDetail({ ...base, openingHoursStatus: 'Estimated' }).openingHoursStatus).toBe('Estimated');
    expect(parsePoiDetail({ ...base, openingHoursStatus: 'Maybe' }).openingHoursStatus).toBeUndefined();
    expect(parsePoiDetail(base).openingHoursStatus).toBeUndefined();
  });

  it('reads the lunch breaks, the upcoming special days and the break state (UC-52 batch D)', () => {
    const base = {
      id: 1, name: 'Bảo tàng', description: null, status: 'Active', categoryId: 1, categoryName: 'Museum',
      latitude: 16, longitude: 108, address: null, indoorOutdoor: 'Indoor', averageVisitDurationMinutes: 60,
      hasShelter: true, scenicScore: null, photoRating: null, averageRating: null, reviewCount: 0, isOpenNow: false,
      openingHours: [], photos: [], tags: [], createdAtUtc: '2026-12-01T00:00:00Z', updatedAtUtc: '2026-12-01T00:00:00Z',
    };

    const detail = parsePoiDetail({
      ...base,
      isOnBreakNow: true,
      openingBreaks: [{ dayOfWeek: 2, breakStart: '11:30:00', breakEnd: '13:30:00' }, { dayOfWeek: 3 }],
      upcomingOpeningExceptions: [
        { date: '2027-02-06', isClosed: true, openTime: null, closeTime: null, note: ' Tết ' },
        { date: '2027-02-07', isClosed: false, openTime: null, closeTime: null, note: null },
      ],
    });

    expect(detail.isOnBreakNow).toBe(true);
    expect(detail.openingBreaks).toEqual([{ dayOfWeek: 2, breakStart: '11:30:00', breakEnd: '13:30:00' }]);
    expect(detail.upcomingOpeningExceptions).toEqual([
      { date: '2027-02-06', isClosed: true, openTime: null, closeTime: null, note: 'Tết' },
    ]);
    expect(parsePoiDetail(base).openingBreaks).toBeUndefined();
  });

  it('requests the city list through the same-origin proxy', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([{ city: 'Huế', poiCount: 3, centerLatitude: 16.4, centerLongitude: 107.6 }]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const cities = await fetchPoiCities();

    expect(fetchMock.mock.calls[0][0]).toBe('/api/pois/cities');
    expect(cities[0].city).toBe('Huế');
    vi.unstubAllGlobals();
  });
});
