'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';

import {
  fetchPoiRoute,
  formatRouteDistance,
  formatRouteDuration,
  type LngLat,
  type PoiRoute,
  type PoiTravelMode,
} from '../services/poiDirections';
import { createOffRouteMonitor, hasArrived, routeProgress } from '../utils/poiNavigationProgress';
import type { PedestrianZone } from '../utils/pedestrianZones';
import { PoiRouteWarnings, PoiTravelModePicker, ROUTE_ERRORS, geolocationError } from './PoiDirectionsPanel';

const ROUTE_SOURCE = 'poi-nav-route';
const ROUTE_LAYER = 'poi-nav-route-line';

export interface PoiNavigationDialogProps {
  destination: LngLat;
  name: string;
  token: string;
  initialMode?: PoiTravelMode;
  pedestrianZone?: PedestrianZone | null;
  onClose: () => void;
}

interface Fix {
  lngLat: LngLat;
  accuracy: number | null;
}

type Phase =
  | { kind: 'locating' }
  | { kind: 'routing' }
  | { kind: 'navigating' }
  | { kind: 'arrived' }
  | { kind: 'error'; message: string };

const arrivalClock = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

/**
 * Full-screen guidance to one POI for a signed-in Traveler. Not UC-13: no navigation session, no itinerary,
 * nothing stored or sent to TripMate. The browser keeps the position only while this screen is open and visible.
 */
