'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';

import type { PoiSummary } from '../types/poi';
import { getPoiCategoryLabel } from '../utils/poiCategoryVisuals';
import { getPoiOpeningDisplay } from '../utils/poiOpeningDisplay';
import { PoiImage } from './PoiImage';
import { PoiQuickFavorite } from './PoiQuickFavorite';
import type { PoiFavorites } from './usePoiFavorites';
import { errorText } from '@/lib/vietnameseText';

export interface PoiMapboxViewProps {
  items: PoiSummary[];
  selectedId: number | null;
  rankOffset?: number;
  now?: number | null;
  onUnavailable?: () => void;
  favorites?: PoiFavorites;
  hoveredId?: number | null;
  onHover?: (id: number | null) => void;
  onSearchArea?: (latitude: number, longitude: number, radiusKm: number) => void;
  onSelectPoi: (id: number) => void;
  onOpenDetail?: (poi: PoiSummary) => void;
  userLocation?: { latitude: number; longitude: number } | null;
  locating?: boolean;
  onLocateUser?: () => void;
}

function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

function checkWebGLSupported(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    if (typeof mapboxgl.supported === 'function') {
      return mapboxgl.supported();
    }
  } catch {
    return false;
  }
  return true;
}

function pinBodyClass(active: boolean): string {
  return `poi-pin-body flex items-center justify-center rounded-full border-2 border-white shadow-lg transition-all duration-200 cursor-pointer ${
    active
      ? 'bg-[#e65100] scale-125 z-30 w-10 h-10 ring-4 ring-[#e65100]/30'
      : 'bg-[#103B39] hover:scale-115 z-10 w-8 h-8 hover:bg-[#174B4A]'
  }`;
}

function buildMarkerContent(
  isActive: boolean,
  rank: number | undefined,
): { container: HTMLDivElement; pinBody: HTMLDivElement } {
  const container = document.createElement('div');
  container.className = 'poi-marker-container relative flex items-center justify-center';

  // Nested Pin Body (SVG constructed via DOM APIs without untrusted markup)
  const pinBody = document.createElement('div');
  pinBody.className = pinBodyClass(isActive);

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'w-4 h-4 text-white fill-current pointer-events-none');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute(
    'd',
    'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z'
  );
  svg.appendChild(path);
  if (rank !== undefined) {
    const number = document.createElement('span');
    number.className = 'text-xs font-black text-white';
    number.textContent = String(rank);
    pinBody.appendChild(number);
  } else {
    pinBody.appendChild(svg);
  }

  container.appendChild(pinBody);

  return { container, pinBody };
}

function buildUserLocationMarker(): HTMLDivElement {
  const root = document.createElement('div');
  root.className = 'poi-user-location-marker pointer-events-none relative flex h-6 w-6 items-center justify-center';
  root.setAttribute('data-testid', 'map-user-location-marker');
  root.setAttribute('role', 'img');
  root.setAttribute('aria-label', 'Vị trí của bạn');
  root.title = 'Vị trí của bạn';
  root.style.zIndex = '35';

  const pulse = document.createElement('span');
  pulse.className = 'absolute h-6 w-6 animate-ping rounded-full bg-[#2563EB]/35';
  pulse.setAttribute('aria-hidden', 'true');

  const halo = document.createElement('span');
  halo.className = 'absolute h-5 w-5 rounded-full bg-[#2563EB]/20';
  halo.setAttribute('aria-hidden', 'true');

  const dot = document.createElement('span');
  dot.className = 'relative h-3.5 w-3.5 rounded-full border-2 border-white bg-[#2563EB] shadow-[0_0_0_2px_rgba(37,99,235,0.28)]';
  dot.setAttribute('aria-hidden', 'true');

  root.appendChild(pulse);
  root.appendChild(halo);
  root.appendChild(dot);

  return root;
}

interface MarkerRecord {
  marker: mapboxgl.Marker;
  pinBody: HTMLDivElement;
  poi: PoiSummary;
  rank: number | undefined;
}

