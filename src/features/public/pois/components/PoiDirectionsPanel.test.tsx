import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PoiDirectionsPanel } from './PoiDirectionsPanel';
import type { PoiRouteResult } from '../services/poiDirections';

const fetchPoiRoute = vi.fn<(...args: unknown[]) => Promise<PoiRouteResult>>();
vi.mock('../services/poiDirections', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/poiDirections')>()),
  fetchPoiRoute: (...args: unknown[]) => fetchPoiRoute(...args),
}));

const destination: [number, number] = [108.227693, 16.061104];
const here = { coords: { latitude: 16.0678, longitude: 108.2208 } };
const route = { line: [[108.2208, 16.0678], [108.227693, 16.061104]] as [number, number][], distanceMeters: 1234, durationSeconds: 300, steps: [] };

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

const hanoi = { coords: { latitude: 21.0285, longitude: 105.8542 } };
const chuaCau: [number, number] = [108.3277, 15.877];
const oldTown = { id: 'hoi-an-old-town', name: 'Phố cổ Hội An', polygon: [], restrictedMinutes: [{ start: 900, end: 1290 }] };

function renderPanel(props: Partial<Parameters<typeof PoiDirectionsPanel>[0]> = {}) {
  const onRouteChange = vi.fn();
  const view = render(
    <PoiDirectionsPanel destination={destination} token="pk.test" onRouteChange={onRouteChange} {...props} />,
  );
  return { onRouteChange, ...view };
}

