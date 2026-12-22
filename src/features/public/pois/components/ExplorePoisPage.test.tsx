import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PoiApiError } from '../types/poi';
import {
  fetchPoiCategories,
  fetchPoiCities,
  fetchNearbyCity,
  fetchDiscovery,
  fetchPois,
} from '../services/poiApi';
import { getPoiCategoryLabel } from '../utils/poiCategoryVisuals';
import { ExplorePoisPage } from './ExplorePoisPage';

vi.mock('./PoiMapboxView', () => ({
  PoiMapboxView: ({ items }: { items: { id: number }[] }) => (
    <div data-testid="mapbox-gl-container">
      <div data-testid="map-ids">{items.map(item => item.id).join(',')}</div>
    </div>
  ),
}));

const push = vi.fn();
const replace = vi.fn();
let currentSearch = '';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace }),
  useSearchParams: () => new URLSearchParams(currentSearch),
}));

vi.mock('@/components/navigation/PublicNavigation', () => ({
  PublicNavigation: () => <div data-testid="public-navigation" />,
}));

vi.mock('../services/poiApi', () => ({
  fetchPois: vi.fn(),
  fetchPoiCategories: vi.fn(),
  fetchPoiCities: vi.fn(),
  fetchNearbyCity: vi.fn(),
  fetchDiscovery: vi.fn(),
}));

const session = vi.hoisted(() => ({ role: null as string | null }));

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () =>
    session.role
      ? { status: 'authenticated', context: { userId: 1, role: session.role, accessToken: 'tok' } }
      : { status: 'unauthenticated', context: null },
}));

const mockCities = [
  { city: 'Đà Nẵng', poiCount: 120, centerLatitude: 16.06, centerLongitude: 108.22 },
  { city: 'Hội An', poiCount: 40, centerLatitude: 15.88, centerLongitude: 108.33 },
  { city: 'Huế', poiCount: 30, centerLatitude: 16.46, centerLongitude: 107.59 },
];

const mockCategories = [
  { id: 2, name: 'Biển & Đảo', poiCount: 42 },
  { id: 1, name: 'Tâm linh & Tôn giáo', poiCount: 15 },
];

const mockData = {
  page: 1,
  pageSize: 20,
  totalCount: 2,
  totalPages: 1,
  items: [
    {
      id: 1,
      name: 'Bãi biển Mỹ Khê',
      categoryId: 2,
      categoryName: 'Biển & Đảo',
      latitude: 16.0597,
      longitude: 108.2435,
      address: 'Đường Võ Nguyên Giáp, Đà Nẵng',
      indoorOutdoor: 'Outdoor' as const,
      averageVisitDurationMinutes: 120,
      hasShelter: false,
      averageRating: 4.7,
      reviewCount: 320,
      thumbnailUrl: 'https://example.com/mykhe.jpg',
      distanceKm: 2.5,
      isOpenNow: true,
      city: 'Đà Nẵng',
      todayOpeningHours: { dayOfWeek: 2, openTime: '08:00:00', closeTime: '22:00:00', isClosed: false },
    },
    {
      id: 2,
      name: 'Chùa Linh Ứng',
      categoryId: 1,
      categoryName: 'Tâm linh & Tôn giáo',
      latitude: 16.1005,
      longitude: 108.2778,
      address: 'Bán đảo Sơn Trà, Đà Nẵng',
      indoorOutdoor: 'Mixed' as const,
      averageVisitDurationMinutes: 90,
      hasShelter: true,
      averageRating: 4.8,
      reviewCount: 540,
      thumbnailUrl: null,
      distanceKm: 8.1,
      isOpenNow: false,
    },
  ],
};

