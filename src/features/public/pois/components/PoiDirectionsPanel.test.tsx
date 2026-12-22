import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PoiDirectionsPanel } from './PoiDirectionsPanel';
import type { PoiRoute, PoiRouteResult, PoiTravelMode } from '../services/poiDirections';

const fetchPoiRoute = vi.fn<(...args: unknown[]) => Promise<PoiRouteResult>>();
vi.mock('../services/poiDirections', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/poiDirections')>()),
  fetchPoiRoute: (...args: unknown[]) => fetchPoiRoute(...args),
}));

const destination: [number, number] = [108.227693, 16.061104];
const origin: [number, number] = [108.2208, 16.0678];
const here = { coords: { latitude: origin[1], longitude: origin[0] } };
const hanoi = { coords: { latitude: 21.0285, longitude: 105.8542 } };
const driving: PoiRoute = { line: [origin, destination], distanceMeters: 1234, durationSeconds: 300 };
const walking: PoiRoute = { line: [origin, [108.224, 16.064], destination], distanceMeters: 1100, durationSeconds: 900 };

/** Both profiles answer unless told otherwise. */
function answer(results: Partial<Record<PoiTravelMode, PoiRouteResult>> = {}) {
  fetchPoiRoute.mockImplementation(async (...args: unknown[]) => {
    const mode = args[2] as PoiTravelMode;
    return results[mode] ?? { ok: true, route: mode === 'walking' ? walking : driving };
  });
}

function stubGeolocation(
  impl: (ok: PositionCallback, fail: PositionErrorCallback) => void,
  permission?: PermissionState | 'unsupported',
) {
  const getCurrentPosition = vi.fn(impl);
  const permissions =
    permission === undefined || permission === 'unsupported'
      ? undefined
      : { query: vi.fn(async () => ({ state: permission })) };
  vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition }, permissions });
  return getCurrentPosition;
}

function renderPanel(props: Partial<Parameters<typeof PoiDirectionsPanel>[0]> = {}) {
  const onRouteChange = vi.fn();
  const view = render(
    <PoiDirectionsPanel destination={destination} token="pk.test" onRouteChange={onRouteChange} {...props} />,
  );
  return { onRouteChange, ...view };
}

const showDistance = () => fireEvent.click(screen.getByRole('button', { name: 'Xem khoảng cách từ vị trí của tôi' }));
const vehicleRow = () => screen.findByRole('radio', { name: /^Xe máy \/ Ô tô/ });
const walkingRow = () => screen.findByRole('radio', { name: /^Đi bộ/ });

