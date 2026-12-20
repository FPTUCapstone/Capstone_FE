import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PoiDetailMapboxView } from './PoiDetailMapboxView';
import type { PoiRouteResult } from '../services/poiDirections';

const fetchPoiRoute = vi.fn<(...args: unknown[]) => Promise<PoiRouteResult>>();
vi.mock('../services/poiDirections', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/poiDirections')>()),
  fetchPoiRoute: (...args: unknown[]) => fetchPoiRoute(...args),
}));
const mockAddSource = vi.fn();
const mockSetData = vi.fn();
const mockAddLayer = vi.fn();
const mockRemoveLayer = vi.fn();
const mockRemoveSource = vi.fn();
const mockFitBounds = vi.fn();
const mapSources = new Set<string>();
const mapLayers = new Set<string>();

const mockScrollZoomDisable = vi.fn();
const mockScrollZoomEnable = vi.fn();
const mockAddControl = vi.fn();
const mockMapRemove = vi.fn();
const mockMarkerRemove = vi.fn();
const mockMarkerSetLngLat = vi.fn().mockReturnThis();
const mockMarkerAddTo = vi.fn().mockReturnThis();

vi.mock('mapbox-gl', () => {
  class MockMarker {
    setLngLat = mockMarkerSetLngLat;
    addTo = mockMarkerAddTo;
    remove = mockMarkerRemove;
  }

  class MockMap {
    scrollZoom = { disable: mockScrollZoomDisable, enable: mockScrollZoomEnable };
    addControl = mockAddControl;
    remove = mockMapRemove;
    resize = vi.fn();
    on = vi.fn((event: string, cb: (...args: unknown[]) => void) => {
      if (event === 'load') cb();
    });
    isStyleLoaded = vi.fn(() => true);
    addSource = vi.fn((id: string, source: unknown) => { mapSources.add(id); mockAddSource(id, source); });
    getSource = vi.fn((id: string) => (mapSources.has(id) ? { setData: mockSetData } : undefined));
    addLayer = vi.fn((layer: { id: string }) => { mapLayers.add(layer.id); mockAddLayer(layer); });
    getLayer = vi.fn((id: string) => (mapLayers.has(id) ? { id } : undefined));
    removeLayer = vi.fn((id: string) => { mapLayers.delete(id); mockRemoveLayer(id); });
    removeSource = vi.fn((id: string) => { mapSources.delete(id); mockRemoveSource(id); });
    fitBounds = mockFitBounds;
  }

  class MockLngLatBounds {
    points: unknown[] = [];
    constructor(a?: unknown, b?: unknown) { if (a) this.points.push(a); if (b) this.points.push(b); }
    extend(point: unknown) { this.points.push(point); return this; }
  }

  return {
    default: {
      Map: MockMap,
      Marker: MockMarker,
      LngLatBounds: MockLngLatBounds,
      NavigationControl: vi.fn(),
      supported: vi.fn().mockReturnValue(true),
      accessToken: '',
    },
    Map: MockMap,
    Marker: MockMarker,
    NavigationControl: vi.fn(),
    supported: vi.fn().mockReturnValue(true),
  };
});

