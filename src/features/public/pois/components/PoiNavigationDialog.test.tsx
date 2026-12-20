import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PoiNavigationDialog } from './PoiNavigationDialog';
import type { LngLat, PoiRoute, PoiRouteResult } from '../services/poiDirections';

const fetchPoiRoute = vi.fn<(...args: unknown[]) => Promise<PoiRouteResult>>();
vi.mock('../services/poiDirections', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/poiDirections')>()),
  fetchPoiRoute: (...args: unknown[]) => fetchPoiRoute(...args),
}));

const mapHandlers: Record<string, () => void> = {};
const mockEaseTo = vi.fn();
const mockMapRemove = vi.fn();
vi.mock('mapbox-gl', () => {
  class MockMarker {
    setLngLat = vi.fn().mockReturnThis();
    addTo = vi.fn().mockReturnThis();
    remove = vi.fn();
  }
  const sources = new Set<string>();
  class MockMap {
    addControl = vi.fn();
    remove = mockMapRemove;
    resize = vi.fn();
    on = vi.fn((event: string, cb: () => void) => {
      mapHandlers[event] = cb;
      if (event === 'load') cb();
    });
    addSource = vi.fn((id: string) => sources.add(id));
    getSource = vi.fn((id: string) => (sources.has(id) ? { setData: vi.fn() } : undefined));
    addLayer = vi.fn();
    fitBounds = vi.fn();
    easeTo = mockEaseTo;
    getZoom = vi.fn(() => 15);
  }
  class MockLngLatBounds {
    extend() { return this; }
  }
  const api = { Map: MockMap, Marker: MockMarker, LngLatBounds: MockLngLatBounds, NavigationControl: vi.fn(), accessToken: '' };
  return { default: api, ...api };
});

// A straight road east along latitude 16, about 1069 m long, ending at the POI.
const destination: LngLat = [108.01, 16.0];
const route: PoiRoute = {
  line: [[108.0, 16.0], [108.004, 16.0], [108.01, 16.0]],
  distanceMeters: 1069,
  durationSeconds: 600,
  steps: [
    { instruction: 'Đi về hướng đông', distanceMeters: 428, location: [108.0, 16.0] },
    { instruction: 'Rẽ phải vào Bạch Đằng', distanceMeters: 641, location: [108.004, 16.0] },
    { instruction: 'Bạn đã đến nơi', distanceMeters: 0, location: [108.01, 16.0] },
  ],
};

let onFix: PositionCallback = () => {};
let onFixError: PositionErrorCallback = () => {};
const watchPosition = vi.fn((ok: PositionCallback, fail: PositionErrorCallback) => {
  onFix = ok;
  onFixError = fail ?? (() => {});
  return 7;
});
const clearWatch = vi.fn();
const release = vi.fn(async () => {});
const wakeLockRequest = vi.fn(async () => ({ released: false, release }));

function moveTo(lng: number, lat: number, accuracy = 5) {
  act(() => onFix({ coords: { longitude: lng, latitude: lat, accuracy } } as GeolocationPosition));
}

const banner = () => screen.getByTestId('poi-navigation-banner');
const bannerSays = (text: string) => waitFor(() => expect(banner().textContent).toContain(text));

function renderDialog(props: Partial<Parameters<typeof PoiNavigationDialog>[0]> = {}) {
  const onClose = vi.fn();
  const view = render(
    <PoiNavigationDialog destination={destination} name="Chùa Cầu" token="pk.test" onClose={onClose} {...props} />,
  );
  return { onClose, ...view };
}

