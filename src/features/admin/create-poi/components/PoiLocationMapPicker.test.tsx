import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  token: vi.fn<() => string | null>(),
  suggestAddresses: vi.fn(),
  retrieveAddress: vi.fn(),
  createAddressSession: vi.fn(() => 'session-1'),
  mapAddControl: vi.fn(),
  mapFlyTo: vi.fn(),
  mapResize: vi.fn(),
  mapRemove: vi.fn(),
  mapListeners: {} as Record<string, Array<(event?: unknown) => void>>,
  markerSetLngLat: vi.fn(),
  markerAddTo: vi.fn(),
  markerRemove: vi.fn(),
  markerSetDraggable: vi.fn(),
  markerGetLngLat: vi.fn(() => ({ lng: 108.2272824, lat: 16.0610996 })),
  markerListeners: {} as Record<string, Array<() => void>>,
  mapOptions: null as Record<string, unknown> | null,
  markerCount: 0,
}));

vi.mock('@/lib/mapboxToken', () => ({
  getMapboxPublicToken: mocks.token,
}));

vi.mock('@/features/scheduling/services/placeSearchApi', () => ({
  createAddressSession: mocks.createAddressSession,
  suggestAddresses: mocks.suggestAddresses,
  retrieveAddress: mocks.retrieveAddress,
}));

vi.mock('mapbox-gl', () => {
  class MockMap {
    constructor(options: Record<string, unknown>) {
      mocks.mapOptions = options;
    }
    on(event: string, cb: (e?: unknown) => void) {
      mocks.mapListeners[event] = mocks.mapListeners[event] ?? [];
      mocks.mapListeners[event].push(cb);
      if (event === 'load') queueMicrotask(() => cb());
      return this;
    }
    addControl = mocks.mapAddControl;
    flyTo = mocks.mapFlyTo;
    resize = mocks.mapResize;
    remove = mocks.mapRemove;
  }

  class MockMarker {
    constructor() {
      mocks.markerCount += 1;
    }
    setLngLat(coords: [number, number]) {
      mocks.markerSetLngLat(coords);
      return this;
    }
    addTo(map: unknown) {
      mocks.markerAddTo(map);
      return this;
    }
    remove() {
      mocks.markerRemove();
      return this;
    }
    setDraggable(draggable: boolean) {
      mocks.markerSetDraggable(draggable);
      return this;
    }
    getLngLat() {
      return mocks.markerGetLngLat();
    }
    on(event: string, cb: () => void) {
      mocks.markerListeners[event] = mocks.markerListeners[event] ?? [];
      mocks.markerListeners[event].push(cb);
      return this;
    }
  }

  return {
    default: {
      accessToken: '',
      supported: () => true,
      Map: MockMap,
      Marker: MockMarker,
      NavigationControl: class {},
    },
  };
});

import { PoiLocationMapPicker } from './PoiLocationMapPicker';

