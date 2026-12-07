'use client';

import 'mapbox-gl/dist/mapbox-gl.css';

import { useEffect, useRef, useState } from 'react';
import type { Map as MapboxMap, Marker as MapboxMarker } from 'mapbox-gl';

import { getMapboxPublicToken } from '@/lib/mapboxToken';
import { isFatalMapError, MAPBOX_STYLE } from '@/features/scheduling/components/maps/mapboxStyle';
import {
  createAddressSession,
  retrieveAddress,
  suggestAddresses,
  type AddressCandidate,
} from '@/features/scheduling/services/placeSearchApi';

export interface PoiLocationMapPickerProps {
  latitude: number | string;
  longitude: number | string;
  onSelectCoordinates: (lat: number, lng: number, address?: string) => void;
  disabled?: boolean;
}

const DEFAULT_CENTER: [number, number] = [108.202167, 16.054407]; // Da Nang
const DEFAULT_ZOOM = 12;
const SELECTED_ZOOM = 15;
const SEARCH_ZOOM = 16;

function roundCoordinate(value: number): number {
  return Number(value.toFixed(6));
}

function parseCoordinates(
  latitude: number | string,
  longitude: number | string,
): { lat: number; lng: number } | null {
  const latStr = String(latitude).trim();
  const lngStr = String(longitude).trim();
  if (!latStr || !lngStr) return null;
  const lat = Number(latStr);
  const lng = Number(lngStr);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

export function PoiLocationMapPicker({
  latitude,
  longitude,
  onSelectCoordinates,
  disabled = false,
}: PoiLocationMapPickerProps) {
  const token = getMapboxPublicToken();
  const parsed = parseCoordinates(latitude, longitude);
  const parsedLat = parsed?.lat ?? null;
  const parsedLng = parsed?.lng ?? null;

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const mapboxModuleRef = useRef<typeof import('mapbox-gl').default | null>(null);
  const markerRef = useRef<MapboxMarker | null>(null);
  const mapReadyRef = useRef(false);
  const disabledRef = useRef(disabled);
  const onSelectRef = useRef(onSelectCoordinates);
  const lastEmittedRef = useRef<{ lat: number; lng: number } | null>(null);
  const initialCoordsRef = useRef<{ lat: number; lng: number } | null>(parsed);

  const [mapUnavailable, setMapUnavailable] = useState(false);

  // Mapbox Search Box state
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<AddressCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [retrievingId, setRetrievingId] = useState<string | null>(null);
  const sessionTokenRef = useRef<string | null>(null);
  const searchWrapperRef = useRef<HTMLDivElement>(null);
  const skipNextSearchRef = useRef(false);

  useEffect(() => {
    disabledRef.current = disabled;
    markerRef.current?.setDraggable?.(!disabled);
  }, [disabled]);

  useEffect(() => {
    onSelectRef.current = onSelectCoordinates;
  }, [onSelectCoordinates]);

  // Close search dropdown when clicking outside
  useEffect(() => {
    if (!searchOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [searchOpen]);

  // Debounced Mapbox Search Box suggestions
  useEffect(() => {
    if (!token || disabled) return;
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = createAddressSession();
      }
      setSearching(true);
      setSearchError(null);
      const proximity =
        parsedLat !== null && parsedLng !== null
          ? { latitude: parsedLat, longitude: parsedLng }
          : { latitude: DEFAULT_CENTER[1], longitude: DEFAULT_CENTER[0] };

      void suggestAddresses(trimmed, sessionTokenRef.current, proximity)
        .then((results) => {
          if (cancelled) return;
          setSuggestions(results);
          setSearchOpen(true);
        })
        .catch(() => {
          if (cancelled) return;
          setSuggestions([]);
          setSearchError('Hiện chưa thể tìm địa điểm. Bạn vẫn có thể nhấp vào bản đồ hoặc nhập tọa độ.');
          setSearchOpen(true);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, token, disabled, parsedLat, parsedLng]);

  const ensureMarker = (lng: number, lat: number) => {
    const map = mapRef.current;
    const mapboxgl = mapboxModuleRef.current;
    if (!map || !mapboxgl) return;

    if (!markerRef.current) {
      const marker = new mapboxgl.Marker({
        color: '#174B4A',
        draggable: !disabledRef.current,
      })
        .setLngLat([lng, lat])
        .addTo(map);

      marker.on('dragend', () => {
        if (disabledRef.current) return;
        const pos = marker.getLngLat();
        const nextLat = roundCoordinate(pos.lat);
        const nextLng = roundCoordinate(pos.lng);
        lastEmittedRef.current = { lat: nextLat, lng: nextLng };
        onSelectRef.current(nextLat, nextLng);
      });

      markerRef.current = marker;
    } else {
      markerRef.current.setLngLat([lng, lat]);
      markerRef.current.setDraggable?.(!disabledRef.current);
    }
  };

  // Initialize Mapbox GL map
  useEffect(() => {
    if (!token || !containerRef.current) return;
    let cancelled = false;
    let loaded = false;
    let map: MapboxMap | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const handleFatal = () => {
      if (cancelled) return;
      cancelled = true;
      setMapUnavailable(true);
    };

    void import('mapbox-gl')
      .then(({ default: mapboxgl }) => {
        if (cancelled || !containerRef.current) return;
        if (typeof mapboxgl.supported === 'function' && !mapboxgl.supported()) {
          handleFatal();
          return;
        }

        mapboxModuleRef.current = mapboxgl;
        mapboxgl.accessToken = token;

        const initial = initialCoordsRef.current;
        const center: [number, number] = initial ? [initial.lng, initial.lat] : DEFAULT_CENTER;
        const zoom = initial ? SELECTED_ZOOM : DEFAULT_ZOOM;

        map = new mapboxgl.Map({
          container: containerRef.current,
          style: MAPBOX_STYLE,
          center,
          zoom,
          language: 'vi',
          locale: {
            'AttributionControl.ToggleAttribution': 'Bật/tắt thông tin ghi công',
            'FullscreenControl.Enter': 'Vào chế độ toàn màn hình',
            'FullscreenControl.Exit': 'Thoát chế độ toàn màn hình',
            'GeolocateControl.FindMyLocation': 'Tìm vị trí của tôi',
            'GeolocateControl.LocationNotAvailable': 'Không thể xác định vị trí',
            'LogoControl.Title': 'Mapbox',
            'Map.Title': 'Bản đồ',
            'NavigationControl.ResetBearing': 'Đặt lại hướng bản đồ',
            'NavigationControl.ZoomIn': 'Phóng to',
            'NavigationControl.ZoomOut': 'Thu nhỏ',
            'ScrollZoomBlocker.CtrlMessage': 'Dùng Ctrl + cuộn để phóng to bản đồ',
            'ScrollZoomBlocker.CmdMessage': 'Dùng ⌘ + cuộn để phóng to bản đồ',
            'TouchPanBlocker.Message': 'Dùng hai ngón tay để di chuyển bản đồ',
          },
          attributionControl: true,
        });
        mapRef.current = map;

        map.addControl(
          new mapboxgl.NavigationControl({ showCompass: true, showZoom: true }),
          'top-right',
        );

        map.on('error', (event) => {
          if (isFatalMapError(event, loaded)) {
            handleFatal();
          }
        });

        map.on('click', (event) => {
          if (disabledRef.current || !event?.lngLat) return;
          const nextLat = roundCoordinate(event.lngLat.lat);
          const nextLng = roundCoordinate(event.lngLat.lng);
          ensureMarker(nextLng, nextLat);
          lastEmittedRef.current = { lat: nextLat, lng: nextLng };
          onSelectRef.current(nextLat, nextLng);
        });

        map.on('load', () => {
          if (cancelled || !map) return;
          loaded = true;
          mapReadyRef.current = true;
          map.resize();
          if (initialCoordsRef.current) {
            ensureMarker(initialCoordsRef.current.lng, initialCoordsRef.current.lat);
          }
        });

        if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
          resizeObserver = new ResizeObserver(() => {
            map?.resize();
          });
          resizeObserver.observe(containerRef.current);
        }
      })
      .catch(handleFatal);

    return () => {
      cancelled = true;
      mapReadyRef.current = false;
      resizeObserver?.disconnect();
      markerRef.current?.remove();
      markerRef.current = null;
      map?.remove();
      mapRef.current = null;
      mapboxModuleRef.current = null;
    };
  }, [token]);

  // 2-way sync: reflect external Latitude / Longitude changes on the map
  useEffect(() => {
    initialCoordsRef.current =
      parsedLat !== null && parsedLng !== null ? { lat: parsedLat, lng: parsedLng } : null;

    const map = mapRef.current;
    if (!map || !mapReadyRef.current) return;

    if (parsedLat === null || parsedLng === null) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    ensureMarker(parsedLng, parsedLat);

    const last = lastEmittedRef.current;
    const isFromMapInteraction =
      last !== null &&
      Math.abs(last.lat - parsedLat) < 1e-6 &&
      Math.abs(last.lng - parsedLng) < 1e-6;

    if (isFromMapInteraction) {
      lastEmittedRef.current = null;
      return;
    }

    map.flyTo({
      center: [parsedLng, parsedLat],
      zoom: SELECTED_ZOOM,
      essential: true,
    });
  }, [parsedLat, parsedLng]);

  const handleSelectSuggestion = async (candidate: AddressCandidate) => {
    if (disabled) return;
    const session = sessionTokenRef.current ?? createAddressSession();
    setRetrievingId(candidate.id);
    setSearchError(null);
    try {
      const resolved = await retrieveAddress(candidate, session);
      sessionTokenRef.current = null;
      const nextLat = roundCoordinate(resolved.latitude);
      const nextLng = roundCoordinate(resolved.longitude);
      skipNextSearchRef.current = true;
      setSearchQuery(candidate.name);
      setSuggestions([]);
      setSearchOpen(false);
      ensureMarker(nextLng, nextLat);
      mapRef.current?.flyTo({
        center: [nextLng, nextLat],
        zoom: SEARCH_ZOOM,
        essential: true,
      });
      lastEmittedRef.current = { lat: nextLat, lng: nextLng };
      onSelectCoordinates(nextLat, nextLng, resolved.label);
    } catch {
      setSearchError('Không thể lấy tọa độ của địa điểm này. Hãy thử kết quả khác hoặc nhấp vào bản đồ.');
    } finally {
      setRetrievingId(null);
    }
  };

  if (!token) {
    return (
      <div
        role="note"
        className="rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-4 text-xs text-[#5B6E69] flex items-start gap-2.5"
      >
        <span className="material-symbols-outlined text-[18px] text-[#174B4A] mt-0.5">map</span>
        <span>
          Bản đồ tương tác và tìm kiếm địa điểm hiện không khả dụng vì chưa cấu hình Mapbox. Hãy nhập tọa độ chính xác bên dưới.
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Mapbox Place / Address Search */}
      <div ref={searchWrapperRef} className="relative">
        <label htmlFor="poi-mapbox-search" className="sr-only">
          Tìm địa điểm hoặc địa chỉ
        </label>
        <div className="relative">
          <span className="material-symbols-outlined text-[18px] text-[#5B6E69] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
            search
          </span>
          <input
            id="poi-mapbox-search"
            type="text"
            role="combobox"
            aria-label="Tìm địa điểm hoặc địa chỉ"
            aria-expanded={searchOpen && (suggestions.length > 0 || Boolean(searchError))}
            aria-controls="poi-mapbox-search-listbox"
            aria-autocomplete="list"
            disabled={disabled}
            value={searchQuery}
            onChange={(e) => {
              const nextValue = e.target.value;
              setSearchQuery(nextValue);
              if (nextValue.trim().length < 2) {
                setSuggestions([]);
                setSearchError(null);
                setSearchOpen(false);
              }
            }}
            onFocus={() => {
              if (suggestions.length > 0) setSearchOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSearchOpen(false);
              }
            }}
            placeholder="Tìm địa điểm hoặc địa chỉ trên Mapbox (VD: Cầu Rồng, Bãi biển Mỹ Khê)..."
            className="w-full pl-9 pr-9 py-2.5 rounded-lg bg-[#F7F5EF] text-[#1C2928] text-sm border border-[#DCE2DD] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174B4A]/20 focus:border-[#174B4A] transition-all disabled:opacity-60"
          />
          {searching ? (
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[18px] text-[#174B4A] animate-spin absolute right-3 top-1/2 -translate-y-1/2"
            >
              progress_activity
            </span>
          ) : searchQuery ? (
            <button
              type="button"
              disabled={disabled}
              aria-label="Xóa nội dung tìm kiếm"
              onClick={() => {
                setSearchQuery('');
                setSuggestions([]);
                setSearchError(null);
                setSearchOpen(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5B6E69] hover:text-[#1C2928] p-0.5 rounded cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          ) : null}
        </div>

        {searchOpen && (suggestions.length > 0 || searchError) ? (
          <ul
            id="poi-mapbox-search-listbox"
            role="listbox"
            className="absolute z-30 mt-1.5 w-full rounded-xl bg-white border border-[#DCE2DD] shadow-lg max-h-60 overflow-y-auto divide-y divide-[#F7F5EF]"
          >
            {searchError ? (
              <li className="px-3.5 py-2.5 text-xs text-red-600">{searchError}</li>
            ) : (
              suggestions.map((candidate) => (
                <li key={candidate.id} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={retrievingId === candidate.id}
                    onClick={() => void handleSelectSuggestion(candidate)}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-[#F7F5EF] focus:bg-[#F7F5EF] focus:outline-none cursor-pointer transition-colors flex items-start gap-2.5"
                  >
                    <span className="material-symbols-outlined text-[18px] text-[#174B4A] mt-0.5 shrink-0">
                      location_on
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#1C2928] truncate">{candidate.name}</p>
                      <p className="text-[11px] text-[#5B6E69] truncate">{candidate.fullAddress}</p>
                    </div>
                  </button>
                </li>
              ))
            )}
          </ul>
        ) : null}
      </div>

      {/* Interactive Mapbox Canvas or Runtime Error Fallback */}
      {mapUnavailable ? (
        <div
          role="note"
          className="rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-4 text-xs text-[#5B6E69] flex items-start gap-2.5"
        >
          <span className="material-symbols-outlined text-[18px] text-[#174B4A] mt-0.5">warning</span>
          <span>
            Không thể tải bản đồ tương tác. Bạn vẫn có thể nhập tọa độ chính xác bên dưới.
          </span>
        </div>
      ) : (
        <div className="relative rounded-xl overflow-hidden border border-[#DCE2DD] bg-[#EFECE3] shadow-inner">
          <div
            ref={containerRef}
            data-lenis-prevent
            role="region"
            aria-label="Bản đồ Mapbox chọn vị trí địa điểm"
            className="h-72 sm:h-80 w-full"
          />
          <div className="pointer-events-none absolute bottom-3 left-3 z-10 bg-white/95 backdrop-blur-md px-2.5 py-1 rounded-lg text-xs font-semibold text-[#1C2928] shadow-xs flex items-center gap-1.5 border border-[#DCE2DD]">
            <span className="material-symbols-outlined text-[15px] text-[#174B4A]">my_location</span>
            <span className="font-mono">
              {parsed
                ? `${parsed.lat.toFixed(6)}, ${parsed.lng.toFixed(6)}`
                : 'Nhấp vào bản đồ để ghim vị trí'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
