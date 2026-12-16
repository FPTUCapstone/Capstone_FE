import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PoiApiError } from '../types/poi';
import {
  fetchPoiCategories,
  fetchPoiCities,
  fetchPoiRecommendations,
  fetchPois,
} from '../services/poiApi';
import { getPoiCategoryLabel } from '../utils/poiCategoryVisuals';
import { ExplorePoisPage } from './ExplorePoisPage';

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
  fetchPoiRecommendations: vi.fn(),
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

const mockRecommendations = [
  {
    poiId: 9,
    name: 'Bà Nà Hills',
    categoryName: 'Entertainment',
    thumbnailUrl: null,
    distanceKm: 12.4,
    estimatedVisitCost: 900000,
    averageRating: 4.6,
    recommendationReason: 'Phù hợp với sở thích Giải trí của bạn',
    city: 'Đà Nẵng',
    isOpenNow: true,
    todayOpeningHours: { dayOfWeek: 2, openTime: '08:00:00', closeTime: '17:00:00', isClosed: false },
  },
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
    vi.mocked(fetchPoiRecommendations).mockReset();
    vi.mocked(fetchPoiRecommendations).mockResolvedValue(mockRecommendations);
    session.role = null;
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
    expect(screen.getByRole('heading', { name: 'Đã tìm thấy 2 địa điểm phù hợp với bạn' })).toBeTruthy();
    expect(screen.getAllByText('● Đang mở cửa').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('○ Đã đóng').length).toBeGreaterThanOrEqual(1);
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

  it('updates sort when changing the sort dropdown', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    const sortSelect = screen.getByLabelText('Sắp xếp địa điểm');
    fireEvent.change(sortSelect, { target: { value: 'name' } });

    await waitFor(() => expect(push).toHaveBeenCalledWith('/pois?sort=name'));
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

  it('handles GPS geolocation success and enables distance sort', async () => {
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

    expect((await screen.findAllByText(/Đã bật vị trí/i)).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('option', { name: 'Gần nhất' })).toBeTruthy();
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
      await screen.findByRole('heading', { name: 'Đã tìm thấy 2 địa điểm phù hợp với bạn trong Đà Nẵng' }),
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
    expect(screen.getByText('Hôm nay 08:00–22:00')).toBeTruthy();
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

  it('shows the review count with the stars and an honest reason for the ranking', async () => {
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    expect(screen.getByText('Nổi bật tại Đà Nẵng: ★ 4.7 từ 320 đánh giá')).toBeTruthy();
  });

  it('shows AI picks with their reason to a signed-in traveler once a city is chosen', async () => {
    session.role = 'Traveler';
    currentSearch = 'city=%C4%90%C3%A0+N%E1%BA%B5ng';
    render(<ExplorePoisPage />);

    const section = await screen.findByRole('region', { name: 'Gợi ý dành cho bạn' });
    expect(section.textContent).toContain('Bà Nà Hills');
    expect(within(section).queryByRole('button', { name: /Xem thêm/ })).toBeNull();
    expect(section.textContent).toContain('Phù hợp với sở thích Giải trí của bạn');
    expect(section.textContent).toContain('Hôm nay 08:00–17:00');
    expect(vi.mocked(fetchPoiRecommendations)).toHaveBeenCalledWith(
      { latitude: 16.06, longitude: 108.22, radiusKm: 30, limit: 10 },
      expect.objectContaining({ accessToken: 'tok' }),
    );
  });

  it('reveals the remaining recommendations and collapses back to the first four', async () => {
    session.role = 'Traveler';
    currentSearch = 'city=%C4%90%C3%A0+N%E1%BA%B5ng';
    vi.mocked(fetchPoiRecommendations).mockResolvedValue(
      Array.from({ length: 10 }, (_, index) => ({
        ...mockRecommendations[0],
        poiId: 100 + index,
        name: `Địa điểm gợi ý ${index + 1}`,
      })),
    );
    render(<ExplorePoisPage />);

    const section = within(await screen.findByRole('region', { name: 'Gợi ý dành cho bạn' }));
    const visibleNames = () => section.getAllByRole('link').map((link) => link.textContent);
    const preview = ['Địa điểm gợi ý 1', 'Địa điểm gợi ý 2', 'Địa điểm gợi ý 3', 'Địa điểm gợi ý 4'];
    expect(visibleNames()).toEqual(preview);

    const toggle = section.getByRole('button', { name: 'Xem thêm (6)' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe(section.getByRole('list').id);
    fireEvent.click(toggle);

    expect(section.getByRole('button', { name: 'Thu gọn' })).toBe(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(visibleNames()).toEqual(Array.from({ length: 10 }, (_, index) => `Địa điểm gợi ý ${index + 1}`));

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(visibleNames()).toEqual(preview);
    expect(fetchPoiRecommendations).toHaveBeenCalledTimes(1);
  });

  it('asks a signed-in traveler to pick a city before showing AI picks', async () => {
    session.role = 'Traveler';
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    expect(
      await screen.findByText('Chọn một thành phố để xem gợi ý theo sở thích của bạn.'),
    ).toBeTruthy();
    expect(vi.mocked(fetchPoiRecommendations)).not.toHaveBeenCalled();
  });

  it('does not offer AI picks to guests', async () => {
    currentSearch = 'city=%C4%90%C3%A0+N%E1%BA%B5ng';
    render(<ExplorePoisPage />);
    await screen.findAllByText('Bãi biển Mỹ Khê');

    expect(screen.queryByRole('region', { name: 'Gợi ý dành cho bạn' })).toBeNull();
    expect(vi.mocked(fetchPoiRecommendations)).not.toHaveBeenCalled();
  });

  it('falls back to the ranked list when AI picks fail or are empty', async () => {
    session.role = 'Traveler';
    currentSearch = 'city=%C4%90%C3%A0+N%E1%BA%B5ng';
    vi.mocked(fetchPoiRecommendations).mockRejectedValue(new Error('down'));
    render(<ExplorePoisPage />);

    expect((await screen.findAllByText('Bãi biển Mỹ Khê')).length).toBeGreaterThan(0);
    await waitFor(() => expect(vi.mocked(fetchPoiRecommendations)).toHaveBeenCalled());
    expect(screen.queryByRole('region', { name: 'Gợi ý dành cho bạn' })).toBeNull();
  });

  it('keeps browsing working when the city list is unavailable', async () => {
    vi.mocked(fetchPoiCities).mockRejectedValue(new Error('not deployed'));
    render(<ExplorePoisPage />);

    expect((await screen.findAllByText('Bãi biển Mỹ Khê')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('group', { name: 'Thành phố' })).toBeNull();
  });
});
