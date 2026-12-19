'use client';

import { useEffect, useRef, useState } from 'react';

import {
  fetchPoiRoute,
  formatRouteDistance,
  formatRouteDuration,
  type LngLat,
  type PoiRoute,
  type PoiRouteFailure,
  type PoiTravelMode,
} from '../services/poiDirections';

export interface PoiRouteOnMap {
  origin: LngLat;
  route: PoiRoute;
}

interface PoiDirectionsPanelProps {
  destination: LngLat;
  token: string;
  onRouteChange: (value: PoiRouteOnMap | null) => void;
  /** Increments each time the page-level "Chỉ đường" button is pressed; 0 means "not asked yet". */
  startSignal?: number;
}

const MODES: { value: PoiTravelMode; label: string }[] = [
  { value: 'walking', label: 'Đi bộ' },
  { value: 'motorbike', label: 'Xe máy' },
  { value: 'car', label: 'Ô tô' },
];

const ROUTE_ERRORS: Record<PoiRouteFailure, string> = {
  'no-route': 'Không tìm được tuyến đường phù hợp với phương tiện này.',
  'too-far': 'Khoảng cách quá xa để tính tuyến với phương tiện này. Hãy thử Ô tô hoặc kiểm tra lại vị trí của bạn.',
  refused: 'Dịch vụ chỉ đường Mapbox đang không khả dụng. Vui lòng thử lại sau.',
  network: 'Không kết nối được dịch vụ chỉ đường. Vui lòng kiểm tra mạng rồi thử lại.',
};

function geolocationError(code: number): string {
  if (code === 1) return 'Bạn chưa cho phép truy cập vị trí. Hãy bật quyền vị trí cho trang này rồi thử lại.';
  if (code === 3) return 'Định vị quá lâu. Vui lòng thử lại.';
  return 'Không xác định được vị trí hiện tại. Hãy thử lại ở nơi có tín hiệu tốt hơn.';
}

type Status =
  | { kind: 'idle' }
  | { kind: 'locating' }
  | { kind: 'routing' }
  | { kind: 'done'; route: PoiRoute; mode: PoiTravelMode }
  | { kind: 'error'; message: string };

export function PoiDirectionsPanel({ destination, token, onRouteChange, startSignal = 0 }: PoiDirectionsPanelProps) {
  const [mode, setMode] = useState<PoiTravelMode>('motorbike');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const modeRef = useRef(mode);
  const originRef = useRef<LngLat | null>(null);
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

  function route(origin: LngLat, travelMode: PoiTravelMode) {
    cancel();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus({ kind: 'routing' });
    fetchPoiRoute(origin, [destLng, destLat], travelMode, token, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.ok) {
          setStatus({ kind: 'done', route: result.route, mode: travelMode });
          onRouteChangeRef.current({ origin, route: result.route });
        } else {
          setStatus({ kind: 'error', message: ROUTE_ERRORS[result.reason] });
          onRouteChangeRef.current(null);
        }
      })
      .catch(() => {
        // Aborted by a newer request, a clear or unmount: nothing to show.
      });
  }

  function start() {
    cancel();
    const geolocation = typeof navigator === 'undefined' ? undefined : navigator.geolocation;
    if (!geolocation) {
      setStatus({ kind: 'error', message: 'Trình duyệt không hỗ trợ định vị. Hãy dùng trình duyệt khác hoặc sao chép tọa độ.' });
      return;
    }
    const attempt = attemptRef.current;
    setStatus({ kind: 'locating' });
    geolocation.getCurrentPosition(
      (position) => {
        if (attempt !== attemptRef.current) return;
        const origin: LngLat = [position.coords.longitude, position.coords.latitude];
        originRef.current = origin;
        route(origin, modeRef.current);
      },
      (error) => {
        if (attempt !== attemptRef.current) return;
        setStatus({ kind: 'error', message: geolocationError(error.code) });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  function changeMode(next: PoiTravelMode) {
    if (next === modeRef.current) return;
    modeRef.current = next;
    setMode(next);
    if (originRef.current && status.kind !== 'idle' && status.kind !== 'locating') route(originRef.current, next);
  }

  function clear() {
    cancel();
    setStatus({ kind: 'idle' });
    onRouteChangeRef.current(null);
  }

  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
  });

  useEffect(() => {
    if (startSignal > 0 && startSignal !== handledSignalRef.current) {
      handledSignalRef.current = startSignal;
      startRef.current();
    }
  }, [startSignal]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const busy = status.kind === 'locating' || status.kind === 'routing';

  return (
    <section className="mt-3 rounded-2xl border border-[#d5e0e3] bg-white p-4" aria-labelledby="poi-directions-heading">
      <h3 id="poi-directions-heading" className="text-base font-black text-[#1C2928]">Chỉ đường đến đây</h3>
      <div role="radiogroup" aria-label="Phương tiện" className="mt-3 grid grid-cols-3 gap-2">
        {MODES.map((item) => (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={mode === item.value}
            onClick={() => changeMode(item.value)}
            className={`min-h-11 rounded-xl border px-2 text-sm font-bold transition ${
              mode === item.value
                ? 'border-[#103B39] bg-[#103B39] text-white'
                : 'border-[#cbd7db] bg-white text-[#29404a] hover:bg-[#edf8f5]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-3 text-sm font-bold text-white disabled:opacity-60"
      >
        Chỉ đường từ vị trí của tôi
      </button>
      <div aria-live="polite" className="mt-3 text-sm">
        {status.kind === 'locating' ? <p className="text-[#536169]">Đang xác định vị trí của bạn…</p> : null}
        {status.kind === 'routing' ? <p className="text-[#536169]">Đang tìm đường…</p> : null}
        {status.kind === 'error' ? <p className="font-semibold text-[#7A3E34]">{status.message}</p> : null}
        {status.kind === 'done' ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-base font-black text-[#174B4A]">
                {formatRouteDistance(status.route.distanceMeters)} · {formatRouteDuration(status.route.durationSeconds)}
              </p>
              {status.mode === 'motorbike' ? (
                <p className="mt-1 text-xs text-[#5d6a71]">Thời gian xe máy được ước tính theo đường ô tô.</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={clear}
              className="min-h-11 rounded-xl border border-[#a9c9c3] bg-white px-3 text-sm font-bold text-primary"
            >
              Xóa tuyến
            </button>
          </div>
        ) : null}
      </div>
      <p className="mt-2 text-[11px] text-[#68767c]">Vị trí của bạn chỉ dùng để tính tuyến trên thiết bị này, không được lưu lại.</p>
    </section>
  );
}