describe('PoiDirectionsPanel', () => {
  beforeEach(() => {
    fetchPoiRoute.mockReset();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('routes from the current position to the POI with the chosen mode and shows distance and time', async () => {
    const geo = stubGeolocation((ok) => ok(here as GeolocationPosition));
    fetchPoiRoute.mockResolvedValue({ ok: true, route });
    const { onRouteChange } = renderPanel();

    fireEvent.click(screen.getByRole('radio', { name: 'Đi bộ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' }));

    expect(await screen.findByText('1,2 km · 5 phút')).toBeTruthy();
    expect(geo).toHaveBeenCalledWith(expect.any(Function), expect.any(Function),
      expect.objectContaining({ enableHighAccuracy: true, timeout: 10000 }));
    expect(fetchPoiRoute).toHaveBeenCalledWith([108.2208, 16.0678], destination, 'walking', 'pk.test', expect.any(AbortSignal));
    expect(onRouteChange).toHaveBeenLastCalledWith({ origin: [108.2208, 16.0678], route });
  });

  it('defaults to motorbike and says its time is estimated on the car road graph', async () => {
    stubGeolocation((ok) => ok(here as GeolocationPosition));
    fetchPoiRoute.mockResolvedValue({ ok: true, route });
    renderPanel();

    expect(screen.getByRole('radio', { name: 'Xe máy' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' }));

    expect(await screen.findByText('1,2 km · 5 phút')).toBeTruthy();
    expect(screen.getByText('Tuyến xe máy được ước tính theo đường ô tô, có thể khác đường thực tế.')).toBeTruthy();
    expect(fetchPoiRoute.mock.calls[0][2]).toBe('motorbike');
  });

  it('shows the motorbike note as soon as motorbike is chosen, and hides it for walking', () => {
    renderPanel();

    expect(screen.getByText(/Tuyến xe máy được ước tính theo đường ô tô/)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Đi bộ' }));
    expect(screen.queryByText(/Tuyến xe máy được ước tính/)).toBeNull();
  });

  describe('starting guidance', () => {
    it('lets a Traveler start guidance with the chosen mode', () => {
      const onStart = vi.fn();
      renderPanel({ navigation: { kind: 'start', onStart } });

      fireEvent.click(screen.getByRole('radio', { name: 'Ô tô' }));
      fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu dẫn đường' }));

      expect(onStart).toHaveBeenCalledWith('car');
    });

    it('sends a guest to sign in first, coming back to guidance', () => {
      renderPanel({ navigation: { kind: 'sign-in', href: '/sign-in?returnUrl=%2Fpois%2F13%3Fnavigate%3D1' } });

      const link = screen.getByRole('link', { name: /Bắt đầu dẫn đường/ });
      expect(link.getAttribute('href')).toBe('/sign-in?returnUrl=%2Fpois%2F13%3Fnavigate%3D1');
      expect(screen.getByText('Cần đăng nhập tài khoản du khách để được dẫn đường.')).toBeTruthy();
    });

    it('offers no guidance to other roles, who can still preview the route', () => {
      renderPanel({ navigation: { kind: 'none' } });

      expect(screen.queryByText(/Bắt đầu dẫn đường/)).toBeNull();
      expect(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' })).toBeTruthy();
    });
  });

  describe('automatic preview', () => {
    it('routes by itself when location is already allowed and the POI is within 50 km', async () => {
      const geo = stubGeolocation((ok) => ok(here as GeolocationPosition), 'granted');
      fetchPoiRoute.mockResolvedValue({ ok: true, route });

      renderPanel({ autoPreview: true });

      expect(await screen.findByText('1,2 km · 5 phút')).toBeTruthy();
      expect(geo).toHaveBeenCalledTimes(1);
      expect(fetchPoiRoute.mock.calls[0][2]).toBe('motorbike');
    });

    it('only states the distance when the traveler is more than 50 km away', async () => {
      stubGeolocation((ok) => ok(hanoi as GeolocationPosition), 'granted');

      renderPanel({ autoPreview: true });

      expect(await screen.findByText(/Bạn đang cách điểm này khoảng \d+ km/)).toBeTruthy();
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

  describe('walking-street zone', () => {
    afterEach(() => vi.useRealTimers());

    it('warns motorbike and car riders about the restricted hours', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(Date.UTC(2026, 11, 21, 1, 0))); // 8:00 in Vietnam
      renderPanel({ destination: chuaCau, pedestrianZone: oldTown });

      expect(screen.getByText(/Phố cổ Hội An hạn chế xe máy và ô tô theo khung giờ/)).toBeTruthy();
      expect(screen.queryByText('Đang trong giờ hạn chế xe.')).toBeNull();
    });

    it('says when the restriction is in force now', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(Date.UTC(2026, 11, 21, 9, 0))); // 16:00 in Vietnam
      renderPanel({ destination: chuaCau, pedestrianZone: oldTown });

      expect(screen.getByText('Đang trong giờ hạn chế xe.')).toBeTruthy();
    });

    it('does not warn walkers', () => {
      renderPanel({ destination: chuaCau, pedestrianZone: oldTown });

      fireEvent.click(screen.getByRole('radio', { name: 'Đi bộ' }));

      expect(screen.queryByText(/hạn chế xe máy và ô tô/)).toBeNull();
    });
  });

  it('re-routes from the same position when the mode changes, without asking for the position again', async () => {
    const geo = stubGeolocation((ok) => ok(here as GeolocationPosition));
    fetchPoiRoute.mockResolvedValue({ ok: true, route });
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' }));
    await screen.findByText('1,2 km · 5 phút');

    fireEvent.click(screen.getByRole('radio', { name: 'Ô tô' }));

    await waitFor(() => expect(fetchPoiRoute).toHaveBeenCalledTimes(2));
    expect(fetchPoiRoute.mock.calls[1][2]).toBe('car');
    expect(geo).toHaveBeenCalledTimes(1);
  });

  it('aborts the previous request when a new one starts', async () => {
    stubGeolocation((ok) => ok(here as GeolocationPosition));
    fetchPoiRoute.mockImplementationOnce(() => new Promise(() => {})).mockResolvedValue({ ok: true, route });
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' }));
    await waitFor(() => expect(fetchPoiRoute).toHaveBeenCalledTimes(1));
    const firstSignal = fetchPoiRoute.mock.calls[0][4] as AbortSignal;

    fireEvent.click(screen.getByRole('radio', { name: 'Đi bộ' }));

    await waitFor(() => expect(firstSignal.aborted).toBe(true));
  });

  it('clears the route', async () => {
    stubGeolocation((ok) => ok(here as GeolocationPosition));
    fetchPoiRoute.mockResolvedValue({ ok: true, route });
    const { onRouteChange } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' }));
    await screen.findByText('1,2 km · 5 phút');

    fireEvent.click(screen.getByRole('button', { name: 'Xóa tuyến' }));

    expect(screen.queryByText('1,2 km · 5 phút')).toBeNull();
    expect(onRouteChange).toHaveBeenLastCalledWith(null);
  });

  it('starts by itself each time the page-level "Chỉ đường" button asks', async () => {
    stubGeolocation((ok) => ok(here as GeolocationPosition));
    fetchPoiRoute.mockResolvedValue({ ok: true, route });
    const { rerender, onRouteChange } = renderPanel({ startSignal: 0 });
    expect(fetchPoiRoute).not.toHaveBeenCalled();

    rerender(<PoiDirectionsPanel destination={destination} token="pk.test" onRouteChange={onRouteChange} startSignal={1} />);

    expect(await screen.findByText('1,2 km · 5 phút')).toBeTruthy();
  });

  it.each([
    [1, 'Bạn chưa cho phép truy cập vị trí'],
    [2, 'Không xác định được vị trí hiện tại'],
    [3, 'Định vị quá lâu'],
  ])('explains geolocation error %i', async (code, message) => {
    stubGeolocation((_ok, fail) => fail({ code, message: '' } as GeolocationPositionError));
    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' }));

    expect(await screen.findByText(new RegExp(message))).toBeTruthy();
    expect(fetchPoiRoute).not.toHaveBeenCalled();
  });

  it('explains a browser without geolocation', async () => {
    vi.stubGlobal('navigator', { ...navigator, geolocation: undefined });
    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' }));

    expect(await screen.findByText(/Trình duyệt không hỗ trợ định vị/)).toBeTruthy();
  });

  it.each([
    ['no-route', 'Không tìm được tuyến đường'],
    ['too-far', 'Khoảng cách quá xa'],
    ['refused', 'Dịch vụ chỉ đường Mapbox đang không khả dụng'],
    ['network', 'Không kết nối được dịch vụ chỉ đường'],
  ] as const)('explains a %s failure and keeps no route on the map', async (reason, message) => {
    stubGeolocation((ok) => ok(here as GeolocationPosition));
    fetchPoiRoute.mockResolvedValue({ ok: false, reason });
    const { onRouteChange } = renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' }));

    expect(await screen.findByText(new RegExp(message))).toBeTruthy();
    expect(onRouteChange).toHaveBeenLastCalledWith(null);
  });

  it('aborts an in-flight request on unmount', async () => {
    stubGeolocation((ok) => ok(here as GeolocationPosition));
    fetchPoiRoute.mockImplementation(() => new Promise(() => {}));
    const { unmount } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Xem tuyến từ vị trí của tôi' }));
    await waitFor(() => expect(fetchPoiRoute).toHaveBeenCalled());
    const signal = fetchPoiRoute.mock.calls[0][4] as AbortSignal;

    act(() => unmount());

    expect(signal.aborted).toBe(true);
  });
});