describe('PoiDetailMapboxView', () => {
  const originalToken = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;

  beforeEach(() => {
    vi.clearAllMocks();
    mapSources.clear();
    mapLayers.clear();
    fetchPoiRoute.mockReset();
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN = 'pk.test_valid_token_sample';
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN = originalToken;
  });

  it('initializes Mapbox map at POI coordinates and enables wheel zoom', () => {
    render(
      <PoiDetailMapboxView
        latitude={16.0597}
        longitude={108.2435}
        name="Bãi biển Mỹ Khê"
        address="Võ Nguyên Giáp, Đà Nẵng"
      />
    );

    expect(screen.getByTestId('poi-detail-mapbox-container')).toBeTruthy();
    expect(screen.getByText('Bản đồ vị trí (Mapbox)')).toBeTruthy();
    expect(mockScrollZoomEnable).toHaveBeenCalled();
    expect(mockMarkerSetLngLat).toHaveBeenCalledWith([108.2435, 16.0597]);
  });

  it('displays fallback when coordinates are invalid', () => {
    render(
      <PoiDetailMapboxView
        latitude={0}
        longitude={0}
        name="Địa điểm lỗi tọa độ"
      />
    );

    expect(screen.getByText('Bản đồ vị trí chưa khả dụng')).toBeTruthy();
    expect(screen.getByText(/Tọa độ địa lý của địa điểm này chưa hợp lệ/i)).toBeTruthy();
  });

  it('displays fallback when Mapbox token is missing', () => {
    delete process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;

    render(
      <PoiDetailMapboxView
        latitude={16.0597}
        longitude={108.2435}
        name="Bãi biển Mỹ Khê"
      />
    );

    expect(screen.getByText('Bản đồ vị trí chưa khả dụng')).toBeTruthy();
    expect(screen.getByText(/Chưa cấu hình khóa bản đồ Mapbox/i)).toBeTruthy();
  });

  it('cleans up map and marker on unmount', () => {
    const { unmount } = render(
      <PoiDetailMapboxView
        latitude={16.0597}
        longitude={108.2435}
        name="Bãi biển Mỹ Khê"
      />
    );

    unmount();
    expect(mockMarkerRemove).toHaveBeenCalled();
    expect(mockMapRemove).toHaveBeenCalled();
  });

  describe('directions', () => {
    const origin = { coords: { latitude: 16.0678, longitude: 108.2208 } };
    const line: [number, number][] = [[108.2208, 16.0678], [108.23, 16.063], [108.2435, 16.0597]];

    beforeEach(() => {
      vi.stubGlobal('navigator', {
        ...navigator,
        geolocation: { getCurrentPosition: vi.fn((ok: PositionCallback) => ok(origin as GeolocationPosition)) },
      });
      fetchPoiRoute.mockResolvedValue({ ok: true, route: { line, distanceMeters: 2600, durationSeconds: 420, steps: [] } });
    });

    const renderMap = (signal?: number) => (
      <PoiDetailMapboxView latitude={16.0597} longitude={108.2435} name="Bãi biển Mỹ Khê" directionsStartSignal={signal} />
    );

    it('offers directions under a working map', () => {
      render(renderMap());

      expect(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' })).toBeTruthy();
    });

    it('passes guidance access and the walking-street zone down to the directions panel', () => {
      const onStart = vi.fn();
      render(
        <PoiDetailMapboxView
          latitude={15.877}
          longitude={108.3277}
          name="Chùa Cầu"
          navigation={{ kind: 'start', onStart }}
          pedestrianZone={{ id: 'hoi-an-old-town', name: 'Phố cổ Hội An', polygon: [], restrictedMinutes: [] }}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu dẫn đường' }));

      expect(onStart).toHaveBeenCalledWith('motorbike');
      expect(screen.getByText(/Phố cổ Hội An hạn chế xe máy và ô tô/)).toBeTruthy();
    });

    it('hides directions when the map cannot be shown', () => {
      delete process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;
      render(renderMap());

      expect(screen.queryByRole('button', { name: 'Xem tuyến từ vị trí của tôi' })).toBeNull();
    });

    it('draws the route, marks the traveler and fits both in view', async () => {
      render(renderMap());

      fireEvent.click(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' }));

      await waitFor(() => expect(mockAddSource).toHaveBeenCalled());
      expect(fetchPoiRoute.mock.calls[0][1]).toEqual([108.2435, 16.0597]);
      expect(mockAddSource).toHaveBeenCalledWith('poi-route', {
        type: 'geojson',
        data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } },
      });
      expect(mockAddLayer).toHaveBeenCalledWith(expect.objectContaining({ id: 'poi-route-line', type: 'line', source: 'poi-route' }));
      expect(mockMarkerSetLngLat).toHaveBeenCalledWith([108.2208, 16.0678]);
      expect(mockFitBounds).toHaveBeenCalledTimes(1);
    });

    it('redraws in place when the mode changes', async () => {
      render(renderMap());
      fireEvent.click(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' }));
      await waitFor(() => expect(mockAddSource).toHaveBeenCalledTimes(1));

      fireEvent.click(screen.getByRole('radio', { name: 'Ô tô' }));

      await waitFor(() => expect(mockSetData).toHaveBeenCalled());
      expect(mockAddSource).toHaveBeenCalledTimes(1);
    });

    it('removes the route and the traveler marker when cleared', async () => {
      render(renderMap());
      fireEvent.click(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' }));
      await screen.findByRole('button', { name: 'Xóa tuyến' });
      const removedBefore = mockMarkerRemove.mock.calls.length;

      fireEvent.click(screen.getByRole('button', { name: 'Xóa tuyến' }));

      expect(mockRemoveLayer).toHaveBeenCalledWith('poi-route-line');
      expect(mockRemoveSource).toHaveBeenCalledWith('poi-route');
      expect(mockMarkerRemove.mock.calls.length).toBe(removedBefore + 1);
    });

    it('starts when the page-level "Chỉ đường" button asks', async () => {
      const { rerender } = render(renderMap(0));
      expect(fetchPoiRoute).not.toHaveBeenCalled();

      rerender(renderMap(1));

      await waitFor(() => expect(fetchPoiRoute).toHaveBeenCalledTimes(1));
    });
  });
});
