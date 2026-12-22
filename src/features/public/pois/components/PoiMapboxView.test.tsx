import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PoiSummary } from '../types/poi';
import { PoiMapboxView } from './PoiMapboxView';

// Mock mapbox-gl
const mockScrollZoomDisable = vi.fn();
const mockScrollZoomEnable = vi.fn();
const mockAddControl = vi.fn();
const mockFlyTo = vi.fn();
const mockFitBounds = vi.fn();
const mockMapRemove = vi.fn();
const mockMapOn = vi.fn((event: string, cb: (...args: unknown[]) => void) => {
  if (event === 'load') cb();
});
const mockMarkerRemove = vi.fn();
const mockMarkerSetLngLat = vi.fn().mockReturnThis();
const mockMarkerAddTo = vi.fn().mockReturnThis();

let markerElements: HTMLElement[] = [];

vi.mock('mapbox-gl', () => {
  class MockMarker {
    element: HTMLElement;
    constructor(options?: { element?: HTMLElement }) {
      this.element = options?.element ?? document.createElement('div');
      markerElements.push(this.element);
    }
    setLngLat = mockMarkerSetLngLat;
    addTo = mockMarkerAddTo;
    remove = mockMarkerRemove;
    getElement() {
      return this.element;
    }
  }

  class MockMap {
    scrollZoom = { disable: mockScrollZoomDisable, enable: mockScrollZoomEnable };
    addControl = mockAddControl;
    on = mockMapOn;
    off = vi.fn();
    remove = mockMapRemove;
    flyTo = mockFlyTo;
    fitBounds = mockFitBounds;
    getZoom = vi.fn().mockReturnValue(11);
    resize = vi.fn();
  }

  class MockLngLatBounds {
    extend = vi.fn().mockReturnThis();
  }

  return {
    default: {
      Map: MockMap,
      Marker: MockMarker,
      NavigationControl: vi.fn(),
      LngLatBounds: MockLngLatBounds,
      supported: vi.fn().mockReturnValue(true),
      accessToken: '',
    },
    Map: MockMap,
    Marker: MockMarker,
    NavigationControl: vi.fn(),
    LngLatBounds: MockLngLatBounds,
    supported: vi.fn().mockReturnValue(true),
  };
});

const mockItems: PoiSummary[] = [
  {
    id: 101,
    name: 'Bãi biển Mỹ Khê',
    categoryId: 1,
    categoryName: 'Biển & Đảo',
    latitude: 16.0597,
    longitude: 108.2435,
    address: 'Võ Nguyên Giáp, Đà Nẵng',
    indoorOutdoor: 'Outdoor',
    averageVisitDurationMinutes: 120,
    hasShelter: false,
    averageRating: 4.8,
    reviewCount: 350,
    thumbnailUrl: 'https://example.com/mykhe.jpg',
    distanceKm: 2.5,
    isOpenNow: true,
    todayOpeningHours: { dayOfWeek: 1, openTime: '08:00:00', closeTime: '22:00:00', isClosed: false },
  },
  {
    id: 102,
    name: 'Bán đảo Sơn Trà',
    categoryId: 2,
    categoryName: 'Thiên nhiên',
    latitude: 16.1005,
    longitude: 108.2778,
    address: 'Sơn Trà, Đà Nẵng',
    indoorOutdoor: 'Mixed',
    averageVisitDurationMinutes: 180,
    hasShelter: true,
    averageRating: 4.9,
    reviewCount: 520,
    thumbnailUrl: null,
    distanceKm: 7.8,
    isOpenNow: false,
  },
];