describe('PoiLocationMapPicker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.mapListeners = {};
    mocks.markerListeners = {};
    mocks.mapOptions = null;
    mocks.markerCount = 0;
    mocks.token.mockReturnValue('pk.test-token');
    mocks.suggestAddresses.mockResolvedValue([]);
    mocks.retrieveAddress.mockResolvedValue({
      label: 'Dragon Bridge, Da Nang',
      latitude: 16.0610994,
      longitude: 108.2272826,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a fallback notice without initializing Mapbox when token is missing', () => {
    mocks.token.mockReturnValue(null);
    render(
      <PoiLocationMapPicker latitude="" longitude="" onSelectCoordinates={vi.fn()} />,
    );

    expect(screen.getByRole('note').textContent).toMatch(/chưa cấu hình Mapbox/i);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(mocks.mapOptions).toBeNull();
  });

  it('initializes Mapbox map and places marker when valid coordinates are provided', async () => {
    render(
      <PoiLocationMapPicker
        latitude={16.054407}
        longitude={108.202167}
        onSelectCoordinates={vi.fn()}
      />,
    );

    await waitFor(() => expect(mocks.mapAddControl).toHaveBeenCalledTimes(1));
    expect(mocks.mapOptions).toMatchObject({
      center: [108.202167, 16.054407],
      zoom: 15,
      language: 'vi',
      locale: expect.objectContaining({
        'NavigationControl.ZoomIn': 'Phóng to',
        'NavigationControl.ZoomOut': 'Thu nhỏ',
      }),
    });
    expect(mocks.markerSetLngLat).toHaveBeenCalledWith([108.202167, 16.054407]);
    expect(mocks.markerAddTo).toHaveBeenCalledTimes(1);
  });

  it('updates rounded coordinates on map click and marker dragend', async () => {
    const onSelectCoordinates = vi.fn();
    render(
      <PoiLocationMapPicker
        latitude=""
        longitude=""
        onSelectCoordinates={onSelectCoordinates}
      />,
    );

    await waitFor(() => expect(mocks.mapListeners.click?.length).toBeGreaterThan(0));

    act(() => {
      mocks.mapListeners.click[0]({
        lngLat: { lat: 16.0471239, lng: 108.2419874 },
      });
    });

    expect(onSelectCoordinates).toHaveBeenCalledWith(16.047124, 108.241987);
    expect(mocks.markerListeners.dragend?.length).toBeGreaterThan(0);

    mocks.markerGetLngLat.mockReturnValue({ lat: 16.0610996, lng: 108.2272824 });
    act(() => {
      mocks.markerListeners.dragend[0]();
    });

    expect(onSelectCoordinates).toHaveBeenLastCalledWith(16.0611, 108.227282);
  });

  it('syncs marker and pans map when latitude/longitude props change externally', async () => {
    const { rerender } = render(
      <PoiLocationMapPicker
        latitude={16.054407}
        longitude={108.202167}
        onSelectCoordinates={vi.fn()}
      />,
    );

    await waitFor(() => expect(mocks.markerSetLngLat).toHaveBeenCalledWith([108.202167, 16.054407]));

    rerender(
      <PoiLocationMapPicker
        latitude="16.003890"
        longitude="108.264178"
        onSelectCoordinates={vi.fn()}
      />,
    );

    await waitFor(() =>
      expect(mocks.markerSetLngLat).toHaveBeenLastCalledWith([108.264178, 16.00389]),
    );
    expect(mocks.mapFlyTo).toHaveBeenCalledWith(
      expect.objectContaining({ center: [108.264178, 16.00389] }),
    );
  });

  it('searches places via Mapbox Search Box and selects coordinates with address', async () => {
    const onSelectCoordinates = vi.fn();
    mocks.suggestAddresses.mockResolvedValue([
      { id: 'mbx-1', name: 'Cầu Rồng', fullAddress: 'Cầu Rồng, Đà Nẵng' },
    ]);

    render(
      <PoiLocationMapPicker
        latitude=""
        longitude=""
        onSelectCoordinates={onSelectCoordinates}
      />,
    );

    const searchInput = screen.getByRole('combobox', { name: /Tìm địa điểm hoặc địa chỉ/i });
    fireEvent.change(searchInput, { target: { value: 'Cau Rong' } });

    await waitFor(() =>
      expect(mocks.suggestAddresses).toHaveBeenCalledWith(
        'Cau Rong',
        'session-1',
        expect.objectContaining({ latitude: expect.any(Number), longitude: expect.any(Number) }),
      ),
    );

    const option = await screen.findByRole('option', { name: /Cầu Rồng/i });
    fireEvent.click(option);

    await waitFor(() =>
      expect(mocks.retrieveAddress).toHaveBeenCalledWith(
        { id: 'mbx-1', name: 'Cầu Rồng', fullAddress: 'Cầu Rồng, Đà Nẵng' },
        'session-1',
      ),
    );

    expect(onSelectCoordinates).toHaveBeenCalledWith(
      16.061099,
      108.227283,
      'Dragon Bridge, Da Nang',
    );
  });

  it('ignores map clicks and disables search when disabled is true', async () => {
    const onSelectCoordinates = vi.fn();
    render(
      <PoiLocationMapPicker
        latitude={16.054407}
        longitude={108.202167}
        onSelectCoordinates={onSelectCoordinates}
        disabled
      />,
    );

    await waitFor(() => expect(mocks.mapListeners.click?.length).toBeGreaterThan(0));
    const searchInput = screen.getByRole('combobox', { name: /Tìm địa điểm hoặc địa chỉ/i }) as HTMLInputElement;
    expect(searchInput.disabled).toBe(true);

    act(() => {
      mocks.mapListeners.click[0]({
        lngLat: { lat: 16.0471239, lng: 108.2419874 },
      });
    });

    expect(onSelectCoordinates).not.toHaveBeenCalled();
  });

  it('shows fallback notice if Mapbox reports a fatal error', async () => {
    render(
      <PoiLocationMapPicker latitude="" longitude="" onSelectCoordinates={vi.fn()} />,
    );

    await waitFor(() => expect(mocks.mapListeners.error?.length).toBeGreaterThan(0));

    act(() => {
      mocks.mapListeners.error[0]({ error: { status: 401 } });
    });

    expect(await screen.findByRole('note')).toBeTruthy();
    expect(screen.getByRole('note').textContent).toMatch(/Không thể tải bản đồ tương tác/i);
  });
});
