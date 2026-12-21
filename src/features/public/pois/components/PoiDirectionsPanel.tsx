'use client';

import { useEffect, useRef, useState } from 'react';

import {
  fetchPoiRoute,
  formatRouteDistance,
  formatRouteDuration,
  type LngLat,
  type PoiRoute,
  type PoiRouteFailure,
  type PoiRouteResult,
  type PoiTravelMode,
} from '../services/poiDirections';
import { AUTO_PREVIEW_MAX_METERS, distanceMeters } from '../utils/straightDistance';

export interface PoiRouteOnMap {
  origin: LngLat;
  route: PoiRoute;
}

interface PoiDirectionsPanelProps {
  destination: LngLat;
  token: string;
  onRouteChange: (value: PoiRouteOnMap | null) => void;
  /** Increments each time the page-level "Xem khoảng cách" button is pressed; 0 means "not asked yet". */
  startSignal?: number;
  /** Compute on load, but only when location access was already granted (never prompts). */
  autoPreview?: boolean;
}

/** Vehicle first: it is the default route drawn on the map. Motorbikes share the car road graph. */
const POI_TRAVEL_MODES: { value: PoiTravelMode; label: string }[] = [
  { value: 'driving', label: 'Xe máy / Ô tô' },
  { value: 'walking', label: 'Đi bộ' },
];

/** Both modes failed. */
const ROUTE_ERRORS: Record<PoiRouteFailure, string> = {
  'no-route': 'Không tìm được tuyến đường phù hợp từ vị trí của bạn.',
  'too-far': 'Khoảng cách quá xa để tính tuyến. Hãy kiểm tra lại vị trí của bạn.',
  refused: 'Dịch vụ chỉ đường Mapbox đang không khả dụng. Vui lòng thử lại sau.',
  network: 'Không kết nối được dịch vụ chỉ đường. Vui lòng kiểm tra mạng rồi thử lại.',
};

/** One mode failed while the other worked. */
const MODE_ERRORS: Record<PoiRouteFailure, string> = {
  'no-route': 'Không tìm được tuyến đường phù hợp.',
  'too-far': 'Quá xa để tính tuyến với phương tiện này.',
  refused: 'Dịch vụ chỉ đường Mapbox đang không khả dụng.',
  network: 'Không kết nối được dịch vụ chỉ đường.',
};

const arrivalClock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

function geolocationError(code: number): string {
  if (code === 1) return 'Bạn chưa cho phép truy cập vị trí. Hãy bật quyền vị trí cho trang này rồi thử lại.';
  if (code === 3) return 'Định vị quá lâu. Vui lòng thử lại.';
  return 'Không xác định được vị trí hiện tại. Hãy thử lại ở nơi có tín hiệu tốt hơn.';
}

/** True only when the browser says location access is already granted; any doubt means "do not ask". */
async function locationAlreadyGranted(): Promise<boolean> {
  try {
    const permissions = typeof navigator === 'undefined' ? undefined : navigator.permissions;
    if (!permissions?.query) return false;
    const status = await permissions.query({ name: 'geolocation' as PermissionName });
    return status.state === 'granted';
  } catch {
    return false;
  }
}

type Routes = Record<PoiTravelMode, PoiRouteResult>;

type Status =
  | { kind: 'idle' }
  | { kind: 'locating' }
  | { kind: 'routing' }
  | { kind: 'done'; origin: LngLat; routes: Routes; computedAtMs: number }
  | { kind: 'far'; meters: number }
  | { kind: 'error'; message: string };

/**
 * "Khoảng cách đến đây": road distance, travel time and arrival time from the visitor's position, for walking and
 * for motorbike or car at once. Information only (21/12/2026 decision): no live guidance, open to every visitor.
 */
