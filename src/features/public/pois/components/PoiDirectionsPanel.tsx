'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

import {
  fetchPoiRoute,
  formatRouteDistance,
  formatRouteDuration,
  type LngLat,
  type PoiRoute,
  type PoiRouteFailure,
  type PoiTravelMode,
} from '../services/poiDirections';
import { AUTO_PREVIEW_MAX_METERS, distanceMeters } from '../utils/poiNavigationProgress';
import { isZoneRestrictedAt, pedestrianZoneNotice, type PedestrianZone } from '../utils/pedestrianZones';

export interface PoiRouteOnMap {
  origin: LngLat;
  route: PoiRoute;
}

/** Who may start live guidance: a Traveler starts it, a guest signs in first, other roles only preview. */
export type PoiNavigationAccess =
  | { kind: 'start'; onStart: (mode: PoiTravelMode) => void }
  | { kind: 'sign-in'; href: string }
  | { kind: 'none' };

interface PoiDirectionsPanelProps {
  destination: LngLat;
  token: string;
  onRouteChange: (value: PoiRouteOnMap | null) => void;
  /** Increments each time the page-level "Chỉ đường" button is pressed; 0 means "not asked yet". */
  startSignal?: number;
  navigation?: PoiNavigationAccess;
  /** Preview the route on load, but only when location access was already granted (never prompts). */
  autoPreview?: boolean;
  pedestrianZone?: PedestrianZone | null;
}

export const POI_TRAVEL_MODES: { value: PoiTravelMode; label: string }[] = [
  { value: 'walking', label: 'Đi bộ' },
  { value: 'motorbike', label: 'Xe máy' },
  { value: 'car', label: 'Ô tô' },
];

export const MOTORBIKE_NOTE = 'Tuyến xe máy được ước tính theo đường ô tô, có thể khác đường thực tế.';

export const ROUTE_ERRORS: Record<PoiRouteFailure, string> = {
  'no-route': 'Không tìm được tuyến đường phù hợp với phương tiện này.',
  'too-far': 'Khoảng cách quá xa để tính tuyến với phương tiện này. Hãy thử Ô tô hoặc kiểm tra lại vị trí của bạn.',
  refused: 'Dịch vụ chỉ đường Mapbox đang không khả dụng. Vui lòng thử lại sau.',
  network: 'Không kết nối được dịch vụ chỉ đường. Vui lòng kiểm tra mạng rồi thử lại.',
};

export function geolocationError(code: number): string {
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

/** Mode selector shared with the guidance screen. */
export function PoiTravelModePicker({ mode, onChange }: { mode: PoiTravelMode; onChange: (mode: PoiTravelMode) => void }) {
  return (
    <div role="radiogroup" aria-label="Phương tiện" className="grid grid-cols-3 gap-2">
      {POI_TRAVEL_MODES.map((item) => (
        <button
          key={item.value}
          type="button"
          role="radio"
          aria-checked={mode === item.value}
          onClick={() => onChange(item.value)}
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
  );
}

/** Motorbike estimate and walking-street hours, shown wherever a vehicle route is offered. */
export function PoiRouteWarnings({ mode, pedestrianZone }: { mode: PoiTravelMode; pedestrianZone?: PedestrianZone | null }) {
  const zone = mode === 'walking' ? null : pedestrianZone;
  if (mode !== 'motorbike' && !zone) return null;
  return (
    <div className="space-y-1 text-xs leading-relaxed">
      {mode === 'motorbike' ? <p className="text-[#5d6a71]">{MOTORBIKE_NOTE}</p> : null}
      {zone ? (
        <p className="rounded-lg bg-[#fff4e5] px-2 py-1.5 font-semibold text-[#7a4a12]">
          {pedestrianZoneNotice(zone)}
          {isZoneRestrictedAt(zone, new Date()) ? <span className="block font-black">Đang trong giờ hạn chế xe.</span> : null}
        </p>
      ) : null}
    </div>
  );
}

type Status =
  | { kind: 'idle' }
  | { kind: 'locating' }
  | { kind: 'routing' }
  | { kind: 'done'; route: PoiRoute; mode: PoiTravelMode }
  | { kind: 'far'; meters: number }
  | { kind: 'error'; message: string };

export function PoiDirectionsPanel({
  destination,
  token,
  onRouteChange,
  startSignal = 0,
  navigation = { kind: 'none' },
  autoPreview = false,
  pedestrianZone = null,
}: PoiDirectionsPanelProps) {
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

  /** [quiet]: an automatic preview never shows an error it was not asked for. */
  function route(origin: LngLat, travelMode: PoiTravelMode, quiet = false) {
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
          setStatus(quiet ? { kind: 'idle' } : { kind: 'error', message: ROUTE_ERRORS[result.reason] });
          onRouteChangeRef.current(null);
        }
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
        originRef.current = origin;
        if (quiet) {
          const meters = distanceMeters(origin, [destLng, destLat]);
          if (meters > AUTO_PREVIEW_MAX_METERS) {
            setStatus({ kind: 'far', meters });
            return;
          }
        }
        route(origin, modeRef.current, quiet);
      },
      (error) => {
        if (attempt !== attemptRef.current) return;
        setStatus(quiet ? { kind: 'idle' } : { kind: 'error', message: geolocationError(error.code) });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  function changeMode(next: PoiTravelMode) {
    if (next === modeRef.current) return;
    modeRef.current = next;
    setMode(next);
    if (originRef.current && (status.kind === 'done' || status.kind === 'routing' || status.kind === 'error')) {
      route(originRef.current, next);
    }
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
      <h3 id="poi-directions-heading" className="text-base font-black text-[#1C2928]">Chỉ đường đến đây</h3>
      <div className="mt-3">
        <PoiTravelModePicker mode={mode} onChange={changeMode} />
      </div>
      <div className="mt-2">
        <PoiRouteWarnings mode={mode} pedestrianZone={pedestrianZone} />
      </div>
      <button
        type="button"
        onClick={() => locate(false)}
        disabled={busy}
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#103B39] bg-white px-3 text-sm font-bold text-[#103B39] disabled:opacity-60"
      >
        Xem tuyến từ vị trí của tôi
      </button>
      {navigation.kind === 'start' ? (
        <button
          type="button"
          onClick={() => navigation.onStart(modeRef.current)}
          className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-3 text-sm font-bold text-white"
        >
          Bắt đầu dẫn đường
        </button>
      ) : null}
      {navigation.kind === 'sign-in' ? (
        <>
          <Link
            href={navigation.href}
            className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-3 text-sm font-bold text-white"
          >
            Bắt đầu dẫn đường
          </Link>
          <p className="mt-1 text-center text-[11px] text-[#5d6a71]">Cần đăng nhập tài khoản du khách để được dẫn đường.</p>
        </>
      ) : null}
      <div aria-live="polite" className="mt-3 text-sm">
        {status.kind === 'locating' ? <p className="text-[#536169]">Đang xác định vị trí của bạn…</p> : null}
        {status.kind === 'routing' ? <p className="text-[#536169]">Đang tìm đường…</p> : null}
        {status.kind === 'error' ? <p className="font-semibold text-[#7A3E34]">{status.message}</p> : null}
        {status.kind === 'far' ? (
          <p className="text-[#536169]">Bạn đang cách điểm này khoảng {Math.round(status.meters / 1000)} km.</p>
        ) : null}
        {status.kind === 'done' ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-base font-black text-[#174B4A]">
              {formatRouteDistance(status.route.distanceMeters)} · {formatRouteDuration(status.route.durationSeconds)}
            </p>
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