describe('PoiNavigationDialog', () => {
  beforeEach(() => {
    fetchPoiRoute.mockReset();
    watchPosition.mockClear();
    clearWatch.mockClear();
    release.mockClear();
    wakeLockRequest.mockClear();
    mockEaseTo.mockClear();
    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: { watchPosition, clearWatch, getCurrentPosition: vi.fn() },
      wakeLock: { request: wakeLockRequest },
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('watches the position, routes from the first fix and shows the next manoeuvre ahead', async () => {
    fetchPoiRoute.mockResolvedValue({ ok: true, route });
    renderDialog({ initialMode: 'car' });

    expect(screen.getByRole('dialog', { name: 'Dẫn đường đến Chùa Cầu' })).toBeTruthy();
    expect(watchPosition).toHaveBeenCalledWith(expect.any(Function), expect.any(Function),
      expect.objectContaining({ enableHighAccuracy: true }));
    expect(banner().textContent).toBe('Đang xác định vị trí của bạn…');

    moveTo(108.0, 16.0);

    await bannerSays('Rẽ phải vào Bạch Đằng');
    expect(banner().textContent).toContain('sau 428 m');
    expect(fetchPoiRoute).toHaveBeenCalledWith([108.0, 16.0], destination, 'car', 'pk.test', expect.any(AbortSignal));
    expect(screen.getByText(/Còn 1,1 km · 10 phút · Đến lúc/)).toBeTruthy();
  });

  it('updates the manoeuvre and what is left as the traveler moves', async () => {
    fetchPoiRoute.mockResolvedValue({ ok: true, route });
    renderDialog();
    moveTo(108.0, 16.0);
    await bannerSays('Rẽ phải vào Bạch Đằng');

    moveTo(108.006, 16.0);

    await bannerSays('Bạn đã đến nơi');
    expect(screen.getByText(/Còn 428 m · 4 phút/)).toBeTruthy();
    expect(fetchPoiRoute).toHaveBeenCalledTimes(1);
  });

  it('asks for a new route after 3 fixes off the road, then waits 30 seconds before the next one', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 21, 3, 0, 0)));
    fetchPoiRoute.mockResolvedValue({ ok: true, route });
    renderDialog();
    moveTo(108.0, 16.0);
    await bannerSays('Rẽ phải vào Bạch Đằng');

    // About 110 m north of the road.
    moveTo(108.002, 16.001);
    moveTo(108.002, 16.001);
    expect(fetchPoiRoute).toHaveBeenCalledTimes(1);
    moveTo(108.002, 16.001);
    await waitFor(() => expect(fetchPoiRoute).toHaveBeenCalledTimes(2));
    expect(fetchPoiRoute.mock.calls[1][0]).toEqual([108.002, 16.001]);

    [1, 2, 3].forEach(() => moveTo(108.002, 16.001));
    expect(fetchPoiRoute).toHaveBeenCalledTimes(2);

    vi.setSystemTime(new Date(Date.UTC(2026, 11, 21, 3, 0, 31)));
    [1, 2, 3].forEach(() => moveTo(108.002, 16.001));
    await waitFor(() => expect(fetchPoiRoute).toHaveBeenCalledTimes(3));
  });

  it('keeps the old route when a new one cannot be computed', async () => {
    fetchPoiRoute.mockResolvedValueOnce({ ok: true, route }).mockResolvedValue({ ok: false, reason: 'network' });
    renderDialog();
    moveTo(108.0, 16.0);
    await bannerSays('Rẽ phải vào Bạch Đằng');

    [1, 2, 3].forEach(() => moveTo(108.002, 16.001));

    expect(await screen.findByText('Chưa tính lại được tuyến. Vẫn giữ tuyến cũ.')).toBeTruthy();
    expect(banner().textContent).toContain('Rẽ phải vào Bạch Đằng');
  });

  it('announces the arrival, stops watching the position and releases the screen', async () => {
    fetchPoiRoute.mockResolvedValue({ ok: true, route });
    renderDialog();
    moveTo(108.0, 16.0);
    await bannerSays('Rẽ phải vào Bạch Đằng');
    await waitFor(() => expect(wakeLockRequest).toHaveBeenCalledWith('screen'));

    moveTo(108.0098, 16.0, 8);

    await bannerSays('Bạn đã đến Chùa Cầu');
    expect(clearWatch).toHaveBeenCalledWith(7);
    expect(release).toHaveBeenCalled();
  });

  it('explains a refused location permission and does not route', async () => {
    renderDialog();

    act(() => onFixError({ code: 1, message: '' } as GeolocationPositionError));

    expect(await screen.findByText(/Bạn chưa cho phép truy cập vị trí/)).toBeTruthy();
    expect(clearWatch).toHaveBeenCalledWith(7);
    expect(fetchPoiRoute).not.toHaveBeenCalled();
  });

  it('keeps guiding with the last position while the signal is lost', async () => {
    fetchPoiRoute.mockResolvedValue({ ok: true, route });
    renderDialog();
    moveTo(108.0, 16.0);
    await bannerSays('Rẽ phải vào Bạch Đằng');

    act(() => onFixError({ code: 2, message: '' } as GeolocationPositionError));

    expect(screen.getByText('Đang tìm lại vị trí…')).toBeTruthy();
    expect(banner().textContent).toContain('Rẽ phải vào Bạch Đằng');
    moveTo(108.001, 16.0);
    await waitFor(() => expect(screen.queryByText('Đang tìm lại vị trí…')).toBeNull());
  });

  it('routes again from the last position when the mode changes', async () => {
    fetchPoiRoute.mockResolvedValue({ ok: true, route });
    renderDialog();
    moveTo(108.0, 16.0);
    await bannerSays('Rẽ phải vào Bạch Đằng');

    fireEvent.click(screen.getByRole('radio', { name: 'Đi bộ' }));

    await waitFor(() => expect(fetchPoiRoute).toHaveBeenCalledTimes(2));
    expect(fetchPoiRoute.mock.calls[1][2]).toBe('walking');
  });

  it('stops following the traveler after a manual pan until "Về vị trí của tôi"', async () => {
    fetchPoiRoute.mockResolvedValue({ ok: true, route });
    renderDialog();
    moveTo(108.0, 16.0);
    await bannerSays('Rẽ phải vào Bạch Đằng');

    act(() => mapHandlers.dragstart());
    mockEaseTo.mockClear();
    moveTo(108.001, 16.0);
    expect(mockEaseTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Về vị trí của tôi' }));
    expect(mockEaseTo).toHaveBeenCalledWith(expect.objectContaining({ center: [108.001, 16.0] }));
  });

  it('asks the screen to stay on again when the page becomes visible after the browser dropped the lock', async () => {
    const sentinel = { released: false, release };
    wakeLockRequest.mockResolvedValueOnce(sentinel);
    renderDialog();
    await waitFor(() => expect(wakeLockRequest).toHaveBeenCalledTimes(1));
    await act(async () => { await Promise.resolve(); });

    // Visible while the lock is still held: nothing to do.
    act(() => { fireEvent(document, new Event('visibilitychange')); });
    expect(wakeLockRequest).toHaveBeenCalledTimes(1);

    // Hidden then visible again: the browser released the lock meanwhile.
    sentinel.released = true;
    act(() => { fireEvent(document, new Event('visibilitychange')); });
    await waitFor(() => expect(wakeLockRequest).toHaveBeenCalledTimes(2));
  });

  it('closes with Esc and with "Kết thúc", stopping the position watch and the screen lock', async () => {
    const { onClose, unmount } = renderDialog();
    await waitFor(() => expect(wakeLockRequest).toHaveBeenCalled());

    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Kết thúc' }));
    expect(onClose).toHaveBeenCalledTimes(2);

    unmount();
    expect(clearWatch).toHaveBeenCalledWith(7);
    expect(release).toHaveBeenCalled();
  });

  it('warns motorbike riders heading into a walking-street zone', () => {
    renderDialog({
      pedestrianZone: { id: 'hoi-an-old-town', name: 'Phố cổ Hội An', polygon: [], restrictedMinutes: [{ start: 900, end: 1290 }] },
    });

    expect(screen.getByText(/Tuyến xe máy được ước tính theo đường ô tô/)).toBeTruthy();
    expect(screen.getByText(/Phố cổ Hội An hạn chế xe máy và ô tô/)).toBeTruthy();
  });
});