describe('ExplorePoisPage', () => {
  beforeEach(() => {
    push.mockClear();
    replace.mockClear();
    currentSearch = '';
    vi.mocked(fetchPois).mockReset();
    vi.mocked(fetchPois).mockResolvedValue(mockData);
    vi.mocked(fetchPoiCategories).mockReset();
    vi.mocked(fetchPoiCategories).mockResolvedValue(mockCategories);
    vi.mocked(fetchPoiCities).mockReset();
    vi.mocked(fetchPoiCities).mockResolvedValue(mockCities);
    vi.mocked(fetchDiscovery).mockReset();
    vi.mocked(fetchDiscovery).mockResolvedValue({
      ...mockData, hasPreferences: true, personalizedCount: 1,
      items: [{ ...mockData.items[1], recommendationReason: 'Phù hợp với sở thích văn hóa của bạn' }, mockData.items[0]],
    });
    session.role = null;
    vi.mocked(fetchNearbyCity).mockResolvedValue(null);
  });

  it('localizes canonical POI category names without guessing unknown category labels', () => {
    expect(getPoiCategoryLabel('Beach')).toBe('Bãi biển');
    expect(getPoiCategoryLabel('Culture')).toBe('Văn hóa');
    expect(getPoiCategoryLabel('Food & Drink')).toBe('Ẩm thực');
    expect(getPoiCategoryLabel('Museum')).toBe('Bảo tàng');
    expect(getPoiCategoryLabel('Natural attraction')).toBe('Điểm tham quan tự nhiên');
    expect(getPoiCategoryLabel('Nature')).toBe('Thiên nhiên');
    expect(getPoiCategoryLabel('Theme park')).toBe('Công viên chủ đề');
    expect(getPoiCategoryLabel('Water park')).toBe('Công viên nước');
    expect(getPoiCategoryLabel('Danh lam & Di sản')).toBe('Danh lam & Di sản');
    expect(getPoiCategoryLabel('Custom category')).toBe('Custom category');
  });

  it('renders loaded POI items and displays result count', async () => {
    render(<ExplorePoisPage />);
    expect((await screen.findAllByText('Bãi biển Mỹ Khê')).length).toBeGreaterThan(0);
    expect(screen.getByText('Chùa Linh Ứng')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Khám phá 2 địa điểm' })).toBeTruthy();
    expect(within(screen.getByTestId('poi-card-1')).getByText(/^(Đang mở cửa|Sắp đóng cửa)$/)).toBeTruthy();
    expect(within(screen.getByTestId('poi-card-2')).getByText('Chưa rõ giờ mở cửa')).toBeTruthy();
  });

  it('retries failed categories without reloading the POI results', async () => {
    vi.mocked(fetchPoiCategories).mockRejectedValueOnce(new Error('503'));
    render(<ExplorePoisPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Bộ lọc thêm' }));
    expect(await screen.findByText('Chưa tải được danh mục.')).toBeTruthy();
    expect(screen.getByText('Chùa Linh Ứng')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại danh mục' }));
    expect(await screen.findByRole('button', { name: 'Biển & Đảo' })).toBeTruthy();
    expect(screen.queryByText('Chưa tải được danh mục.')).toBeNull();
    expect(fetchPoiCategories).toHaveBeenCalledTimes(2);
    expect(fetchPois).toHaveBeenCalledTimes(1);
  });

  it('shows Vietnamese category labels for canonical API names in chips and cards', async () => {
    vi.mocked(fetchPoiCategories).mockResolvedValue([{ id: 2, name: 'Beach', poiCount: 42 }]);
    vi.mocked(fetchPois).mockResolvedValue({
      ...mockData,
      items: mockData.items.map((poi) => ({ ...poi, categoryName: 'Beach' })),
    });

    render(<ExplorePoisPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Bộ lọc thêm' }));

    expect((await screen.findAllByText('Bãi biển')).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('Beach')).toBeNull();
  });

  it('submits search only after the form is submitted', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    fireEvent.change(screen.getByLabelText('Tìm kiếm địa điểm'), {
      target: { value: 'Sơn Trà' },
    });
    expect(push).not.toHaveBeenCalled();

    fireEvent.submit(screen.getByRole('search'));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/pois?search=S%C6%A1n+Tr%C3%A0'));
  });

  it('does not navigate or enter loading when submitting the active search query', async () => {
    currentSearch = 'search=S%C6%A1n+Tr%C3%A0';
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    fireEvent.submit(screen.getByRole('search'));

    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByText('Đang cập nhật…')).toBeNull();
  });

  it('does not navigate or enter loading when selecting the active all-cities tab', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    fireEvent.click(await screen.findByRole('button', { name: 'Tất cả' }));

    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByText('Đang cập nhật…')).toBeNull();
  });

  it('does not navigate or enter loading when resetting already-default filters', async () => {
    vi.mocked(fetchPois).mockResolvedValue({
      page: 1,
      pageSize: 20,
      totalCount: 0,
      totalPages: 0,
      items: [],
    });

    render(<ExplorePoisPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Đặt lại tìm kiếm và bộ lọc' }));

    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByText('Đang cập nhật…')).toBeNull();
  });

  it('shows loading for a changed query and clears it after the new request completes', async () => {
    let resolveNext: (value: typeof mockData) => void = () => undefined;
    vi.mocked(fetchPois)
      .mockResolvedValueOnce(mockData)
      .mockImplementationOnce(() => new Promise((resolve) => { resolveNext = resolve; }));
    const view = render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    fireEvent.change(screen.getByLabelText('Tìm kiếm địa điểm'), { target: { value: 'Sơn Trà' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(screen.getByText('Đang cập nhật…')).toBeTruthy();

    currentSearch = 'search=S%C6%A1n+Tr%C3%A0';
    view.rerender(<ExplorePoisPage />);
    resolveNext(mockData);

    await waitFor(() => expect(screen.queryByText('Đang cập nhật…')).toBeNull());
  });

  it('shows client validation error when search exceeds 200 characters', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    const longSearch = 'a'.repeat(201);
    fireEvent.change(screen.getByLabelText('Tìm kiếm địa điểm'), {
      target: { value: longSearch },
    });
    fireEvent.submit(screen.getByRole('search'));

    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('Từ khóa tìm kiếm không được vượt quá 200 ký tự.');
  });

  it('uses unified discovery tabs without a duplicate sort dropdown', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    expect(screen.queryByLabelText('Sắp xếp địa điểm')).toBeNull();
    const discoveryTabs = screen.getByRole('group', { name: 'Danh sách khám phá' });
    fireEvent.click(within(discoveryTabs).getByRole('button', { name: 'Yêu thích' }));

    await waitFor(() => expect(push).toHaveBeenCalledWith('/pois?feed=favorites'));
  });

  it('renders live categories and filters when selecting a category tab', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    fireEvent.click(await screen.findByRole('button', { name: 'Bộ lọc thêm' }));
    const beachTab = await screen.findByRole('button', { name: 'Biển & Đảo' });
    fireEvent.click(beachTab);

    await waitFor(() => expect(push).toHaveBeenCalledWith('/pois?categoryId=2'));
  });

  it('toggles openNow filter when clicking the openNow button', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    const openNowBtn = screen.getByRole('button', { name: /Lọc đang mở cửa/i });
    fireEvent.click(openNowBtn);

    await waitFor(() => expect(push).toHaveBeenCalledWith('/pois?openNow=true'));
  });

  it('consumes the public first page without a duplicate browser request', async () => {
    render(<ExplorePoisPage initialPage={Promise.resolve(mockData)} />);
    await screen.findAllByText('Bãi biển Mỹ Khê');
    expect(fetchPois).not.toHaveBeenCalled();
  });

  it('keeps an explicit all-cities choice while a location lookup is pending', async () => {
    let finish!: (city: typeof mockCities[number]) => void;
    vi.mocked(fetchNearbyCity).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    vi.stubGlobal('navigator', { ...navigator, geolocation: {
      getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 16, longitude: 108 } } as GeolocationPosition),
    } });
    render(<ExplorePoisPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Bật định vị' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tất cả' }));
    finish(mockCities[0]);
    await Promise.resolve();
    expect(replace).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('only prefetches the next page near pagination and reuses it on navigation', async () => {
    let intersect: (() => void) | undefined;
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        intersect = () => callback([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    });
    try {
      vi.mocked(fetchPois).mockImplementation(async query => ({
        ...mockData, totalCount: 60, totalPages: 3, page: Number(query.get('page')),
      }));
      const view = render(<ExplorePoisPage />);
      await screen.findAllByText('Bãi biển Mỹ Khê');
      expect(fetchPois).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(intersect).toBeTypeOf('function'));
      intersect!();
      await waitFor(() => expect(fetchPois).toHaveBeenCalledTimes(2));
      expect(vi.mocked(fetchPois).mock.calls[1][0].get('page')).toBe('2');
      currentSearch = 'page=2';
      view.rerender(<ExplorePoisPage />);
      await waitFor(() =>
        expect(within(view.container).getAllByRole('button', { name: '2' })[0].getAttribute('aria-current')).toBe('page'),
      );
      expect(within(view.container).queryByLabelText('Số địa điểm mỗi trang')).toBeNull();
      expect(within(view.container).queryByText(/Đang hiển thị \d+/)).toBeNull();
      expect(fetchPois).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('handles pagination navigation', async () => {
    vi.mocked(fetchPois).mockResolvedValue({
      page: 1,
      pageSize: 20,
      totalCount: 45,
      totalPages: 3,
      items: mockData.items,
    });

    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    const nextBtn = screen.getAllByRole('button', { name: 'Sau' })[0];
    fireEvent.click(nextBtn);

    await waitFor(() => expect(push).toHaveBeenCalledWith('/pois?page=2'));
  });

  it('keeps the Mapbox panel and mobile map toggle mounted', async () => {
    render(<ExplorePoisPage />);
    expect(await screen.findByRole('complementary', { name: 'Bản đồ địa lý khám phá địa điểm' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '⌖ Bản đồ' })).toBeTruthy();
    expect(screen.getAllByTestId(/^poi-card-/)).toHaveLength(2);
  });

  it('defers the map on a narrow screen until the map tab is opened', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');
    expect(screen.queryByTestId('mapbox-gl-container')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '⌖ Bản đồ' }));
    expect(await screen.findByTestId('mapbox-gl-container')).toBeTruthy();
  });

  it('waits for the first POI response before loading the desktop map', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    try {
      const { unmount } = render(<ExplorePoisPage />);
      expect(screen.queryByTestId('mapbox-gl-container')).toBeNull();
      expect(await screen.findByTestId('mapbox-gl-container')).toBeTruthy();
      unmount();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('switches between list and map view modes', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    const mapBtn = screen.getByRole('button', { name: '⌖ Bản đồ' });
    fireEvent.click(mapBtn);
    expect(mapBtn.getAttribute('aria-pressed')).toBe('true');

    const listBtn = screen.getByRole('button', { name: '☷ Danh sách' });
    fireEvent.click(listBtn);
    expect(listBtn.getAttribute('aria-pressed')).toBe('true');
  });

  it('chooses the detected city when permission is already granted', async () => {
    vi.stubGlobal('navigator', { ...navigator,
      permissions: { query: async () => ({ state: 'granted' }) },
      geolocation: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 16, longitude: 108 } } as GeolocationPosition) },
    });
    vi.mocked(fetchNearbyCity).mockResolvedValue(mockCities[0]);
    render(<ExplorePoisPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/pois?city=%C4%90%C3%A0+N%E1%BA%B5ng'));
    vi.unstubAllGlobals();
  });

  it('preserves manual Hội An URL when mount-time geolocation auto-runs in Đà Nẵng', async () => {
    session.role = 'Traveler';
    currentSearch = 'city=H%E1%BB%99i+An';
    vi.stubGlobal('navigator', { ...navigator,
      permissions: { query: async () => ({ state: 'granted' }) },
      geolocation: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 16, longitude: 108 } } as GeolocationPosition) },
    });
    vi.mocked(fetchNearbyCity).mockResolvedValue(mockCities[0]);
    render(<ExplorePoisPage />);
    await screen.findByText(/Đã bật vị trí/);
    await waitFor(() => expect(vi.mocked(fetchDiscovery).mock.calls.at(-1)?.[0].get('city')).toBe('Hội An'));
    expect(vi.mocked(fetchDiscovery).mock.calls.at(-1)?.[0].has('maxDistanceKm')).toBe(false);
    expect(replace).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('jumps city filter from Hội An to Đà Nẵng when user explicitly enables geolocation and keeps GPS on filter reset', async () => {
    session.role = 'Traveler';
    currentSearch = 'city=H%E1%BB%99i+An';
    vi.stubGlobal('navigator', { ...navigator,
      geolocation: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 16.06, longitude: 108.22 } } as GeolocationPosition) },
    });
    vi.mocked(fetchNearbyCity).mockResolvedValue(mockCities[0]);
    render(<ExplorePoisPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Bật định vị' }));
    await screen.findByText(/Đã bật vị trí/);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/pois?city=%C4%90%C3%A0+N%E1%BA%B5ng'));
    const toolbar = screen.getByRole('region', { name: 'Tìm kiếm và lọc địa điểm' });
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(screen.getByRole('button', { name: 'Đã bật vị trí' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Bán kính tìm kiếm' })).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it('jumps to detected city when clicking Bật định vị after previously selecting Tất cả', async () => {
    vi.stubGlobal('navigator', { ...navigator,
      geolocation: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 16.06, longitude: 108.22 } } as GeolocationPosition) },
    });
    vi.mocked(fetchNearbyCity).mockResolvedValue(mockCities[0]);
    render(<ExplorePoisPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tất cả' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bật định vị' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/pois?city=%C4%90%C3%A0+N%E1%BA%B5ng'));
    vi.unstubAllGlobals();
  });

  it('detects user city when switching to Gần bạn feed', async () => {
    vi.stubGlobal('navigator', { ...navigator,
      geolocation: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 16.06, longitude: 108.22 } } as GeolocationPosition) },
    });
    vi.mocked(fetchNearbyCity).mockResolvedValue(mockCities[0]);
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');
    fireEvent.click(screen.getByRole('button', { name: 'Gần bạn' }));
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/pois?feed=nearby&city=%C4%90%C3%A0+N%E1%BA%B5ng&sort=distance'),
    );
    vi.unstubAllGlobals();
  });

  it('falls back to loaded cities when fetchNearbyCity fails', async () => {
    vi.stubGlobal('navigator', { ...navigator,
      geolocation: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 16.06, longitude: 108.22 } } as GeolocationPosition) },
    });
    vi.mocked(fetchNearbyCity).mockRejectedValueOnce(new Error('network error'));
    render(<ExplorePoisPage />);
    await screen.findByRole('group', { name: 'Thành phố' });
    fireEvent.click(screen.getByRole('button', { name: 'Bật định vị' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/pois?city=%C4%90%C3%A0+N%E1%BA%B5ng'));
    vi.unstubAllGlobals();
  });

  it('handles GPS geolocation success and enables radius & nearby filter', async () => {
    const mockGeolocation = {
      getCurrentPosition: vi.fn((success) =>
        success({
          coords: { latitude: 16.0544, longitude: 108.2022 },
        }),
      ),
    };
    vi.stubGlobal('navigator', { ...navigator, geolocation: mockGeolocation });

    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    const gpsBtn = screen.getByRole('button', { name: 'Bật định vị' });
    fireEvent.click(gpsBtn);

    expect((await screen.findAllByText(/Đã bật vị trí/i)).length).toBe(1);
    expect(screen.queryByRole('button', { name: 'Tắt định vị' })).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Bán kính tìm kiếm' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Đã bật vị trí' }));
    expect(screen.getByRole('button', { name: 'Bật định vị' })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Bán kính tìm kiếm' })).toBeNull();
  });

  it('does not duplicate the selected city as a redundant filter chip', async () => {
    currentSearch = 'city=%C4%90%C3%A0+N%E1%BA%B5ng';
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    const toolbar = screen.getByRole('region', { name: 'Tìm kiếm và lọc địa điểm' });
    expect(within(toolbar).queryByRole('button', { name: 'Bỏ bộ lọc Đà Nẵng' })).toBeNull();
    expect(within(toolbar).getByRole('button', { name: 'Xóa bộ lọc' })).toBeTruthy();
  });

  it('handles GPS geolocation denied gracefully without breaking browsing', async () => {
    const mockGeolocation = {
      getCurrentPosition: vi.fn((_success, error) =>
        error({ code: 1, message: 'User denied Geolocation' }),
      ),
    };
    vi.stubGlobal('navigator', { ...navigator, geolocation: mockGeolocation });

    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    const gpsBtn = screen.getByRole('button', { name: 'Bật định vị' });
    fireEvent.click(gpsBtn);

    expect(await screen.findByText(/Quyền vị trí đang tắt/i)).toBeTruthy();
  });

  it('renders backend validation error alert on 400 Bad Request', async () => {
    vi.mocked(fetchPois).mockRejectedValue(
      new PoiApiError('Bad Request', 400, {
        status: 400,
        title: 'Validation Error',
        errors: { maxDistanceKm: ['Bán kính không hợp lệ mà không có tọa độ.'] },
      }),
    );

    render(<ExplorePoisPage />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Bán kính không hợp lệ mà không có tọa độ.');
  });

  it('renders network error state on connection failure and allows retry', async () => {
    vi.mocked(fetchPois)
      .mockRejectedValueOnce(new Error('Network failure'))
      .mockResolvedValueOnce(mockData);

    render(<ExplorePoisPage />);
    expect(await screen.findByText('Không thể tải danh sách địa điểm')).toBeTruthy();

    const retryBtn = screen.getByRole('button', { name: 'Thử lại kết nối' });
    fireEvent.click(retryBtn);

    expect((await screen.findAllByText('Bãi biển Mỹ Khê')).length).toBeGreaterThan(0);
  });

  it('provides an actionable reset for empty results', async () => {
    currentSearch = 'search=kh%C3%B4ng-c%C3%B3';
    vi.mocked(fetchPois).mockResolvedValue({
      page: 1,
      pageSize: 20,
      totalCount: 0,
      totalPages: 0,
      items: [],
    });

    render(<ExplorePoisPage />);
    const resetBtn = await screen.findByRole('button', { name: 'Đặt lại tìm kiếm và bộ lọc' });
    fireEvent.click(resetBtn);
    expect(push).toHaveBeenCalledWith('/pois');
  });
  it('synchronizes card selection state when a card is clicked', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    const card1 = screen.getByTestId('poi-card-1');
    const card2 = screen.getByTestId('poi-card-2');

    // First card is initially selected by default
    expect(card1.getAttribute('data-selected')).toBe('true');
    expect(card2.getAttribute('data-selected')).toBe('false');

    // Clicking card2 updates selection without navigating away
    fireEvent.click(card2);
    expect(card2.getAttribute('data-selected')).toBe('true');
    expect(card1.getAttribute('data-selected')).toBe('false');
    expect(push).not.toHaveBeenCalled();
  });

  it('renders the 42/58 split view layout container on desktop', async () => {
    const { container } = render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    const splitGrid = container.querySelector('.lg\\:grid-cols-\\[minmax\\(0\\,42fr\\)_minmax\\(0\\,58fr\\)\\]');
    expect(splitGrid).toBeTruthy();
  });

  it('shows city tabs with their counts and filters by the chosen city', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    const tabs = await screen.findByRole('group', { name: 'Thành phố' });
    expect(tabs.textContent).toContain('Đà Nẵng');
    expect(tabs.textContent).toContain('Hội An');
    expect(tabs.textContent).toContain('Huế');

    fireEvent.click(screen.getByRole('button', { name: 'Hội An' }));

    await waitFor(() => expect(push).toHaveBeenCalledWith('/pois?city=H%E1%BB%99i+An'));
  });

  it('names the selected city in the result heading', async () => {
    currentSearch = 'city=%C4%90%C3%A0+N%E1%BA%B5ng';
    render(<ExplorePoisPage />);

    expect(
      await screen.findByRole('heading', { name: '2 địa điểm tại Đà Nẵng' }),
    ).toBeTruthy();
    expect(vi.mocked(fetchPois).mock.calls[0][0].get('city')).toBe('Đà Nẵng');
    expect(screen.getByRole('button', { name: 'Đà Nẵng' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('hides the category chips until the optional extra filters are opened', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    expect(screen.queryByRole('button', { name: 'Biển & Đảo' })).toBeNull();

    const toggle = screen.getByRole('button', { name: 'Bộ lọc thêm' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: 'Biển & Đảo' })).toBeTruthy();
  });

  it('keeps the category chips open while a category filter is active', async () => {
    currentSearch = 'categoryId=2';
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    expect(await screen.findByRole('button', { name: 'Biển & Đảo' })).toBeTruthy();
  });

  it('numbers the places by rank and shows the opening state with today hours', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    expect(screen.getByTestId('poi-rank-1').textContent).toBe('1');
    expect(screen.getByTestId('poi-rank-2').textContent).toBe('2');
    expect(screen.getByText('Đóng lúc 22:00')).toBeTruthy();
  });

  it('does not number the places when they are sorted by name', async () => {
    currentSearch = 'sort=name';
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    expect(screen.queryByTestId('poi-rank-1')).toBeNull();
  });

  it('continues the rank numbers on later pages', async () => {
    currentSearch = 'page=2';
    vi.mocked(fetchPois).mockResolvedValue({ ...mockData, page: 2, totalCount: 22, totalPages: 2 });
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    expect(screen.getByTestId('poi-rank-21').textContent).toBe('21');
  });

  it('shows the review count with the stars without repeating the popularity summary line', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    expect(screen.getByText('4.7')).toBeTruthy();
    expect(screen.getByText('(320)')).toBeTruthy();
    expect(screen.queryByText('Nổi bật tại Đà Nẵng: ★ 4.7 từ 320 đánh giá')).toBeNull();
  });

  it('ranks matches inside the only list with the same filters and no duplicate picks', async () => {
    session.role = 'Traveler';
    currentSearch = 'city=Huế&categoryId=2&openNow=true';
    render(<ExplorePoisPage />);
    await screen.findByText('Phù hợp với sở thích văn hóa của bạn');
    expect(screen.getAllByTestId(/^poi-card-/).map(el => el.id)).toEqual(['poi-card-2', 'poi-card-1']);
    expect(screen.queryByText('Gợi ý dành cho bạn')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '⌖ Bản đồ' }));
    expect((await screen.findByTestId('map-ids')).textContent).toBe('2,1');
    expect(screen.queryByTestId(/^poi-recommendation-/)).toBeNull();
    expect(fetchPois).not.toHaveBeenCalled();
    const [[query, token]] = vi.mocked(fetchDiscovery).mock.calls;
    expect(Object.fromEntries(query)).toMatchObject({ feed: 'personalized', city: 'Huế', openNow: 'true', categoryId: '2' });
    expect(token).toBe('tok');
    expect(screen.getByRole('button', { name: 'Dành cho bạn' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('does not render the redundant style dropdown alongside category filters', async () => {
    session.role = 'Traveler';
    currentSearch = 'city=Huế';
    render(<ExplorePoisPage />);
    await screen.findByText('Phù hợp với sở thích văn hóa của bạn');
    expect(screen.queryByRole('combobox', { name: 'Phong cách khám phá' })).toBeNull();
  });

  it('defaults to popular and offers preferences when the profile is empty', async () => {
    session.role = 'Traveler';
    currentSearch = 'city=Huế';
    vi.mocked(fetchDiscovery).mockResolvedValue({ ...mockData, hasPreferences: false, personalizedCount: 0 });
    render(<ExplorePoisPage />);
    expect((await screen.findByRole('link', { name: 'Cập nhật sở thích' })).getAttribute('href')).toBe('/account/preferences');
    expect(screen.getByRole('button', { name: 'Nổi bật' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps a public list for travelers without a city and for guests', async () => {
    session.role = 'Traveler';
    const view = render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');
    expect(fetchDiscovery).not.toHaveBeenCalled();
    session.role = null;
    currentSearch = 'city=Huế&feed=personalized';
    view.rerender(<ExplorePoisPage />);
    await screen.findByRole('heading', { name: '2 địa điểm tại Huế' });
    expect(fetchDiscovery).not.toHaveBeenCalled();
  });

  it('uses favorite-only results and clears private data on logout', async () => {
    session.role = 'Traveler';
    currentSearch = 'feed=favorites';
    vi.mocked(fetchDiscovery).mockResolvedValue({ ...mockData, totalCount: 1, items: [{ ...mockData.items[0], name: 'Điểm riêng' }] });
    const view = render(<ExplorePoisPage />);
    await screen.findByText('Điểm riêng');
    expect(vi.mocked(fetchDiscovery).mock.calls[0][0].get('feed')).toBe('favorites');
    session.role = null;
    view.rerender(<ExplorePoisPage />);
    expect(screen.queryByText('Điểm riêng')).toBeNull();
    expect((await screen.findByRole('link', { name: 'Đăng nhập' })).getAttribute('href')).toContain('/sign-in');
    expect(fetchPois).not.toHaveBeenCalled();
  });

  it('falls back to the public list on discovery failure and can retry', async () => {
    session.role = 'Traveler';
    currentSearch = 'city=Huế';
    vi.mocked(fetchDiscovery).mockRejectedValueOnce(new Error('offline'));
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại gợi ý' }));
    await screen.findByText('Phù hợp với sở thích văn hóa của bạn');
    expect(fetchDiscovery).toHaveBeenCalledTimes(2);
  });

  it('invites guests to sign in from "Dành cho bạn" without loading personal data', async () => {
    currentSearch = 'city=Huế';
    render(<ExplorePoisPage />);
    await screen.findByRole('heading', { name: '2 địa điểm tại Huế' });
    push.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Dành cho bạn' }));

    expect(push).toHaveBeenCalledTimes(1);
    const target = push.mock.calls[0][0] as string;
    expect(target.startsWith('/sign-in?returnUrl=')).toBe(true);
    const returnUrl = new URL(decodeURIComponent(target.split('returnUrl=')[1]), 'https://tripmate.test');
    expect(returnUrl.pathname).toBe('/pois');
    expect(returnUrl.searchParams.get('feed')).toBe('personalized');
    expect(returnUrl.searchParams.get('city')).toBe('Huế');
    expect(fetchDiscovery).not.toHaveBeenCalled();
  });

  it('does not offer "Dành cho bạn" to signed-in roles other than Traveler', async () => {
    session.role = 'TourOperator';
    currentSearch = 'city=Huế';
    render(<ExplorePoisPage />);
    await screen.findByRole('heading', { name: '2 địa điểm tại Huế' });
    expect(screen.queryByRole('button', { name: 'Dành cho bạn' })).toBeNull();
  });

  it('renders the personalized count summary in bold and omits "Không quan tâm" on promoted places', async () => {
    session.role = 'Traveler';
    currentSearch = 'city=Huế';
    render(<ExplorePoisPage />);

    const summary = await screen.findByText('1 địa điểm phù hợp được xếp trước.');
    expect(summary.tagName).toBe('STRONG');
    expect(summary.className).toContain('font-bold');
    expect(screen.queryByRole('button', { name: /Không quan tâm/ })).toBeNull();
  });

  it('keeps browsing working when the city list is unavailable', async () => {
    vi.mocked(fetchPoiCities).mockRejectedValue(new Error('not deployed'));
    render(<ExplorePoisPage />);

    expect((await screen.findAllByText('Bãi biển Mỹ Khê')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('group', { name: 'Thành phố' })).toBeNull();
  });

  it('prevents compact filter bar oscillation on short pages and uses hysteresis on tall pages', async () => {
    const origScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');
    const origInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');
    const origScrollHeight = Object.getOwnPropertyDescriptor(document.documentElement, 'scrollHeight');

    let mockScrollY = 0;
    let mockScrollHeight = 950;
    const mockInnerHeight = 800;

    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => mockScrollY });
    Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => mockInnerHeight });
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, get: () => mockScrollHeight });

    try {
      render(<ExplorePoisPage />);
      await screen.findAllByText('Bãi biển Mỹ Khê');

      // Short page (maxScroll = 150 < 260): stays full, never collapses into compact mode
      mockScrollY = 180;
      fireEvent.scroll(window);
      expect(screen.queryByRole('combobox', { name: 'Chọn nhanh thành phố' })).toBeNull();

      // Tall page (maxScroll = 1200 >= 260): enters compact past 160px
      mockScrollHeight = 2000;
      mockScrollY = 180;
      fireEvent.scroll(window);
      expect(await screen.findByRole('combobox', { name: 'Chọn nhanh thành phố' })).toBeTruthy();

      // Hysteresis band (90px > 48px): stays compact even if scrollY drops after toolbar shrinks
      mockScrollY = 90;
      fireEvent.scroll(window);
      expect(screen.getByRole('combobox', { name: 'Chọn nhanh thành phố' })).toBeTruthy();

      // Near top (30px <= 48px): cleanly restores full filter bar
      mockScrollY = 30;
      fireEvent.scroll(window);
      await waitFor(() => expect(screen.queryByRole('combobox', { name: 'Chọn nhanh thành phố' })).toBeNull());
    } finally {
      if (origScrollY) Object.defineProperty(window, 'scrollY', origScrollY);
      if (origInnerHeight) Object.defineProperty(window, 'innerHeight', origInnerHeight);
      if (origScrollHeight) Object.defineProperty(document.documentElement, 'scrollHeight', origScrollHeight);
    }
  });

  it('preserves nearby feed and distance sort when switching city', async () => {
    currentSearch = 'feed=nearby&sort=distance';
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    fireEvent.click(await screen.findByRole('button', { name: /Hội An/ }));
    expect(push).toHaveBeenCalledWith('/pois?feed=nearby&city=H%E1%BB%99i+An&sort=distance');
  });

  it('keeps loaded city heading while new city results are still loading', async () => {
    currentSearch = 'city=%C4%90%C3%A0+N%E1%BA%B5ng';
    let resolveNext!: (value: typeof mockData) => void;
    vi.mocked(fetchPois)
      .mockResolvedValueOnce({ ...mockData, totalCount: 2440 })
      .mockImplementationOnce(() => new Promise((resolve) => { resolveNext = resolve; }));

    const view = render(<ExplorePoisPage />);
    await screen.findByRole('heading', { name: '2.440 địa điểm tại Đà Nẵng' });

    currentSearch = 'city=H%E1%BB%99i+An';
    view.rerender(<ExplorePoisPage />);

    expect(screen.getByRole('heading', { name: '2.440 địa điểm tại Đà Nẵng' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: '2.440 địa điểm tại Hội An' })).toBeNull();

    resolveNext({ ...mockData, totalCount: 229 });
    await screen.findByRole('heading', { name: '229 địa điểm tại Hội An' });
  });

  it('keeps the desktop search and filters inline when a city is requested and later selected', async ({ onTestFinished }) => {
    session.role = 'Traveler';
    vi.stubGlobal('innerWidth', 1440);
    onTestFinished(() => { vi.unstubAllGlobals(); });
    const page = render(<ExplorePoisPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Dành cho bạn' }));
    expect(screen.getByText(/Chọn một thành phố để ưu tiên/)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Bộ lọc địa điểm' })).toBeNull();
    expect(document.getElementById('poi-controls')?.classList.contains('lg:contents')).toBe(true);
    currentSearch = 'city=Huế';
    page.rerender(<ExplorePoisPage />);
    await screen.findByText('Phù hợp với sở thích văn hóa của bạn');
    expect(screen.queryByText(/Chọn một thành phố để ưu tiên/)).toBeNull();
  });

  it('still opens the city picker on small screens for the personalized feed', async ({ onTestFinished }) => {
    session.role = 'Traveler';
    vi.stubGlobal('innerWidth', 390);
    onTestFinished(() => { vi.unstubAllGlobals(); });
    render(<ExplorePoisPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Dành cho bạn' }));
    expect(screen.getByRole('dialog', { name: 'Bộ lọc địa điểm' })).toBeTruthy();
  });

  it('elevates toolbar above support chat FAB and exposes dialog semantics when mobile filter sheet opens', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    const toolbar = screen.getByRole('region', { name: 'Tìm kiếm và lọc địa điểm' });
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Bộ lọc' }));

    expect(toolbar.className).toContain('z-[55]');
    const dialog = screen.getByRole('dialog', { name: 'Bộ lọc địa điểm' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
  });
});