export function PoiDirectionsPanel({
  destination,
  token,
  onRouteChange,
  startSignal = 0,
  autoPreview = false,
}: PoiDirectionsPanelProps) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [selected, setSelected] = useState<PoiTravelMode>('driving');
  const controllerRef = useRef<AbortController | null>(null);
  // Ignores a position that arrives after a newer request or a clear.
  const attemptRef = useRef(0);
  const onRouteChangeRef = useRef(onRouteChange);
  const handledSignalRef = useRef(0);
  const [destLng, destLat] = destination;

  useEffect(() => {
    onRouteChangeRef.current = onRouteChange;
  }, [onRouteChange]);

  function cancel() {
    attemptRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = null;
  }

  /** [quiet]: an automatic preview never shows an error it was not asked for. */
  function route(origin: LngLat, quiet: boolean) {
    cancel();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus({ kind: 'routing' });
    const request = (mode: PoiTravelMode) => fetchPoiRoute(origin, [destLng, destLat], mode, token, controller.signal);
    Promise.all([request('driving'), request('walking')])
      .then(([driving, walking]) => {
        if (controller.signal.aborted) return;
        if (!driving.ok && !walking.ok) {
          setStatus(quiet ? { kind: 'idle' } : { kind: 'error', message: ROUTE_ERRORS[driving.reason] });
          onRouteChangeRef.current(null);
          return;
        }
        const shown = driving.ok ? driving : walking;
        setSelected(driving.ok ? 'driving' : 'walking');
        setStatus({ kind: 'done', origin, routes: { driving, walking }, computedAtMs: Date.now() });
        if (shown.ok) onRouteChangeRef.current({ origin, route: shown.route });
      })
      .catch(() => {
        // Aborted by a newer request, a clear or unmount: nothing to show.
      });
  }

  function locate(quiet: boolean) {
    cancel();
    const geolocation = typeof navigator === 'undefined' ? undefined : navigator.geolocation;
    if (!geolocation) {
      if (!quiet) {
        setStatus({ kind: 'error', message: 'Trình duyệt không hỗ trợ định vị. Hãy dùng trình duyệt khác hoặc sao chép tọa độ.' });
      }
      return;
    }
    const attempt = attemptRef.current;
    if (!quiet) setStatus({ kind: 'locating' });
    geolocation.getCurrentPosition(
      (position) => {
        if (attempt !== attemptRef.current) return;
        const origin: LngLat = [position.coords.longitude, position.coords.latitude];
        if (quiet) {
          const meters = distanceMeters(origin, [destLng, destLat]);
          if (meters > AUTO_PREVIEW_MAX_METERS) {
            setStatus({ kind: 'far', meters });
            return;
          }
        }
        route(origin, quiet);
      },
      (error) => {
        if (attempt !== attemptRef.current) return;
        setStatus(quiet ? { kind: 'idle' } : { kind: 'error', message: geolocationError(error.code) });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  function select(mode: PoiTravelMode) {
    if (status.kind !== 'done') return;
    const result = status.routes[mode];
    if (!result.ok) return;
    setSelected(mode);
    onRouteChangeRef.current({ origin: status.origin, route: result.route });
  }

  function clear() {
    cancel();
    setStatus({ kind: 'idle' });
    onRouteChangeRef.current(null);
  }

  const locateRef = useRef(locate);
  useEffect(() => {
    locateRef.current = locate;
  });

  useEffect(() => {
    if (startSignal > 0 && startSignal !== handledSignalRef.current) {
      handledSignalRef.current = startSignal;
      locateRef.current(false);
    }
  }, [startSignal]);

  useEffect(() => {
    if (!autoPreview) return;
    let active = true;
    void locationAlreadyGranted().then((granted) => {
      if (active && granted && handledSignalRef.current === 0) locateRef.current(true);
    });
    return () => {
      active = false;
    };
  }, [autoPreview]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const busy = status.kind === 'locating' || status.kind === 'routing';

  return (
    <section className="mt-3 rounded-2xl border border-[#d5e0e3] bg-white p-4" aria-labelledby="poi-directions-heading">
      <h3 id="poi-directions-heading" className="text-base font-black text-[#1C2928]">Khoảng cách đến đây</h3>
      <button
        type="button"
        onClick={() => locate(false)}
        disabled={busy}
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#103B39] bg-white px-3 text-sm font-bold text-[#103B39] disabled:opacity-60"
      >
        Xem khoảng cách từ vị trí của tôi
      </button>
      <div aria-live="polite" className="mt-3 text-sm">
        {status.kind === 'locating' ? <p className="text-[#536169]">Đang xác định vị trí của bạn…</p> : null}
        {status.kind === 'routing' ? <p className="text-[#536169]">Đang tính khoảng cách…</p> : null}
        {status.kind === 'error' ? <p className="font-semibold text-[#7A3E34]">{status.message}</p> : null}
        {status.kind === 'far' ? (
          <p className="text-[#536169]">Bạn đang cách điểm này khoảng {Math.round(status.meters / 1000)} km (đường chim bay).</p>
        ) : null}
        {status.kind === 'done' ? (
          <div className="space-y-2">
            <div role="radiogroup" aria-label="Phương tiện vẽ trên bản đồ" className="space-y-2">
              {POI_TRAVEL_MODES.map(({ value, label }) => {
                const result = status.routes[value];
                if (!result.ok) {
                  return (
                    <div key={value} className="rounded-xl border border-dashed border-[#cbd7db] px-3 py-2">
                      <p className="font-bold text-[#29404a]">{label}</p>
                      <p className="text-xs text-[#7A3E34]">{MODE_ERRORS[result.reason]}</p>
                    </div>
                  );
                }
                const active = selected === value;
                const arrival = arrivalClock.format(new Date(status.computedAtMs + result.route.durationSeconds * 1000));
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => select(value)}
                    className={`block w-full rounded-xl border px-3 py-2 text-left transition ${
                      active ? 'border-[#103B39] bg-[#edf8f5]' : 'border-[#cbd7db] bg-white hover:bg-[#f4f8f7]'
                    }`}
                  >
                    <span className="block font-bold text-[#29404a]">{label}</span>
                    <span className="block text-base font-black text-[#174B4A]">
                      {formatRouteDistance(result.route.distanceMeters)} · {formatRouteDuration(result.route.durationSeconds)}
                    </span>
                    <span className="block text-xs text-[#536169]">Nếu đi ngay, đến khoảng {arrival}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#5d6a71]">Bấm một phương tiện để xem tuyến trên bản đồ.</p>
              <button
                type="button"
                onClick={clear}
                className="min-h-11 rounded-xl border border-[#a9c9c3] bg-white px-3 text-sm font-bold text-primary"
              >
                Xóa tuyến
              </button>
            </div>
          </div>
        ) : null}
      </div>
      <p className="mt-2 text-[11px] text-[#68767c]">
        Thời gian do Mapbox ước tính, chưa tính tắc đường. Vị trí của bạn chỉ dùng để tính khoảng cách trên thiết bị này,
        không được lưu lại.
      </p>
    </section>
  );
}