export function PoiNavigationDialog({
  destination,
  name,
  token,
  initialMode = 'motorbike',
  pedestrianZone = null,
  onClose,
}: PoiNavigationDialogProps) {
  const [mode, setMode] = useState<PoiTravelMode>(initialMode);
  const [fix, setFix] = useState<Fix | null>(null);
  const [route, setRoute] = useState<PoiRoute | null>(null);
  const [phase, setPhase] = useState<Phase>(() =>
    typeof navigator !== 'undefined' && typeof navigator.geolocation?.watchPosition === 'function'
      ? { kind: 'locating' }
      : { kind: 'error', message: 'Trình duyệt không hỗ trợ định vị nên không thể dẫn đường.' },
  );
  // Time of the latest fix, for the arrival clock (render must stay pure).
  const [fixedAtMs, setFixedAtMs] = useState(() => Date.now());
  const [signalLost, setSignalLost] = useState(false);
  const [rerouteNote, setRerouteNote] = useState<string | null>(null);
  const [following, setFollowing] = useState(true);
  const [mapLoaded, setMapLoaded] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const userMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const watchIdRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const monitorRef = useRef(createOffRouteMonitor());
  const routeRef = useRef<PoiRoute | null>(null);
  const modeRef = useRef(mode);
  const arrivedRef = useRef(false);
  const fittedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const [destLng, destLat] = destination;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  function stopWatching() {
    if (watchIdRef.current !== null) navigator.geolocation?.clearWatch(watchIdRef.current);
    watchIdRef.current = null;
  }

  function releaseWakeLock() {
    const sentinel = wakeLockRef.current;
    wakeLockRef.current = null;
    void sentinel?.release().catch(() => undefined);
  }

  async function requestWakeLock() {
    const wakeLock = (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> } }).wakeLock;
    if (!wakeLock || arrivedRef.current) return;
    try {
      wakeLockRef.current = await wakeLock.request('screen');
    } catch {
      // Battery saver or an unsupported browser: guidance still works while the screen stays on.
    }
  }

  function requestRoute(origin: LngLat, travelMode: PoiTravelMode) {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const rerouting = routeRef.current !== null;
    if (rerouting) setRerouteNote('Đang tính lại tuyến…');
    else setPhase({ kind: 'routing' });
    fetchPoiRoute(origin, [destLng, destLat], travelMode, token, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.ok) {
          routeRef.current = result.route;
          monitorRef.current.reset();
          setRoute(result.route);
          setRerouteNote(null);
          if (!arrivedRef.current) setPhase({ kind: 'navigating' });
        } else if (rerouting) {
          setRerouteNote('Chưa tính lại được tuyến. Vẫn giữ tuyến cũ.');
        } else {
          setPhase({ kind: 'error', message: ROUTE_ERRORS[result.reason] });
        }
      })
      .catch(() => {
        // Aborted by a newer request or by closing the screen.
      });
  }

  /** Each position fix: first route, arrival, then the off-route check. */
  function handleFix(next: Fix) {
    setSignalLost(false);
    setFix(next);
    setFixedAtMs(Date.now());
    if (arrivedRef.current) return;
    const current = routeRef.current;
    if (!current) {
      if (!controllerRef.current) requestRoute(next.lngLat, modeRef.current);
      return;
    }
    if (hasArrived(next.lngLat, next.accuracy, [destLng, destLat])) {
      arrivedRef.current = true;
      stopWatching();
      releaseWakeLock();
      setPhase({ kind: 'arrived' });
      return;
    }
    const { distanceToRouteMeters } = routeProgress(next.lngLat, current);
    if (monitorRef.current.observe(distanceToRouteMeters, next.accuracy, Date.now())) {
      requestRoute(next.lngLat, modeRef.current);
    }
  }

  // Latest handlers for long-lived browser callbacks.
  const handleFixRef = useRef(handleFix);
  const requestWakeLockRef = useRef(requestWakeLock);
  useEffect(() => {
    handleFixRef.current = handleFix;
    requestWakeLockRef.current = requestWakeLock;
  });

  // Map.
  useEffect(() => {
    if (!containerRef.current) return;
    let map: mapboxgl.Map;
    try {
      mapboxgl.accessToken = token;
      map = new mapboxgl.Map({
        container: containerRef.current,
        style: 'mapbox://styles/mapbox/streets-v12',
        center: [destLng, destLat],
        zoom: 14,
        attributionControl: true,
      });
    } catch {
      return;
    }
    map.addControl(new mapboxgl.NavigationControl({ showCompass: true, showZoom: true }), 'top-right');
    const pin = document.createElement('div');
    pin.className = 'h-5 w-5 rounded-full border-4 border-white bg-[#103B39] shadow-lg ring-4 ring-[#103B39]/25';
    pin.setAttribute('role', 'img');
    pin.setAttribute('aria-label', `Vị trí ${name}`);
    const destinationMarker = new mapboxgl.Marker({ element: pin }).setLngLat([destLng, destLat]).addTo(map);
    map.on('load', () => {
      map.resize();
      setMapLoaded(true);
    });
    // Panning by hand stops the camera from following until "Về vị trí của tôi".
    map.on('dragstart', () => setFollowing(false));
    mapRef.current = map;
    return () => {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      destinationMarker.remove();
      map.remove();
      mapRef.current = null;
    };
  }, [destLat, destLng, name, token]);

  // Position, wake lock, keyboard and page visibility for as long as the screen is open.
  useEffect(() => {
    const geolocation = typeof navigator === 'undefined' ? undefined : navigator.geolocation;
    if (geolocation?.watchPosition) {
      watchIdRef.current = geolocation.watchPosition(
        (position) =>
          handleFixRef.current({
            lngLat: [position.coords.longitude, position.coords.latitude],
            accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
          }),
        (error) => {
          if (error.code === 1) {
            stopWatching();
            setPhase({ kind: 'error', message: geolocationError(1) });
          } else {
            setSignalLost(true);
          }
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
      );
    }
    void requestWakeLockRef.current();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    const onVisible = () => {
      // Browsers drop the lock whenever the page is hidden; take it again on return.
      const held = wakeLockRef.current && !wakeLockRef.current.released;
      if (document.visibilityState === 'visible' && !held) void requestWakeLockRef.current();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisible);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisible);
      document.body.style.overflow = previousOverflow;
      controllerRef.current?.abort();
      stopWatching();
      releaseWakeLock();
    };
  }, []);

  const progress = useMemo(() => (fix && route ? routeProgress(fix.lngLat, route) : null), [fix, route]);

  // User marker and camera.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || !fix) return;
    if (!userMarkerRef.current) {
      const dot = document.createElement('div');
      dot.className = 'h-4 w-4 rounded-full border-2 border-white bg-[#2563eb] shadow-md ring-4 ring-[#2563eb]/25';
      dot.setAttribute('role', 'img');
      dot.setAttribute('aria-label', 'Vị trí của bạn');
      userMarkerRef.current = new mapboxgl.Marker({ element: dot });
    }
    userMarkerRef.current.setLngLat(fix.lngLat).addTo(map);
    if (following && fittedRef.current) map.easeTo({ center: fix.lngLat, zoom: Math.max(map.getZoom?.() ?? 16, 16), duration: 500 });
  }, [fix, following, mapLoaded]);

  // Route line; the first route is framed whole, later ones follow the traveler.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || !route) return;
    const data = { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: route.line } };
    const source = map.getSource(ROUTE_SOURCE) as { setData?: (value: unknown) => void } | undefined;
    if (source) {
      source.setData?.(data);
    } else {
      map.addSource(ROUTE_SOURCE, { type: 'geojson', data });
      map.addLayer({
        id: ROUTE_LAYER,
        type: 'line',
        source: ROUTE_SOURCE,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#103B39', 'line-width': 6, 'line-opacity': 0.9 },
      });
    }
    if (!fittedRef.current) {
      fittedRef.current = true;
      const bounds = route.line.reduce((box, point) => box.extend(point), new mapboxgl.LngLatBounds(route.line[0], route.line[0]));
      map.fitBounds(bounds, { padding: 64, maxZoom: 16, duration: 600 });
    }
  }, [route, mapLoaded]);

  function changeMode(next: PoiTravelMode) {
    if (next === modeRef.current) return;
    modeRef.current = next;
    setMode(next);
    if (fix && !arrivedRef.current) {
      routeRef.current = null;
      setRoute(null);
      requestRoute(fix.lngLat, next);
    }
  }

  function recenter() {
    setFollowing(true);
    if (fix) mapRef.current?.easeTo({ center: fix.lngLat, zoom: 16, duration: 500 });
  }

  const remainingMeters = progress?.remainingMeters ?? route?.distanceMeters ?? null;
  const remainingSeconds = progress?.remainingSeconds ?? route?.durationSeconds ?? null;

  let banner: string;
  let bannerDetail: string | null = null;
  if (phase.kind === 'error') banner = phase.message;
  else if (phase.kind === 'arrived') banner = `Bạn đã đến ${name}`;
  else if (phase.kind === 'locating') banner = 'Đang xác định vị trí của bạn…';
  else if (phase.kind === 'routing') banner = 'Đang tìm đường…';
  else if (progress?.nextStep) {
    banner = progress.nextStep.instruction;
    bannerDetail = progress.distanceToNextStepMeters !== null ? `sau ${formatRouteDistance(progress.distanceToNextStepMeters)}` : null;
  } else banner = `Tiếp tục đến ${name}`;

  return (
    <div className="fixed inset-0 z-[80] flex items-stretch justify-center bg-black/40 sm:p-6" lang="vi">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="poi-navigation-title"
        className="relative flex h-full w-full max-w-6xl flex-col overflow-hidden bg-white sm:rounded-3xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-[#d5e0e3] px-4 py-3">
          <h2 id="poi-navigation-title" className="truncate text-base font-black text-[#1C2928]">Dẫn đường đến {name}</h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="min-h-11 shrink-0 rounded-xl border border-[#a9c9c3] px-4 text-sm font-bold text-primary"
          >
            Kết thúc
          </button>
        </header>

        <div
          aria-live="polite"
          data-testid="poi-navigation-banner"
          className={`px-4 py-3 ${phase.kind === 'error' ? 'bg-[#fdecea] text-[#7A3E34]' : 'bg-[#103B39] text-white'}`}
        >
          <p className="text-lg font-black leading-snug">{banner}</p>
          {bannerDetail ? <p className="text-sm font-semibold opacity-90">{bannerDetail}</p> : null}
        </div>

        <div className="relative min-h-0 flex-1" data-lenis-prevent="true">
          <div ref={containerRef} data-testid="poi-navigation-map" className="absolute inset-0" />
          {!following && fix ? (
            <button
              type="button"
              onClick={recenter}
              className="absolute bottom-3 right-3 z-10 min-h-11 rounded-xl bg-white px-4 text-sm font-bold text-primary shadow-lg"
            >
              Về vị trí của tôi
            </button>
          ) : null}
        </div>

        <div className="max-h-[45%] space-y-2 overflow-y-auto border-t border-[#d5e0e3] p-4">
          {remainingMeters !== null && remainingSeconds !== null && phase.kind !== 'arrived' ? (
            <p className="text-base font-black text-[#174B4A]">
              Còn {formatRouteDistance(remainingMeters)} · {formatRouteDuration(remainingSeconds)} · Đến lúc{' '}
              {arrivalClock.format(new Date(fixedAtMs + remainingSeconds * 1000))}
            </p>
          ) : null}
          {signalLost && phase.kind !== 'arrived' && phase.kind !== 'error' ? (
            <p className="text-sm font-semibold text-[#7a4a12]">Đang tìm lại vị trí…</p>
          ) : null}
          {rerouteNote ? <p className="text-sm text-[#536169]">{rerouteNote}</p> : null}
          <PoiTravelModePicker mode={mode} onChange={changeMode} />
          <PoiRouteWarnings mode={mode} pedestrianZone={pedestrianZone} />
          {route && route.steps.length > 0 ? (
            <details className="rounded-xl border border-[#d5e0e3] px-3 py-2 text-sm">
              <summary className="cursor-pointer font-bold text-[#29404a]">Các bước ({route.steps.length})</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-[#46575f]">
                {route.steps.map((step, index) => (
                  <li key={`${index}-${step.instruction}`}>
                    {step.instruction}
                    {step.distanceMeters > 0 ? <span className="text-[#68767c]"> · {formatRouteDistance(step.distanceMeters)}</span> : null}
                  </li>
                ))}
              </ol>
            </details>
          ) : null}
          <p className="text-[11px] text-[#68767c]">
            Giữ màn hình mở trong khi đi để vị trí được cập nhật. Vị trí chỉ dùng trên thiết bị này, không được lưu lại.
          </p>
        </div>
      </div>
    </div>
  );
}
