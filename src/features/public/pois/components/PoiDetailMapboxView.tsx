'use client';

import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import { errorText } from '@/lib/vietnameseText';
import 'mapbox-gl/dist/mapbox-gl.css';
import { PoiDirectionsPanel, type PoiNavigationAccess, type PoiRouteOnMap } from './PoiDirectionsPanel';
import type { PedestrianZone } from '../utils/pedestrianZones';

const ROUTE_SOURCE = 'poi-route';
const ROUTE_LAYER = 'poi-route-line';

export interface PoiDetailMapboxViewProps {
  latitude: number;
  longitude: number;
  name: string;
  address?: string | null;
  /** Increments each time the page-level "Chỉ đường" button is pressed. */
  directionsStartSignal?: number;
  /** Who may start live guidance from the route preview. */
  navigation?: PoiNavigationAccess;
  /** Preview the route on load when location access was already granted. */
  autoPreview?: boolean;
  pedestrianZone?: PedestrianZone | null;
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

export function PoiDetailMapboxView({
  latitude,
  longitude,
  name,
  address,
  directionsStartSignal = 0,
  navigation,
  autoPreview = false,
  pedestrianZone = null,
}: PoiDetailMapboxViewProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markerRef = useRef<mapboxgl.Marker | null>(null);

  const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;
  const isMapboxConfigured = Boolean(token && token.trim().length > 0);
  const validCoordinates = isValidCoordinate(latitude, longitude);
  const isSupported = checkWebGLSupported();

  let staticError: string | null = null;
  if (!validCoordinates) {
    staticError = 'Tọa độ địa lý của địa điểm này chưa hợp lệ hoặc đang cập nhật.';
  } else if (!isMapboxConfigured) {
    staticError = 'Chưa cấu hình khóa bản đồ Mapbox. Bản đồ địa lý tạm thời không khả dụng.';
  } else if (!isSupported) {
    staticError = 'Trình duyệt hoặc môi trường hiện tại không hỗ trợ WebGL.';
  }

  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [routeOnMap, setRouteOnMap] = useState<PoiRouteOnMap | null>(null);
  const userMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const mapError = staticError ?? runtimeError;

  useEffect(() => {
    if (staticError || !mapContainerRef.current) return;

    try {
      mapboxgl.accessToken = token ?? '';

      const map = new mapboxgl.Map({
        container: mapContainerRef.current,
        style: 'mapbox://styles/mapbox/streets-v12',
        center: [longitude, latitude],
        zoom: 14,
        attributionControl: true,
      });

      // Enable mouse wheel zoom, isolated from page Lenis via data-lenis-prevent
      map.scrollZoom.enable();

      // Navigation controls
      map.addControl(
        new mapboxgl.NavigationControl({ showCompass: true, showZoom: true }),
        'top-right'
      );

      // Create Custom Marker element with nested structure to prevent CSS transform jitter
      const rootEl = document.createElement('div');
      rootEl.className = 'poi-detail-mapbox-marker-root cursor-pointer outline-none select-none';
      rootEl.setAttribute('role', 'img');
      rootEl.setAttribute('aria-label', `Vị trí ${name}`);

      const pinBody = document.createElement('div');
      pinBody.className =
        'flex items-center justify-center rounded-full border-3 border-white bg-[#103B39] shadow-xl w-10 h-10 ring-4 ring-[#103B39]/20 transition-transform duration-200 hover:scale-110 hover:bg-[#174B4A]';

      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('class', 'w-5 h-5 text-white fill-current pointer-events-none');
      svg.setAttribute('aria-hidden', 'true');

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute(
        'd',
        'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z'
      );
      svg.appendChild(path);
      pinBody.appendChild(svg);
      rootEl.appendChild(pinBody);

      const marker = new mapboxgl.Marker({ element: rootEl })
        .setLngLat([longitude, latitude])
        .addTo(map);

      // Keep Mapbox canvas synchronized with container dimensions at all times
      let resizeObserver: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
        resizeObserver = new ResizeObserver(() => {
          map.resize();
        });
        resizeObserver.observe(mapContainerRef.current);
      }

      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => map.resize());
      }
      const t1 = setTimeout(() => map.resize(), 100);
      const t2 = setTimeout(() => map.resize(), 400);

      map.on('load', () => {
        map.resize();
        setMapLoaded(true);
      });

      markerRef.current = marker;
      mapRef.current = map;

      return () => {
        resizeObserver?.disconnect();
        clearTimeout(t1);
        clearTimeout(t2);
        userMarkerRef.current?.remove();
        userMarkerRef.current = null;
        marker.remove();
        map.remove();
        mapRef.current = null;
        markerRef.current = null;
        setMapLoaded(false);
      };
    } catch (err) {
      const message = errorText(err, 'Lỗi khởi tạo bản đồ');
      queueMicrotask(() => {
        setRuntimeError(`Không thể khởi tạo bản đồ Mapbox: ${message}`);
      });
    }
  }, [latitude, longitude, name, staticError, token]);

  // Draws (or removes) the traveler's route once the style is ready.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;
    if (!routeOnMap) {
      if (map.getLayer(ROUTE_LAYER)) map.removeLayer(ROUTE_LAYER);
      if (map.getSource(ROUTE_SOURCE)) map.removeSource(ROUTE_SOURCE);
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }
    const data = {
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'LineString' as const, coordinates: routeOnMap.route.line },
    };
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
        paint: { 'line-color': '#103B39', 'line-width': 5, 'line-opacity': 0.85 },
      });
    }
    if (!userMarkerRef.current) {
      const dot = document.createElement('div');
      dot.className = 'h-4 w-4 rounded-full border-2 border-white bg-[#2563eb] shadow-md ring-4 ring-[#2563eb]/25';
      dot.setAttribute('role', 'img');
      dot.setAttribute('aria-label', 'Vị trí của bạn');
      userMarkerRef.current = new mapboxgl.Marker({ element: dot });
    }
    userMarkerRef.current.setLngLat(routeOnMap.origin).addTo(map);
    const bounds = routeOnMap.route.line.reduce(
      (box, point) => box.extend(point),
      new mapboxgl.LngLatBounds(routeOnMap.origin, routeOnMap.origin),
    );
    map.fitBounds(bounds, { padding: 48, maxZoom: 16, duration: 600 });
  }, [routeOnMap, mapLoaded]);

  return (
    <>
    <div
      data-lenis-prevent="true"
      className="relative h-[260px] w-full overflow-hidden rounded-2xl border border-[#d5e0e3] bg-[#eef2f4]"
      title={address ?? undefined}
    >
      {mapError ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-[#F7F5EF]">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#fde8e8] text-xl text-[#c81e1e]" aria-hidden="true">
            ⌖
          </span>
          <p className="mt-2 text-xs font-bold text-[#1C2928]">Bản đồ vị trí chưa khả dụng</p>
          <p className="mt-1 text-[11px] text-[#5d6a71]">{mapError}</p>
        </div>
      ) : null}

      <div
        ref={mapContainerRef}
        data-testid="poi-detail-mapbox-container"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' }}
        className="!absolute !inset-0 !h-full !w-full"
      />

      <div className="absolute bottom-2 left-2 z-10 rounded-md bg-white/90 px-2 py-1 text-[10px] font-bold text-[#365058] shadow-sm backdrop-blur-xs">
        Bản đồ vị trí (Mapbox)
      </div>
    </div>
    {mapError ? null : (
      <PoiDirectionsPanel
        destination={[longitude, latitude]}
        token={token ?? ''}
        onRouteChange={setRouteOnMap}
        startSignal={directionsStartSignal}
        navigation={navigation}
        autoPreview={autoPreview}
        pedestrianZone={pedestrianZone}
      />
    )}
    </>
  );
}