export function PoiMapboxView({ items, selectedId, onSelectPoi, onOpenDetail, favorites, hoveredId, onHover, onSearchArea, rankOffset, onUnavailable, now = null, userLocation = null, locating = false, onLocateUser }: PoiMapboxViewProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<Map<number, MarkerRecord>>(new Map());
  const userMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const pendingFlyToUserRef = useRef(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [dismissedId, setDismissedId] = useState<number | null>(null);
  const [movedItems, setMovedItems] = useState<PoiSummary[] | null>(null);
  const hoverRef = useRef(onHover);
  const selectRef = useRef(onSelectPoi);
  const initialItems = useRef(items);
  const restoredViewport = useRef(false);
  const skipInitialSelection = useRef(false);
  const programmaticMoveRef = useRef(false);
  useEffect(() => { selectRef.current = onSelectPoi; }, [onSelectPoi]);
  useEffect(() => { hoverRef.current = onHover; }, [onHover]);

  const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;
  const isMapboxConfigured = Boolean(token && token.trim().length > 0);
  const [isSupported] = useState(checkWebGLSupported);

  let staticError: string | null = null;
  if (!isMapboxConfigured) {
    staticError = 'Chưa cấu hình khóa bản đồ Mapbox. Bản đồ địa lý tạm thời không khả dụng.';
  } else if (!isSupported) {
    staticError = 'Trình duyệt hoặc môi trường hiện tại không hỗ trợ WebGL để hiển thị bản đồ địa lý.';
  }

  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const mapError = staticError ?? runtimeError;
  const unavailableRef = useRef(onUnavailable);
  useEffect(() => { unavailableRef.current = onUnavailable; }, [onUnavailable]);
  useEffect(() => {
    if (mapError) unavailableRef.current?.();
  }, [mapError]);

  const validItems = useMemo(
    () => items.filter((poi) => isValidCoordinate(poi.latitude, poi.longitude)),
    [items]
  );
  const validItemsRef = useRef(validItems);
  useEffect(() => { validItemsRef.current = validItems; }, [validItems]);
  const mapMoved = movedItems === validItems;

  const effectiveSelectedId = items.some(({ id }) => id === selectedId)
    ? selectedId
    : (items[0]?.id ?? null);

  const selectedPoi = items.find(({ id }) => id === effectiveSelectedId) ?? null;

  // Seed the camera once. The marker effect handles subsequent result pages.
  useEffect(() => {
    if (staticError || !mapContainerRef.current) return;

    try {
      mapboxgl.accessToken = token ?? '';

      const first = initialItems.current.find((poi) => isValidCoordinate(poi.latitude, poi.longitude));
      let viewport: { center: [number, number]; zoom: number } | null = null;
      try {
        const stored = sessionStorage.getItem('poi-explorer-viewport');
        if (stored) {
          const parsed = JSON.parse(stored) as { center: [number, number]; zoom: number };
          if (Array.isArray(parsed.center) && parsed.center.length === 2
            && isValidCoordinate(parsed.center[1], parsed.center[0]) && Number.isFinite(parsed.zoom)
            && parsed.zoom >= 0 && parsed.zoom <= 22) viewport = parsed;
        }
      } catch { /* Storage may be unavailable. */ }
      restoredViewport.current = Boolean(viewport);
      skipInitialSelection.current = Boolean(viewport);
      const initialCenter: [number, number] = viewport?.center
        ?? (first ? [first.longitude, first.latitude] : [108.2022, 16.0544]);

      const map = new mapboxgl.Map({
        container: mapContainerRef.current,
        style: 'mapbox://styles/mapbox/streets-v12',
        center: initialCenter,
        zoom: viewport?.zoom ?? (first ? 11 : 9),
        attributionControl: true,
      });

      // Enable mouse wheel zoom as requested, isolated from page Lenis via data-lenis-prevent
      map.scrollZoom.enable();
      map.on('moveend', () => {
        const center = map.getCenter();
        try {
          sessionStorage.setItem('poi-explorer-viewport', JSON.stringify({
            center: [center.lng, center.lat], zoom: map.getZoom(),
          }));
        } catch { /* Storage may be unavailable. */ }
        if (programmaticMoveRef.current) {
          programmaticMoveRef.current = false;
        } else if (!disposed) {
          setMovedItems(validItemsRef.current);
        }
      });

      // Add navigation controls (zoom in/out, compass)
      map.addControl(
        new mapboxgl.NavigationControl({ showCompass: true, showZoom: true }),
        'top-right'
      );

      let disposed = false;

      map.on('load', () => {
        if (disposed) return;
        setMapLoaded(true);
        map.resize();
      });

      // Keep Mapbox canvas synchronized with container dimensions at all times
      let resizeObserver: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
        resizeObserver = new ResizeObserver(() => {
          if (!disposed) map.resize();
        });
        resizeObserver.observe(mapContainerRef.current);
      }

      // Initial resize kicks to guarantee immediate 100% full coverage
      let rafId: number | null = null;
      if (typeof window !== 'undefined') {
        rafId = window.requestAnimationFrame(() => {
          if (!disposed) map.resize();
        });
      }
      const t1 = setTimeout(() => {
        if (!disposed) map.resize();
      }, 100);
      const t2 = setTimeout(() => {
        if (!disposed) map.resize();
      }, 400);

      map.on('error', (e) => {
        if (disposed) return;
        if (e.error?.message?.includes('style') || e.error?.message?.includes('token')) {
          setRuntimeError('Không thể tải kiểu bản đồ Mapbox. Vui lòng kiểm tra quyền truy cập.');
        }
      });

      mapRef.current = map;

      const markers = markersRef.current;
      return () => {
        disposed = true;
        if (rafId !== null && typeof window !== 'undefined') {
          window.cancelAnimationFrame(rafId);
        }
        resizeObserver?.disconnect();
        clearTimeout(t1);
        clearTimeout(t2);
        markers.forEach((record) => record.marker.remove());
        markers.clear();
        userMarkerRef.current?.remove();
        userMarkerRef.current = null;
        map.remove();
        mapRef.current = null;
        setMapLoaded(false);
      };
    } catch (err) {
      const message = errorText(err, 'Lỗi khởi tạo bản đồ');
      queueMicrotask(() => {
        setRuntimeError(`Không thể khởi tạo bản đồ Mapbox: ${message}`);
      });
    }
  }, [staticError, token]);

  // Synchronize marker instances only when validItems, rankOffset, or mapLoaded change (keeps tooltip DOM stable on hover)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    const currentValidIds = new Set(validItems.map((poi) => poi.id));
    markersRef.current.forEach((record, id) => {
      if (!currentValidIds.has(id)) {
        record.marker.remove();
        markersRef.current.delete(id);
      }
    });

    validItems.forEach((poi) => {
      const rank = rankOffset === undefined ? undefined : rankOffset + items.findIndex((item) => item.id === poi.id) + 1;
      const isSelected = poi.id === effectiveSelectedId;
      const isActive = isSelected || hoveredId === poi.id;
      const existing = markersRef.current.get(poi.id);

      if (existing) {
        existing.marker.setLngLat([poi.longitude, poi.latitude]);
        if (existing.poi !== poi || existing.rank !== rank) {
          const rootEl = existing.marker.getElement();
          const { container, pinBody } = buildMarkerContent(isActive, rank);
          if (rootEl) {
            rootEl.setAttribute('aria-label', `${poi.name} - ${getPoiCategoryLabel(poi.categoryName)}`);
            rootEl.title = poi.name;
            rootEl.replaceChildren(container);
          }
          existing.pinBody = pinBody;
          existing.poi = poi;
          existing.rank = rank;
        }
      } else {
        const rootEl = document.createElement('div');
        rootEl.className = 'poi-mapbox-marker-root cursor-pointer outline-none select-none';
        rootEl.setAttribute('role', 'button');
        rootEl.setAttribute('tabindex', '0');
        rootEl.setAttribute('aria-label', `${poi.name} - ${getPoiCategoryLabel(poi.categoryName)}`);
        rootEl.title = poi.name;
        rootEl.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        rootEl.setAttribute('data-poi-id', String(poi.id));
        rootEl.style.zIndex = hoveredId === poi.id ? '40' : isSelected ? '30' : '10';
        const { container, pinBody } = buildMarkerContent(isActive, rank);
        rootEl.appendChild(container);

        rootEl.addEventListener('mouseenter', () => hoverRef.current?.(poi.id));
        rootEl.addEventListener('mouseleave', () => hoverRef.current?.(null));
        rootEl.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setDismissedId(null);
            selectRef.current(poi.id);
          }
        });
        rootEl.addEventListener('click', (e) => {
          e.stopPropagation();
          setDismissedId(null);
          selectRef.current(poi.id);
        });

        const marker = new mapboxgl.Marker({ element: rootEl })
          .setLngLat([poi.longitude, poi.latitude])
          .addTo(map);

        markersRef.current.set(poi.id, { marker, pinBody, poi, rank });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validItems, mapLoaded, rankOffset, items]);

  // Update only pin highlight classes and z-index on hover/selection so hover tooltips never reset or flicker
  useEffect(() => {
    if (!mapLoaded) return;
    markersRef.current.forEach((record, id) => {
      const isSelected = id === effectiveSelectedId;
      const isHovered = id === hoveredId;
      const rootEl = record.marker.getElement();
      if (rootEl) {
        rootEl.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        rootEl.style.zIndex = isHovered ? '40' : isSelected ? '30' : '10';
      }
      record.pinBody.className = pinBodyClass(isSelected || isHovered);
    });
  }, [effectiveSelectedId, hoveredId, mapLoaded, validItems]);

  // Group nearby screen positions so overlapping pins remain usable at low zoom.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;
    const markers = markersRef.current;
    const clusters: mapboxgl.Marker[] = [];
    function refreshClusters() {
      clusters.splice(0).forEach((marker) => marker.remove());
      markers.forEach((record) => { record.marker.getElement().style.display = ''; });
      if (!map || typeof map.project !== 'function' || map.getZoom() >= 15) return;
      const groups = new Map<string, PoiSummary[]>();
      validItems.forEach((poi) => {
        const point = map.project([poi.longitude, poi.latitude]);
        const key = `${Math.floor(point.x / 48)}:${Math.floor(point.y / 48)}`;
        groups.set(key, [...(groups.get(key) ?? []), poi]);
      });
      groups.forEach((group) => {
        if (group.length < 2 || group.some((poi) => poi.id === effectiveSelectedId)) return;
        group.forEach((poi) => {
          const record = markers.get(poi.id);
          if (record) record.marker.getElement().style.display = 'none';
        });
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-2 border-[#103B39] bg-[#E8F0EA] text-xs font-black text-[#103B39] ring-2 ring-white shadow-lg';
        button.style.zIndex = '15';
        button.textContent = `${group.length}+`;
        button.setAttribute('aria-label', `${group.length} địa điểm, phóng to`);
        const first = group[0];
        button.addEventListener('click', (event) => {
          event.stopPropagation();
          programmaticMoveRef.current = true;
          map.easeTo({ center: [first.longitude, first.latitude], zoom: Math.min(16, map.getZoom() + 2) });
        });
        clusters.push(new mapboxgl.Marker({ element: button }).setLngLat([first.longitude, first.latitude]).addTo(map));
      });
    }
    refreshClusters();
    map.on('moveend', refreshClusters);
    return () => {
      map.off('moveend', refreshClusters);
      clusters.forEach((marker) => marker.remove());
      markers.forEach((record) => { record.marker.getElement().style.display = ''; });
    };
  }, [validItems, effectiveSelectedId, mapLoaded]);

  // A new result page takes precedence over its automatically selected first POI.
  const framedItems = useRef<PoiSummary[] | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    if (restoredViewport.current) {
      restoredViewport.current = false;
      framedItems.current = validItems;
      return;
    }

    if (framedItems.current !== validItems) {
      framedItems.current = validItems;
      if (validItems.length === 1) {
        programmaticMoveRef.current = true;
        map.flyTo({
          center: [validItems[0].longitude, validItems[0].latitude],
          zoom: 14,
          essential: true,
        });
      } else if (validItems.length > 1) {
        try {
          const bounds = new mapboxgl.LngLatBounds();
          validItems.forEach((poi) => bounds.extend([poi.longitude, poi.latitude]));
          programmaticMoveRef.current = true;
          map.fitBounds(bounds, { padding: 60, maxZoom: 15, duration: 1000 });
        } catch {
          // Fallback gracefully
        }
      }
      return;
    }

    if (skipInitialSelection.current) {
      skipInitialSelection.current = false;
      return;
    }
    const target = validItems.find((p) => p.id === effectiveSelectedId);
    if (target) {
      programmaticMoveRef.current = true;
      map.flyTo({
        center: [target.longitude, target.latitude],
        zoom: Math.max(map.getZoom(), 13),
        essential: true,
        duration: 800,
      });
    }
  }, [effectiveSelectedId, validItems, mapLoaded]);

  const hasValidUserLocation = Boolean(
    userLocation && isValidCoordinate(userLocation.latitude, userLocation.longitude),
  );

  // Synchronize user's current location marker with Explore origin state
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    if (!userLocation || !isValidCoordinate(userLocation.latitude, userLocation.longitude)) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }

    const lngLat: [number, number] = [userLocation.longitude, userLocation.latitude];
    if (userMarkerRef.current) {
      userMarkerRef.current.setLngLat(lngLat);
    } else {
      const element = buildUserLocationMarker();
      userMarkerRef.current = new mapboxgl.Marker({ element })
        .setLngLat(lngLat)
        .addTo(map);
    }

    if (pendingFlyToUserRef.current) {
      pendingFlyToUserRef.current = false;
      programmaticMoveRef.current = true;
      map.flyTo({
        center: lngLat,
        zoom: Math.max(map.getZoom(), 14),
        essential: true,
        duration: 800,
      });
    }
  }, [userLocation?.latitude, userLocation?.longitude, mapLoaded]);

  return (
    <section
      data-lenis-prevent="true"
      className="relative h-[520px] w-full overflow-hidden rounded-2xl border border-[#DCE2DD] bg-[#EDEAE1] shadow-[0_10px_32px_rgba(16,59,57,.08)] lg:h-[min(640px,calc(100dvh-16rem))] xl:h-[min(680px,calc(100dvh-14.5rem))]"
      aria-label="Bản đồ địa lý khám phá địa điểm"
    >
      {/* Fallback state when token is missing, WebGL fails or map error occurs */}
      {mapError ? (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#F7F5EF] p-8 text-center">
          <div className="max-w-md rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-sm">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#fde8e8] text-2xl text-[#c81e1e]" aria-hidden="true">
              ⌖
            </span>
            <p className="mt-4 text-base font-extrabold text-[#1C2928]">Bản đồ địa lý chưa khả dụng</p>
            <p className="mt-2 text-xs leading-relaxed text-[#5B6E69]">{mapError}</p>
            <p className="mt-3 text-[11px] font-semibold text-[#103B39]">
              Danh sách kết quả bên trái vẫn hoạt động bình thường với đầy đủ thông tin địa điểm.
            </p>
          </div>
        </div>
      ) : null}

      {/* Mapbox Canvas Container */}
      <div
        ref={mapContainerRef}
        data-testid="mapbox-gl-container"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' }}
        className="!absolute !inset-0 !h-full !w-full"
      />

      {onSearchArea && !mapError && mapLoaded && mapMoved ? (
        <button
          type="button"
          className="absolute left-1/2 top-3 z-20 inline-flex h-9 -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-[#DCE2DD] bg-white/95 px-3.5 text-xs font-bold text-[#103B39] shadow-md backdrop-blur-xs transition hover:bg-[#E8F0EA]"
          onClick={() => {
            const map = mapRef.current;
            if (!map) return;
            const center = map.getCenter();
            const bounds = map.getBounds();
            if (!bounds) return;
            const north = bounds.getNorth();
            const south = bounds.getSouth();
            const radiusKm = Math.max(1, Math.min(100, Math.ceil((north - south) * 55.6)));
            setMovedItems(null);
            onSearchArea(center.lat, center.lng, radiusKm);
          }}
        >
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-3.5 w-3.5" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M16 10a6 6 0 1 1-1.76-4.24M16 4v3.5h-3.5" />
          </svg>
          <span>Tìm trong khu vực này</span>
        </button>
      ) : null}
      {!mapError && mapLoaded && (onLocateUser || hasValidUserLocation) ? (
        <button
          type="button"
          disabled={locating}
          aria-label="Vị trí của tôi"
          aria-pressed={hasValidUserLocation}
          title={hasValidUserLocation ? 'Di chuyển đến vị trí của tôi' : 'Bật định vị vị trí của tôi'}
          onClick={() => {
            if (hasValidUserLocation && userLocation && mapRef.current) {
              programmaticMoveRef.current = true;
              mapRef.current.flyTo({
                center: [userLocation.longitude, userLocation.latitude],
                zoom: Math.max(mapRef.current.getZoom(), 14),
                essential: true,
                duration: 800,
              });
            } else if (onLocateUser) {
              pendingFlyToUserRef.current = true;
              onLocateUser();
            }
          }}
          className={`absolute right-[10px] top-[108px] z-20 inline-flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-md border bg-white shadow-[0_0_0_2px_rgba(0,0,0,0.1)] transition disabled:cursor-wait disabled:opacity-70 ${
            hasValidUserLocation
              ? 'border-[#2563EB]/40 text-[#2563EB] hover:bg-[#EFF6FF]'
              : 'border-[#DCE2DD] text-[#103B39] hover:bg-[#E8F0EA]'
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`h-4 w-4 ${locating ? 'animate-pulse' : ''}`}
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3.5" fill={hasValidUserLocation ? 'currentColor' : 'none'} />
            <circle cx="12" cy="12" r="7.5" />
            <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22" />
          </svg>
        </button>
      ) : null}
      {/* Empty Coordinates / Empty Filter State */}
      {validItems.length === 0 && !mapError ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/60 p-8 text-center backdrop-blur-xs">
          <div className="max-w-sm rounded-2xl border border-[#DCE2DD] bg-white/95 p-6 shadow-sm">
            <p className="text-base font-extrabold text-[#1C2928]">
              {items.length === 0 ? 'Không có địa điểm để hiển thị' : 'Chưa có tọa độ hiển thị'}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[#5B6E69]">
              {items.length === 0
                ? 'Thử thay đổi bộ lọc hoặc chọn điểm đến khác để xem trên bản đồ.'
                : 'Các địa điểm trong bộ lọc hiện tại chưa có tọa độ khả dụng để đặt điểm mốc trên bản đồ.'}
            </p>
          </div>
        </div>
      ) : null}

      {/* Compact Selected POI Floating Preview */}
      {selectedPoi && !mapError && dismissedId !== selectedPoi.id ? (
        <article
          className="absolute bottom-3 left-3 right-3 z-50 rounded-xl border border-[#DCE2DD] bg-white/96 p-2.5 shadow-[0_10px_28px_rgba(16,59,57,.16)] backdrop-blur-xs transition-all duration-200"
          aria-label={`Chi tiết xem trước: ${selectedPoi.name}`}
        >
          <div className="flex min-w-0 items-start gap-2.5 sm:items-center sm:gap-3">
            <PoiImage
              src={selectedPoi.thumbnailUrl}
              alt={selectedPoi.name}
              categoryName={selectedPoi.categoryName == null
                ? selectedPoi.categoryName
                : getPoiCategoryLabel(selectedPoi.categoryName)}
              compact
              className="h-14 w-14 shrink-0 rounded-lg sm:h-16 sm:w-16"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-[#E8F0EA] px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[.05em] text-[#103B39]">
                    Đang chọn trên bản đồ
                  </span>
                  {selectedPoi.averageRating !== null ? (
                    <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[11px] font-extrabold text-[#B45309]">
                      ★ {selectedPoi.averageRating.toFixed(1)}
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  aria-label="Ẩn xem trước"
                  onClick={() => setDismissedId(selectedPoi.id)}
                  className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-base leading-none text-[#5B6E69] transition hover:bg-[#F3F7F4] hover:text-[#103B39] sm:hidden"
                >
                  ×
                </button>
              </div>
              <h2 className="mt-0.5 line-clamp-1 text-sm font-black leading-tight text-[#1C2928]">
                {selectedPoi.name}
              </h2>
              <p className="mt-0.5 line-clamp-1 text-[11px] text-[#5B6E69]">
                {selectedPoi.address ?? 'Địa chỉ đang cập nhật'}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#5B6E69]">
                <span className="font-semibold text-[#30434c]">{getPoiCategoryLabel(selectedPoi.categoryName)}</span>
                <span className={`font-bold ${selectedPoi.isOpenNow ? 'text-[#174B4A]' : 'text-[#68767c]'}`}>
                  {getPoiOpeningDisplay(selectedPoi, now).label}
                </span>
                {selectedPoi.distanceKm !== null ? (
                  <span className="font-semibold text-[#174B4A]">
                    ⌖ Cách {selectedPoi.distanceKm.toFixed(2)} km
                  </span>
                ) : null}
              </div>
            </div>
            <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
              {favorites ? <PoiQuickFavorite id={selectedPoi.id} favorites={favorites} variant="surface" /> : null}
              {onOpenDetail ? (
                <button
                  type="button"
                  onClick={() => onOpenDetail(selectedPoi)}
                  className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-[#174B4A] px-3 text-xs font-bold text-white transition hover:bg-[#103B39]"
                >
                  Xem chi tiết →
                </button>
              ) : (
                <Link
                  href={`/pois/${selectedPoi.id}`}
                  className="inline-flex h-9 items-center rounded-lg bg-[#174B4A] px-3 text-xs font-bold text-white transition hover:bg-[#103B39]"
                >
                  Xem chi tiết →
                </Link>
              )}
              <button
                type="button"
                aria-label="Ẩn xem trước"
                onClick={() => setDismissedId(selectedPoi.id)}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-base leading-none text-[#5B6E69] transition hover:bg-[#F3F7F4] hover:text-[#103B39]"
              >
                ×
              </button>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-2 border-t border-[#ECEEEB] pt-2 sm:hidden">
            {favorites ? <PoiQuickFavorite id={selectedPoi.id} favorites={favorites} variant="surface" /> : null}
            {onOpenDetail ? (
              <button
                type="button"
                onClick={() => onOpenDetail(selectedPoi)}
                className="inline-flex h-9 flex-1 cursor-pointer items-center justify-center rounded-lg bg-[#174B4A] px-3 text-xs font-bold text-white transition hover:bg-[#103B39]"
              >
                Xem chi tiết →
              </button>
            ) : (
              <Link
                href={`/pois/${selectedPoi.id}`}
                className="inline-flex h-9 flex-1 items-center justify-center rounded-lg bg-[#174B4A] px-3 text-xs font-bold text-white transition hover:bg-[#103B39]"
              >
                Xem chi tiết →
              </Link>
            )}
          </div>
        </article>
      ) : null}
    </section>
  );
}