describe('PoiDirectionsPanel', () => {
  beforeEach(() => {
    fetchPoiRoute.mockReset();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 21, 14, 0))); // 21:00 in Vietnam
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shows road distance, time and arrival for walking and for motorbike or car, drawing the vehicle route', async () => {
    const geo = stubGeolocation((ok) => ok(here as GeolocationPosition));
    answer();
    const { onRouteChange } = renderPanel();

    expect(screen.getByRole('heading', { name: 'Khoảng cách đến đây' })).toBeTruthy();
    showDistance();

    const vehicle = await vehicleRow();
    expect(vehicle.textContent).toContain('1,2 km · 5 phút');
    expect(vehicle.textContent).toContain('Nếu đi ngay, đến khoảng 21:05');
    expect(vehicle.getAttribute('aria-checked')).toBe('true');
    const foot = await walkingRow();
    expect(foot.textContent).toContain('1,1 km · 15 phút');
    expect(foot.textContent).toContain('Nếu đi ngay, đến khoảng 21:15');
    expect(foot.getAttribute('aria-checked')).toBe('false');

    expect(geo).toHaveBeenCalledWith(expect.any(Function), expect.any(Function),
      expect.objectContaining({ enableHighAccuracy: true, timeout: 10000 }));
    expect(fetchPoiRoute).toHaveBeenCalledTimes(2);
    expect(fetchPoiRoute).toHaveBeenCalledWith(origin, destination, 'walking', 'pk.test', expect.any(AbortSignal));
    expect(fetchPoiRoute).toHaveBeenCalledWith(origin, destination, 'driving', 'pk.test', expect.any(AbortSignal));
    expect(onRouteChange).toHaveBeenLastCalledWith({ origin, route: driving });
  });

  it('draws the walking route when picked, without locating or routing again', async () => {
    const geo = stubGeolocation((ok) => ok(here as GeolocationPosition));
    answer();
    const { onRouteChange } = renderPanel();
    showDistance();

    fireEvent.click(await walkingRow());

    expect((await walkingRow()).getAttribute('aria-checked')).toBe('true');
    expect(onRouteChange).toHaveBeenLastCalledWith({ origin, route: walking });
    expect(fetchPoiRoute).toHaveBeenCalledTimes(2);
    expect(geo).toHaveBeenCalledTimes(1);
  });

  it('offers no live guidance and needs no sign-in', () => {
    renderPanel();

    expect(screen.queryByText(/dẫn đường/i)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('keeps the vehicle row when walking cannot be computed', async () => {
    stubGeolocation((ok) => ok(here as GeolocationPosition));
    answer({ walking: { ok: false, reason: 'too-far' } });
    const { onRouteChange } = renderPanel();
    showDistance();

    expect((await vehicleRow()).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('radio', { name: /^Đi bộ/ })).toBeNull();
    expect(screen.getByText('Quá xa để tính tuyến với phương tiện này.')).toBeTruthy();
    expect(onRouteChange).toHaveBeenLastCalledWith({ origin, route: driving });
  });

  it('draws the walking route when only walking can be computed', async () => {
    stubGeolocation((ok) => ok(here as GeolocationPosition));
    answer({ driving: { ok: false, reason: 'no-route' } });
    const { onRouteChange } = renderPanel();
    showDistance();

    expect((await walkingRow()).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Không tìm được tuyến đường phù hợp.')).toBeTruthy();
    expect(onRouteChange).toHaveBeenLastCalledWith({ origin, route: walking });
  });

  it.each([
    ['no-route', 'Không tìm được tuyến đường phù hợp'],
    ['too-far', 'Khoảng cách quá xa để tính tuyến'],
    ['refused', 'Dịch vụ chỉ đường Mapbox đang không khả dụng'],
    ['network', 'Không kết nối được dịch vụ chỉ đường'],
  ] as const)('explains a %s failure of both modes and keeps no route on the map', async (reason, message) => {
    stubGeolocation((ok) => ok(here as GeolocationPosition));
    answer({ walking: { ok: false, reason }, driving: { ok: false, reason } });
    const { onRouteChange } = renderPanel();

    showDistance();

    expect(await screen.findByText(new RegExp(message))).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(onRouteChange).toHaveBeenLastCalledWith(null);
  });

  describe('automatic preview', () => {
    it('computes by itself when location is already allowed and the POI is within 50 km', async () => {
      const geo = stubGeolocation((ok) => ok(here as GeolocationPosition), 'granted');
      answer();

      renderPanel({ autoPreview: true });

      expect((await vehicleRow()).textContent).toContain('1,2 km · 5 phút');
      expect(geo).toHaveBeenCalledTimes(1);
      expect(fetchPoiRoute).toHaveBeenCalledTimes(2);
    });

    it('only states the straight-line distance when the traveler is more than 50 km away', async () => {
      stubGeolocation((ok) => ok(hanoi as GeolocationPosition), 'granted');

      renderPanel({ autoPreview: true });

      expect(await screen.findByText(/Bạn đang cách điểm này khoảng \d+ km \(đường chim bay\)/)).toBeTruthy();
      expect(fetchPoiRoute).not.toHaveBeenCalled();
    });

    it.each([['prompt'], ['denied'], ['unsupported']] as const)(
      'never asks for the position on its own when permission is %s',
      async (permission) => {
        const geo = stubGeolocation((ok) => ok(here as GeolocationPosition), permission);

        renderPanel({ autoPreview: true });
        await act(async () => { await Promise.resolve(); });

        expect(geo).not.toHaveBeenCalled();
      },
    );

    it('stays quiet when the automatic attempt fails', async () => {
      stubGeolocation((_ok, fail) => fail({ code: 2, message: '' } as GeolocationPositionError), 'granted');

      renderPanel({ autoPreview: true });
      await act(async () => { await Promise.resolve(); });

      expect(screen.queryByText(/Không xác định được vị trí/)).toBeNull();
    });
  });

  it('clears the route', async () => {
    stubGeolocation((ok) => ok(here as GeolocationPosition));
    answer();
    const { onRouteChange } = renderPanel();
    showDistance();
    await vehicleRow();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa tuyến' }));

    expect(screen.queryByRole('radio')).toBeNull();
    expect(onRouteChange).toHaveBeenLastCalledWith(null);
  });

  it('starts by itself each time the page-level "Xem khoảng cách" button asks, dropping the previous requests', async () => {
    stubGeolocation((ok) => ok(here as GeolocationPosition));
    fetchPoiRoute.mockImplementation(() => new Promise(() => {}));
    const { rerender, onRouteChange } = renderPanel({ startSignal: 0 });
    expect(fetchPoiRoute).not.toHaveBeenCalled();

    rerender(<PoiDirectionsPanel destination={destination} token="pk.test" onRouteChange={onRouteChange} startSignal={1} />);
    await waitFor(() => expect(fetchPoiRoute).toHaveBeenCalledTimes(2));
    const firstSignals = fetchPoiRoute.mock.calls.map((call) => call[4] as AbortSignal);

    answer();
    rerender(<PoiDirectionsPanel destination={destination} token="pk.test" onRouteChange={onRouteChange} startSignal={2} />);

    expect((await vehicleRow()).textContent).toContain('1,2 km · 5 phút');
    expect(firstSignals.every((signal) => signal.aborted)).toBe(true);
  });

  it.each([
    [1, 'Bạn chưa cho phép truy cập vị trí'],
    [2, 'Không xác định được vị trí hiện tại'],
    [3, 'Định vị quá lâu'],
  ])('explains geolocation error %i', async (code, message) => {
    stubGeolocation((_ok, fail) => fail({ code, message: '' } as GeolocationPositionError));
    renderPanel();

    showDistance();

    expect(await screen.findByText(new RegExp(message))).toBeTruthy();
    expect(fetchPoiRoute).not.toHaveBeenCalled();
  });

  it('explains a browser without geolocation', async () => {
    vi.stubGlobal('navigator', { ...navigator, geolocation: undefined });
    renderPanel();

    showDistance();

    expect(await screen.findByText(/Trình duyệt không hỗ trợ định vị/)).toBeTruthy();
  });

  it('aborts in-flight requests on unmount', async () => {
    stubGeolocation((ok) => ok(here as GeolocationPosition));
    fetchPoiRoute.mockImplementation(() => new Promise(() => {}));
    const { unmount } = renderPanel();
    showDistance();
    await waitFor(() => expect(fetchPoiRoute).toHaveBeenCalledTimes(2));
    const signals = fetchPoiRoute.mock.calls.map((call) => call[4] as AbortSignal);

    act(() => unmount());

    expect(signals.every((signal) => signal.aborted)).toBe(true);
  });
});