describe('PoiMapboxView', () => {
  const originalToken = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;

  beforeEach(() => {
    vi.clearAllMocks();
    markerElements = [];
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN = 'pk.test_valid_token_sample';
  });

  afterEach(() => {
    cleanup();
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN = originalToken;
  });

  it('renders Mapbox container and enables wheel zoom with Lenis protection', () => {
    render(<PoiMapboxView items={mockItems} selectedId={101} onSelectPoi={vi.fn()} />);

    expect(screen.getByTestId('mapbox-gl-container')).toBeTruthy();
    expect(screen.queryByText('Bản đồ địa lý tương tác (Mapbox)')).toBeNull();
    expect(mockScrollZoomEnable).toHaveBeenCalled();
  });

  it('displays graceful fallback when Mapbox token is missing', () => {
    delete process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;
    const onUnavailable = vi.fn();

    render(<PoiMapboxView items={mockItems} selectedId={101} onSelectPoi={vi.fn()} onUnavailable={onUnavailable} />);
    expect(onUnavailable).toHaveBeenCalledOnce();

    expect(screen.getByText('Bản đồ địa lý chưa khả dụng')).toBeTruthy();
    expect(screen.getByText(/Chưa cấu hình khóa bản đồ Mapbox/i)).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('renders compact selected POI preview card with detail link and dismiss button', () => {
    render(<PoiMapboxView items={mockItems} selectedId={101} onSelectPoi={vi.fn()} />);

    expect(screen.getByText('Đang chọn trên bản đồ')).toBeTruthy();
    expect(screen.getByText('Bãi biển Mỹ Khê')).toBeTruthy();
    expect(screen.getByText('Võ Nguyên Giáp, Đà Nẵng')).toBeTruthy();
    expect(screen.getByText('★ 4.8')).toBeTruthy();
    expect(screen.getByText('Đang mở cửa')).toBeTruthy();
    expect(screen.getByText('⌖ Cách 2.50 km')).toBeTruthy();

    const preview = screen.getByRole('article');
    expect(preview.className).toContain('z-50');

    const detailLinks = screen.getAllByRole('link', { name: /Xem chi tiết/i });
    expect(detailLinks.length).toBeGreaterThan(0);
    expect(detailLinks[0].getAttribute('href')).toBe('/pois/101');

    fireEvent.click(screen.getAllByRole('button', { name: 'Ẩn xem trước' })[0]);
    expect(screen.queryByRole('article')).toBeNull();

    fireEvent.click(markerElements[0]);
    expect(screen.getByRole('article')).toBeTruthy();
  });

  it('keeps marker DOM stable on hover and elevates z-index without rendering a floating hover tooltip', () => {
    const onSelectPoi = vi.fn();
    const onOpenDetail = vi.fn();
    const { rerender } = render(
      <PoiMapboxView
        items={mockItems}
        selectedId={101}
        hoveredId={null}
        onSelectPoi={onSelectPoi}
        onOpenDetail={onOpenDetail}
      />,
    );

    const markerEl = markerElements[1];
    const initialChild = markerEl.firstChild;

    rerender(
      <PoiMapboxView
        items={mockItems}
        selectedId={101}
        hoveredId={102}
        onSelectPoi={onSelectPoi}
        onOpenDetail={onOpenDetail}
      />,
    );

    expect(markerEl.firstChild).toBe(initialChild);
    expect(markerEl.style.zIndex).toBe('40');
    expect(markerEl.querySelector('[data-poi-tooltip]')).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: /Xem chi tiết/i })[0]);
    expect(onOpenDetail).toHaveBeenCalledWith(mockItems[0]);
  });

  it('uses page ranks for map markers', () => {
    render(<PoiMapboxView items={mockItems} selectedId={101} onSelectPoi={vi.fn()} rankOffset={20} />);
    expect(markerElements[0].textContent).toContain('21');
    expect(markerElements[1].textContent).toContain('22');
  });

  it('triggers onSelectPoi when a map marker is clicked', () => {
    const handleSelect = vi.fn();
    render(<PoiMapboxView items={mockItems} selectedId={101} onSelectPoi={handleSelect} />);

    expect(markerElements.length).toBe(2);

    // Click marker for second POI (id 102)
    fireEvent.click(markerElements[1]);
    expect(handleSelect).toHaveBeenCalledWith(102);
  });

  it('handles empty items without error and displays empty filter message', () => {
    render(<PoiMapboxView items={[]} selectedId={null} onSelectPoi={vi.fn()} />);

    expect(screen.getByText('Không có địa điểm để hiển thị')).toBeTruthy();
  });

  it('displays missing coordinates message when items lack valid GPS coordinates', () => {
    const noCoords = [{ ...mockItems[0], latitude: 0, longitude: 0 }];
    render(<PoiMapboxView items={noCoords} selectedId={101} onSelectPoi={vi.fn()} />);

    expect(screen.getByText('Chưa có tọa độ hiển thị')).toBeTruthy();
  });

  it('updates pins without recreating the map when results change', () => {
    const onSelectPoi = vi.fn();
    const { rerender } = render(
      <PoiMapboxView items={mockItems} selectedId={101} onSelectPoi={onSelectPoi} />,
    );
    const moved = { ...mockItems[0], latitude: 15, longitude: 107 };
    rerender(<PoiMapboxView items={[moved]} selectedId={101} onSelectPoi={onSelectPoi} />);

    expect(mockMapRemove).not.toHaveBeenCalled();
    expect(mockAddControl).toHaveBeenCalledTimes(1);
    expect(mockMarkerRemove).toHaveBeenCalledTimes(1);
    expect(mockMarkerSetLngLat).toHaveBeenLastCalledWith([107, 15]);
    expect(mockFlyTo).toHaveBeenLastCalledWith(expect.objectContaining({ center: [107, 15] }));
  });

  it('fits all pins on a new page and zooms only on a subsequent selection', () => {
    const onSelectPoi = vi.fn();
    const { rerender } = render(
      <PoiMapboxView items={mockItems} selectedId={101} onSelectPoi={onSelectPoi} />,
    );
    const page = mockItems.map((poi) => ({ ...poi, id: poi.id + 10 }));
    mockFitBounds.mockClear();
    mockFlyTo.mockClear();
    rerender(<PoiMapboxView items={page} selectedId={111} onSelectPoi={onSelectPoi} />);
    expect(mockFitBounds).toHaveBeenCalledTimes(1);
    expect(mockFlyTo).not.toHaveBeenCalled();

    rerender(<PoiMapboxView items={page} selectedId={112} onSelectPoi={onSelectPoi} />);
    expect(mockFitBounds).toHaveBeenCalledTimes(1);
    expect(mockFlyTo).toHaveBeenCalledTimes(1);
  });

  it('cleans up map and markers when unmounted', () => {
    const { unmount } = render(
      <PoiMapboxView items={mockItems} selectedId={101} onSelectPoi={vi.fn()} />
    );

    unmount();
    expect(mockMapRemove).toHaveBeenCalled();
  });

  it('renders malicious strings strictly as plain text without DOM XSS injection', () => {
    const maliciousItems: PoiSummary[] = [
      {
        id: 999,
        name: '<img src="x" onerror="window.__xssInjected=true">Tên Độc Hại',
        categoryId: 1,
        categoryName: '<script>window.__scriptInjected=true</script>Danh Mục Độc',
        latitude: 16.05,
        longitude: 108.24,
        address: '"><svg onload="window.__svgInjected=true">Địa Chỉ Độc',
        indoorOutdoor: 'Outdoor',
        averageVisitDurationMinutes: 60,
        hasShelter: false,
        averageRating: 4.5,
        reviewCount: 10,
        thumbnailUrl: null,
        distanceKm: 1.0,
        isOpenNow: true,
      },
    ];

    const { container } = render(<PoiMapboxView items={maliciousItems} selectedId={999} onSelectPoi={vi.fn()} />);

    expect(markerElements.length).toBe(1);
    const markerEl = markerElements[0];

    // Assert no injected executable DOM nodes in markers or preview card
    expect(markerEl.querySelector('img[src="x"]')).toBeNull();
    expect(markerEl.querySelector('script')).toBeNull();
    expect(markerEl.querySelector('svg[onload]')).toBeNull();
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('svg[onload]')).toBeNull();

    // Assert malicious payload strings are preserved safely as plain text / attributes
    const previewCard = screen.getByRole('article');
    expect(previewCard.textContent).toContain('<img src="x" onerror="window.__xssInjected=true">Tên Độc Hại');
    expect(previewCard.textContent).toContain('<script>window.__scriptInjected=true</script>Danh Mục Độc');
    expect(previewCard.textContent).toContain('"><svg onload="window.__svgInjected=true">Địa Chỉ Độc');
    expect(markerEl.getAttribute('aria-label')).toContain('<img src="x" onerror="window.__xssInjected=true">Tên Độc Hại');
  });

  it('renders and removes the user location marker when userLocation changes', () => {
    const { rerender } = render(
      <PoiMapboxView
        items={mockItems}
        selectedId={101}
        onSelectPoi={vi.fn()}
        userLocation={{ latitude: 16.0544, longitude: 108.2022 }}
      />,
    );

    const userMarker = markerElements.find((el) => el.getAttribute('data-testid') === 'map-user-location-marker');
    expect(userMarker).toBeTruthy();
    expect(userMarker?.getAttribute('aria-label')).toBe('Vị trí của bạn');
    expect(mockMarkerSetLngLat).toHaveBeenCalledWith([108.2022, 16.0544]);

    mockMarkerRemove.mockClear();
    rerender(
      <PoiMapboxView
        items={mockItems}
        selectedId={101}
        onSelectPoi={vi.fn()}
        userLocation={null}
      />,
    );
    expect(mockMarkerRemove).toHaveBeenCalledTimes(1);
  });

  it('triggers onLocateUser when clicking Vị trí của tôi without userLocation and flies to user when available', () => {
    const onLocateUser = vi.fn();
    const { rerender } = render(
      <PoiMapboxView
        items={mockItems}
        selectedId={101}
        onSelectPoi={vi.fn()}
        userLocation={null}
        onLocateUser={onLocateUser}
      />,
    );

    const locateBtn = screen.getByRole('button', { name: 'Vị trí của tôi' });
    fireEvent.click(locateBtn);
    expect(onLocateUser).toHaveBeenCalledTimes(1);

    mockFlyTo.mockClear();
    rerender(
      <PoiMapboxView
        items={mockItems}
        selectedId={101}
        onSelectPoi={vi.fn()}
        userLocation={{ latitude: 16.0544, longitude: 108.2022 }}
        onLocateUser={onLocateUser}
      />,
    );
    expect(mockFlyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [108.2022, 16.0544] }));

    mockFlyTo.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Vị trí của tôi' }));
    expect(onLocateUser).toHaveBeenCalledTimes(1);
    expect(mockFlyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [108.2022, 16.0544] }));
  });
});
