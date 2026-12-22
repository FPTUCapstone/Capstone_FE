'use client';

import { FormEvent, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

import { PageHeader } from '@/components/layout/PageHeader';
import { TripMateSelect } from '@/components/ui/TripMateSelect';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { withReturnUrl } from '@/features/auth/routing/returnUrl';
import {
  POI_CATEGORY_PREVIEW_ENABLED,
  POI_CATEGORY_PREVIEW_FIXTURES,
} from '../data/categoryFixtures';
import { usePoiFavorites } from './usePoiFavorites';
import { useQuickAddItinerary } from './useQuickAddItinerary';
import { PoiItineraryBar } from './PoiItineraryBar';
import { PoiDetailDrawer } from './PoiDetailDrawer';
import {
  fetchDiscovery,
  fetchNearbyCity,
  fetchPoiCategories,
  fetchPoiCities,
  fetchPois,
} from '../services/poiApi';
import {
  PoiApiError,
  type PagedPois,
  type PoiFeed,
  type PoiCategoryOption,
  type PoiCityOption,
  type PoiOrigin,
  type PoiSearchState,
  type PoiSummary,
} from '../types/poi';
import { getPoiCategoryLabel, resolvePoiCategoryKind } from '../utils/poiCategoryVisuals';
import {
  buildPoiQuery,
  discoveryQuery,
  DEFAULT_POI_SORT,
  parsePoiSearchState,
  toPublicUrlParams,
} from '../utils/poiQuery';
import { PoiCard } from './PoiCard';
import { PoiCategoryIcon } from './PoiCategoryIcon';
import { PoiCityTabs } from './PoiCityTabs';
import { PoiPagination } from './PoiPagination';
import { PoiDiscoveryBar } from './PoiDiscoveryBar';
import { ROUTES } from '@/lib/routes';
import { PoiEmptyState, PoiErrorState, PoiListSkeleton } from './PoiStates';

function MapPlaceholder() {
  return (
    <div className="grid h-[520px] place-items-center rounded-2xl bg-[#EDEAE1] text-sm text-[#174B4A] lg:h-[min(640px,calc(100dvh-16rem))] xl:h-[min(680px,calc(100dvh-14.5rem))]">
      Đang tải bản đồ…
    </div>
  );
}

const PoiMapboxView = dynamic(
  () => import('./PoiMapboxView').then((module) => module.PoiMapboxView),
  { ssr: false, loading: MapPlaceholder },
);

// Match the lg:block breakpoint of the map panel.
const desktopQuery = '(min-width: 64rem)';

function subscribeDesktop(onChange: () => void) {
  const media = window.matchMedia?.(desktopQuery);
  media?.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
}

function isDesktop() {
  return window.matchMedia?.(desktopQuery).matches ?? false;
}

type ViewMode = 'list' | 'map';

const countFormatter = new Intl.NumberFormat('vi-VN');
const MAX_NEARBY_CITY_DISTANCE_KM = 40;

function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const radians = Math.PI / 180;
  const radLat1 = lat1 * radians;
  const radLat2 = lat2 * radians;
  const dLat = radLat2 - radLat1;
  const dLon = (lon2 - lon1) * radians;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radLat1) * Math.cos(radLat2) * Math.sin(dLon / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

function findNearestCityOption(
  cities: PoiCityOption[],
  latitude: number,
  longitude: number,
): PoiCityOption | null {
  let best: PoiCityOption | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const option of cities) {
    const distance = haversineDistanceKm(latitude, longitude, option.centerLatitude, option.centerLongitude);
    if (distance > MAX_NEARBY_CITY_DISTANCE_KM) continue;
    if (distance < bestDistance || (distance === bestDistance && best && option.city.localeCompare(best.city) < 0)) {
      best = option;
      bestDistance = distance;
    }
  }
  return best;
}

const CITY_PROMPT = 'Chọn một thành phố để ưu tiên địa điểm theo sở thích.';

function resultHeading(data: PagedPois, filters: PoiSearchState, feed: PoiFeed, area: boolean) {
  const count = countFormatter.format(data.totalCount);
  const city = filters.city ? ' tại ' + filters.city : '';
  if (filters.search) return `${count} kết quả cho “${filters.search}”${city}`;
  if (feed === 'favorites') return `${count} địa điểm đã lưu${city}`;
  if (area) return `${count} địa điểm trong vùng bản đồ`;
  if (feed === 'nearby') return `${count} địa điểm gần bạn${city}`;
  return city ? `${count} địa điểm${city}` : `Khám phá ${count} địa điểm`;
}

export function ExplorePoisPage({ initialPage }: { initialPage?: Promise<PagedPois | null> }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryKey = searchParams.toString();
  const filters = useMemo(() => parsePoiSearchState(new URLSearchParams(queryKey)), [queryKey]);

  const { status: sessionStatus, context: sessionContext } = useWebSession();
  const isTraveler = sessionStatus === 'authenticated' && sessionContext?.role === 'Traveler';
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const initial = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 60_000);
    return () => { window.clearTimeout(initial); window.clearInterval(interval); };
  }, []);
  const [cities, setCities] = useState<PoiCityOption[]>([]);
  const [extraFiltersOpen, setExtraFiltersOpen] = useState(filters.categoryId !== null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const desktop = useSyncExternalStore(subscribeDesktop, isDesktop, () => false);
  const [origin, setOrigin] = useState<PoiOrigin>({});
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const token = isTraveler ? sessionContext?.accessToken : undefined;
  const savedOnly = filters.feed === 'favorites';
  const personalized = Boolean(token && filters.city && !savedOnly && filters.feed !== 'popular' &&
    filters.feed !== 'nearby' && filters.sort === 'popular');
  const loginRequired = savedOnly && !token && sessionStatus !== 'restoring';
  const owner = token ? String(sessionContext?.userId) : 'public';
  const scope = owner + ':' + (savedOnly ? 'favorites' : personalized ? 'personalized' : 'public');
  // Guests see "Dành cho bạn" as an invitation to sign in; other signed-in roles have no personal feed.
  const showPersonalizedFeed = isTraveler || sessionStatus === 'unauthenticated';
  const [result, setResult] = useState<{
    scope: string;
    page: PagedPois;
    fallback: boolean;
    filters: PoiSearchState;
    feed: PoiFeed;
    area: boolean;
  } | null>(null);
  const data = result?.scope === scope && !loginRequired ? result.page : null;
  const fallback = Boolean(data && result?.fallback);
  const [categories, setCategories] = useState<PoiCategoryOption[]>(() =>
    POI_CATEGORY_PREVIEW_ENABLED ? [...POI_CATEGORY_PREVIEW_FIXTURES] : [],
  );
  const [categoryStatus, setCategoryStatus] = useState<'loading' | 'ready' | 'error'>(
    POI_CATEGORY_PREVIEW_ENABLED ? 'ready' : 'loading',
  );
  const [categoryRequest, setCategoryRequest] = useState(0);
  const searchOptions = useMemo(() => [
    ...(data?.items.map(poi => poi.name) ?? []),
    ...categories.map(category => getPoiCategoryLabel(category.name)),
  ], [categories, data]);
  const [loading, setLoading] = useState(filters.search.length <= 200);
  const [error, setError] = useState<'network' | null>(null);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [requestVersion, setRequestVersion] = useState(0);
  const [selectedPoiId, setSelectedPoiId] = useState<number | null>(null);
  const [detailPoi, setDetailPoi] = useState<PoiSummary | null>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  const [area, setArea] = useState<PoiOrigin | null>(null);
  const [locating, setLocating] = useState(false);
  const [compact, setCompact] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const toolbar = useRef<HTMLElement>(null);
  const pagination = useRef<HTMLDivElement>(null);
  const manualCity = useRef(Boolean(filters.city));
  const citiesRef = useRef<PoiCityOption[]>([]);
  const areaRef = useRef<PoiOrigin | null>(null);
  const detectedCityRef = useRef<string | null>(null);
  const locationRequest = useRef<AbortController | null>(null);
  const pageCache = useRef(new Map<string, { value: PagedPois; expires: number }>());
  const onFavoriteSaved = useCallback(() => {
    pageCache.current.clear();
    if (!savedOnly) return;
    if (data?.items.length === 1 && filters.page > 1) {
      router.replace('/pois?' + toPublicUrlParams({ ...filters, page: filters.page - 1 }));
    } else {
      setRequestVersion(value => value + 1);
    }
  }, [savedOnly, data, filters, router]);
  const favorites = usePoiFavorites(data?.items.map(item => item.id) ?? [], token, onFavoriteSaved, savedOnly);
  const itinerary = useQuickAddItinerary(token);
  const scrollToResults = useRef(false);
  const returnTo = useRef<{ id: number; y: number; radius?: number } | null>(null);
  useEffect(() => {
    const saved = window.history.state?.poiReturn;
    if (saved?.query !== queryKey) return;
    returnTo.current = saved;
    manualCity.current = true;
    window.history.replaceState({ ...window.history.state, poiReturn: null }, '');
    const frame = requestAnimationFrame(() => {
      if (saved.area) setArea(saved.area);
      if (saved.mode === 'map') setViewMode('map');
      setSelectedPoiId(saved.id);
    });
    return () => cancelAnimationFrame(frame);
  }, [queryKey]);
  const serverPage = useRef(initialPage);
  const searchOrigin = area ?? origin;
  const selectMarker = useCallback((id: number) => {
    setSelectedPoiId(id);
    if (window.matchMedia?.('(min-width: 1024px)').matches) {
      document.getElementById('poi-card-' + id)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, []);
  const categoryStripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchPoiCategories(controller.signal)
      .then((loaded) => {
        if (controller.signal.aborted) return;
        if (loaded.length > 0) setCategories(loaded);
        setCategoryStatus('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) setCategoryStatus('error');
      });

    return () => controller.abort();
  }, [categoryRequest]);

  useEffect(() => {
    const controller = new AbortController();
    fetchPoiCities(controller.signal)
      .then(setCities)
      .catch(() => {
        // The city tabs are an enhancement; browsing stays usable if the backend has no city list yet.
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (filters.search.length > 200 || (savedOnly && !token) ||
        (sessionStatus === 'restoring' && filters.city && !filters.feed)) return;

    const controller = new AbortController();
    const query = discoveryQuery(filters, searchOrigin, personalized);
    const key = scope + '?' + query;
    let degraded = false;
    const cached = pageCache.current.get(key);
    const initial = !queryKey && searchOrigin.latitude == null && !requestVersion ? serverPage.current : null;
    const load = async () => {
      if (cached && cached.expires > Date.now()) return cached.value;
      if (token && (savedOnly || personalized)) {
        try {
          return await fetchDiscovery(query, token, controller.signal);
        } catch (failure) {
          if (controller.signal.aborted || savedOnly || (failure instanceof PoiApiError && failure.status === 400)) throw failure;
          degraded = true;
          return fetchPois(buildPoiQuery(filters, searchOrigin), controller.signal);
        }
      }
      const first = initial ? await initial : null;
      if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      return first ?? fetchPois(query, controller.signal);
    };
    load()
      .then((nextData) => {
        if (controller.signal.aborted) return;
        serverPage.current = undefined;
        if (pageCache.current.size >= 5) pageCache.current.delete(pageCache.current.keys().next().value!);
        if (!degraded && nextData !== cached?.value) pageCache.current.set(key, { value: nextData, expires: Date.now() + 30000 });
        const resolvedFeed: PoiFeed = savedOnly
          ? 'favorites'
          : filters.sort === 'distance' && Number.isFinite(searchOrigin.latitude) && Number.isFinite(searchOrigin.longitude)
            ? 'nearby'
            : personalized && !degraded && (nextData.hasPreferences !== false || filters.feed === 'personalized')
              ? 'personalized'
              : 'popular';
        setResult({
          scope,
          page: nextData,
          fallback: degraded,
          filters,
          feed: resolvedFeed,
          area: Boolean(area),
        });
        setValidationMessage(null);
        setError(null);
        if (returnTo.current) {
          const saved = returnTo.current;
          requestAnimationFrame(() => {
            if (!controller.signal.aborted) {
              const card = document.getElementById('poi-card-' + saved.id);
              if (card && card.offsetHeight) card.scrollIntoView({ block: 'center' });
              else window.scrollTo(0, saved.y);
            }
          });
        } else if (scrollToResults.current) {
          scrollToResults.current = false;
          requestAnimationFrame(() => {
            resultsHeadingRef.current?.focus({ preventScroll: true });
            resultsHeadingRef.current?.scrollIntoView?.({ block: 'start' });
          });
        }
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) return;
        if (caught instanceof PoiApiError && caught.status === 400) {
          const firstFieldError = caught.problem?.errors
            ? Object.values(caught.problem.errors).flat()[0]
            : undefined;
          setValidationMessage(firstFieldError ?? 'Bộ lọc chưa hợp lệ. Vui lòng kiểm tra lại.');
          return;
        }
        setError('network');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [filters, searchOrigin, requestVersion, queryKey, savedOnly, personalized, token, scope, sessionStatus, area]);

  useEffect(() => {
    if (!pagination.current || !data || loading || error || fallback || data.page >= data.totalPages ||
        typeof IntersectionObserver === 'undefined' || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const next = discoveryQuery({ ...filters, page: data.page + 1 }, searchOrigin, personalized);
    const key = scope + '?' + next;
    if ((pageCache.current.get(key)?.expires ?? 0) > Date.now()) return;
    const controller = new AbortController();
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const load = token && (savedOnly || personalized)
        ? fetchDiscovery(next, token, controller.signal)
        : fetchPois(next, controller.signal);
      load.then(value => {
        if (!controller.signal.aborted) pageCache.current.set(key, { value, expires: Date.now() + 30000 });
      }).catch(() => { /* Retry normally if the user navigates. */ });
    }, { rootMargin: '700px' });
    observer.observe(pagination.current);
    return () => { observer.disconnect(); controller.abort(); };
  }, [data, filters, searchOrigin, loading, error, fallback, scope, token, savedOnly, personalized]);

  useEffect(() => {
    const header = document.querySelector('header.sticky');
    const bar = toolbar.current;
    const measure = () => {
      if (!bar) return;
      const top = header?.getBoundingClientRect().height ?? 0;
      bar.style.top = top + 'px';
      bar.parentElement?.style.setProperty('--poi-offset', top + bar.offsetHeight + 12 + 'px');
    };
    measure();
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (header) resize?.observe(header);
    if (bar) resize?.observe(bar);
    const ENTER_COMPACT_Y = 160;
    const EXIT_COMPACT_Y = 48;
    const MIN_SCROLLABLE_FOR_COMPACT = 260;
    const scroll = () => {
      const y = window.scrollY;
      if (y <= EXIT_COMPACT_Y && window.innerWidth >= 1024) setPanelOpen(false);
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      setCompact((prev) => {
        if (prev) return y > EXIT_COMPACT_Y;
        return maxScroll >= MIN_SCROLLABLE_FOR_COMPACT && y > ENTER_COMPACT_Y;
      });
    };
    scroll();
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('resize', scroll, { passive: true });
    return () => {
      resize?.disconnect();
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('resize', scroll);
    };
  }, []);

  useEffect(() => {
    if (!panelOpen) return;
    if (typeof window === 'undefined' || window.matchMedia?.('(min-width: 1024px)').matches) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        document.body.style.overflow = previous;
        setPanelOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      document.body.style.overflow = previous;
    };
  }, [panelOpen]);

  function navigate(next: PoiSearchState) {
    const query = toPublicUrlParams(next).toString();
    returnTo.current = null;
    if (query === queryKey) return;

    setLoading(true);
    setError(null);
    setValidationMessage(null);
    router.push(query ? `/pois?${query}` : '/pois');
  }

  function updateFilters(patch: Partial<PoiSearchState>) {
    if (patch.city !== undefined) {
      if (!savedOnly && patch.city !== filters.city) {
        if (patch.city === null && filters.feed === 'personalized') {
          patch = { ...patch, feed: undefined, style: undefined };
        } else {
          patch = { ...patch, style: undefined };
        }
      }
      manualCity.current = true;
      setArea(null);
      setOrigin(current => current.maxDistanceKm ? { ...current, maxDistanceKm: undefined } : current);
      setLocationMessage(null);
    }
    if (patch.page && patch.page !== filters.page) {
      setPanelOpen(false);
      scrollToResults.current = true;
    }
    navigate({ ...filters, ...patch, page: patch.page ?? 1 });
  }

  function chooseFeed(feed: PoiFeed) {
    if (feed === 'personalized' && !token) {
      const returnUrl = `${ROUTES.pois}?${toPublicUrlParams({ ...filters, feed: 'personalized', style: undefined, page: 1 })}`;
      router.push(withReturnUrl(ROUTES.signIn, returnUrl));
      return;
    }
    if (feed === 'nearby' && !hasOrigin) {
      requestLocation({ explicit: true, focusNearby: true });
      return;
    }
    if (feed === 'personalized' && !filters.city) {
      // The full desktop toolbar already exposes the city tabs beside the inline filters.
      setPanelOpen(compact || window.innerWidth < 1024);
      setLocationMessage(CITY_PROMPT);
      toolbar.current?.scrollIntoView?.({ block: 'start' });
      return;
    }
    if (feed === 'personalized' && filters.search) {
      setLocationMessage('Đang tìm kiếm theo độ liên quan; địa điểm phù hợp sở thích được ưu tiên trong cùng nhóm.');
    } else if (feed === 'favorites') {
      setLocationMessage(null);
    }
    if (feed === 'nearby') {
      setArea(null);
      areaRef.current = null;
      const targetCity = detectedCityRef.current
        ?? findNearestCityOption(citiesRef.current, origin.latitude!, origin.longitude!)?.city
        ?? null;
      updateFilters({
        feed,
        style: undefined,
        sort: 'distance',
        ...(targetCity && targetCity !== filters.city ? { city: targetCity } : {}),
      });
      return;
    }
    updateFilters({ feed, style: undefined, sort: 'popular' });
  }

  function submitSearch(value: string) {
    if (value.length > 200) {
      setValidationMessage('Từ khóa tìm kiếm không được vượt quá 200 ký tự.');
      return;
    }
    updateFilters({ search: value, page: 1 });
  }

  function resetFilters() {
    manualCity.current = true;
    setArea(null);
    setOrigin(current => current.maxDistanceKm ? { ...current, maxDistanceKm: undefined } : current);
    setLocationMessage(null);
    setExtraFiltersOpen(false);
    setPanelOpen(false);
    navigate(parsePoiSearchState(new URLSearchParams()));
  }

  function disableLocation() {
    locationRequest.current?.abort();
    setLocating(false);
    setOrigin({});
    detectedCityRef.current = null;
    setLocationMessage(null);
    try { sessionStorage.setItem('poi-gps-off', '1'); } catch { /* Session storage disabled. */ }
    if (filters.sort === 'distance') updateFilters({ sort: DEFAULT_POI_SORT, feed: savedOnly ? 'favorites' : undefined });
  }

  const latestFilters = useRef(filters);
  useEffect(() => { latestFilters.current = filters; }, [filters]);
  useEffect(() => { citiesRef.current = cities; }, [cities]);
  useEffect(() => { areaRef.current = area; }, [area]);

  function applyNearby(city: PoiCityOption | null, options: { explicit: boolean; focusNearby?: boolean }) {
    if (manualCity.current || latestFilters.current.feed === 'favorites') return;
    if (!options.explicit && latestFilters.current.city) return;
    detectedCityRef.current = city?.city ?? null;
    if (!city) {
      setLocationMessage('Vị trí nằm ngoài khu vực hỗ trợ. Bạn vẫn có thể chọn điểm đến bên dưới.');
      if (options.focusNearby) {
        const nextState: PoiSearchState = {
          ...latestFilters.current,
          feed: 'nearby',
          sort: 'distance',
          style: undefined,
          page: 1,
        };
        const nextQuery = toPublicUrlParams(nextState).toString();
        if (nextQuery !== toPublicUrlParams(latestFilters.current).toString()) {
          setLoading(true);
          router.replace('/pois?' + nextQuery);
        }
      }
      return;
    }
    setLocationMessage(null);
    const cityChanged = city.city !== latestFilters.current.city;
    const nextState: PoiSearchState = {
      ...latestFilters.current,
      city: city.city,
      ...(cityChanged ? { style: undefined } : {}),
      ...(options.focusNearby ? { feed: 'nearby', sort: 'distance', style: undefined } : {}),
      page: 1,
    };
    const nextQuery = toPublicUrlParams(nextState).toString();
    if (nextQuery !== toPublicUrlParams(latestFilters.current).toString()) {
      setLoading(true);
      router.replace('/pois?' + nextQuery);
    }
  }

  function requestLocation({ explicit = true, focusNearby = false }: { explicit?: boolean; focusNearby?: boolean } = {}) {
    if (!navigator.geolocation) {
      setLocationMessage('Trình duyệt không hỗ trợ định vị. Bạn vẫn có thể khám phá toàn bộ địa điểm.');
      return;
    }
    if (explicit) {
      manualCity.current = false;
      setArea(null);
      areaRef.current = null;
    }
    locationRequest.current?.abort();
    const controller = new AbortController();
    locationRequest.current = controller;
    const { signal } = controller;
    setLocating(true);
    setLocationMessage(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude, longitude } }) => {
        if (signal.aborted) return;
        try { sessionStorage.removeItem('poi-gps-off'); } catch { /* Session storage disabled. */ }
        const position = { latitude, longitude, maxDistanceKm: returnTo.current?.radius };
        setLocationMessage(null);
        const shouldDetectCity = !savedOnly && (
          explicit
            ? !manualCity.current
            : (!manualCity.current && !latestFilters.current.city && !areaRef.current)
        );
        if (!shouldDetectCity) {
          setLocating(false);
          setOrigin(position);
          if (focusNearby) {
            setArea(null);
            areaRef.current = null;
            updateFilters({ feed: 'nearby', sort: 'distance', style: undefined });
          }
          return;
        }
        fetchNearbyCity(latitude, longitude, signal).then(city => {
          if (signal.aborted) return;
          setLocating(false);
          setOrigin(position);
          applyNearby(city, { explicit, focusNearby });
        }).catch(() => {
          if (signal.aborted) return;
          setLocating(false);
          setOrigin(position);
          const fallbackCity = findNearestCityOption(citiesRef.current, latitude, longitude);
          if (fallbackCity || focusNearby) {
            applyNearby(fallbackCity, { explicit, focusNearby });
          }
        });
      },
      () => {
        if (signal.aborted) return;
        setLocating(false);
        setLocationMessage('Quyền vị trí đang tắt. Bạn vẫn có thể duyệt địa điểm bình thường.');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }

  const locateOnMount = useEffectEvent(() => requestLocation({ explicit: false }));
  useEffect(() => {
    let active = true;
    let optOut = false;
    try { optOut = sessionStorage.getItem('poi-gps-off') === '1'; } catch { optOut = true; }
    if (!optOut) {
      navigator.permissions?.query?.({ name: 'geolocation' }).then(permission => {
        if (active && permission.state === 'granted' && !locationRequest.current) locateOnMount();
      }).catch(() => { /* Manual opt-in remains available. */ });
    }
    return () => { active = false; locationRequest.current?.abort(); };
  }, []);

  function scrollCategories(direction: -1 | 1) {
    categoryStripRef.current?.scrollBy({ left: direction * 260, behavior: 'smooth' });
  }

  const hasOrigin = Number.isFinite(origin.latitude) && Number.isFinite(origin.longitude);
  const activeFilterCount = [
    Boolean(filters.search),
    filters.city !== null,
    filters.categoryId !== null,
    filters.openNow,
    Boolean(searchOrigin.maxDistanceKm),
  ].filter(Boolean).length;
  const hasActiveFilters = activeFilterCount > 0;
  const activeCategoryName = filters.categoryId !== null
    ? getPoiCategoryLabel(categories.find((category) => category.id === filters.categoryId)?.name ?? 'Danh mục')
    : null;
  const noProfile = personalized && data?.hasPreferences === false && !filters.style;
  const currentFeed: PoiFeed = savedOnly ? 'favorites' : filters.sort === 'distance' && hasOrigin ? 'nearby'
    : personalized && !fallback && (!noProfile || filters.feed === 'personalized') ? 'personalized' : 'popular';
  const showRank = filters.sort !== 'name';
  const rankOffset = data ? (data.page - 1) * data.pageSize : 0;
  const categoryChipsOpen = extraFiltersOpen;
  const urlSearchValidation = filters.search.length > 200
    ? 'Từ khóa tìm kiếm không được vượt quá 200 ký tự.'
    : null;

  const visibleItems = data?.items ?? [];
  const effectiveSelectedId = (selectedPoiId !== null && visibleItems.some((p) => p.id === selectedPoiId))
    ? selectedPoiId
    : (visibleItems[0]?.id ?? null);

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#1C2928]" lang="vi">
      <main onClickCapture={event => {
        if (!(event.target instanceof Element) || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const href = event.target.closest('a')?.getAttribute('href');
        if (!href || !/^\/pois\/\d+$/.test(href)) return;
        window.history.replaceState({ ...window.history.state, poiReturn: {
          query: queryKey, id: Number(href.split('/').pop()), y: window.scrollY,
          mode: viewMode, radius: origin.maxDistanceKm, area,
        } }, '');
      }}>
        <div className="mx-auto max-w-[1440px] px-4 pt-3.5 sm:px-6 sm:pt-6 lg:px-8">
          <PageHeader
            bordered={false}
            className="mb-3 sm:mb-4"
            title="Khám phá địa điểm"
            badge={
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CBE0D4] bg-[#E8F0EA] px-2.5 py-0.5 text-xs font-bold text-[#103B39]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                {data ? `${countFormatter.format(data.totalCount)} địa điểm` : loginRequired ? 'Yêu thích' : 'Đang cập nhật dữ liệu'}
              </span>
            }
            actions={
              <nav aria-label="Đường dẫn điều hướng" className="text-xs font-semibold text-[#5B6E69]">
                <Link href="/" className="transition hover:text-[#174B4A]">Trang chủ</Link>{' '}
                <span aria-hidden="true" className="text-[#94A59F]">/</span>{' '}
                <span aria-current="page" className="text-[#1C2928]">Khám phá địa điểm</span>
              </nav>
            }
          />
          {locationMessage && !(filters.city && locationMessage === CITY_PROMPT) ? (
            <div className="mb-4 rounded-xl border border-[#B2D6C4] bg-[#E8F0EA] px-4 py-2.5 text-sm font-semibold text-[#103B39]" role="status">
              {locationMessage}
            </div>
          ) : null}
          {validationMessage || urlSearchValidation ? (
            <div className="mb-4 rounded-xl border border-[#F7C9D3] bg-[#FDECEF] px-4 py-2.5 text-sm font-semibold text-[#8C1030]" role="alert">
              {validationMessage ?? urlSearchValidation}
            </div>
          ) : null}
        </div>

        {/* Unified Compact Search, Controls & Category Bar */}
        <section
          aria-label="Tìm kiếm và lọc địa điểm"
          ref={toolbar}
          onKeyDown={event => { if (event.key === 'Escape') setPanelOpen(false); }}
          className={compact
            ? panelOpen
              ? 'sticky top-0 z-[55] w-full border-b border-[#DCE2DD] bg-white py-2.5 shadow-[0_8px_24px_rgba(16,59,57,.07)]'
              : 'sticky top-0 z-30 w-full border-b border-[#DCE2DD] bg-white/95 py-2.5 shadow-[0_8px_24px_rgba(16,59,57,.07)] backdrop-blur-md'
            : panelOpen
              ? 'sticky top-0 z-[55] mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8'
              : 'sticky top-0 z-30 mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8'}
        >
          <div className={compact
            ? 'mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8'
            : 'rounded-2xl border border-[#DCE2DD] bg-white p-3 shadow-[0_6px_24px_rgba(16,59,57,.06)]'}
          >
            {/* Row 1: Single-line search + compact controls */}
            <div className="flex flex-nowrap items-center gap-2 lg:flex-wrap">
              <div className={compact
                ? 'flex min-w-0 flex-1 items-center rounded-full border border-[#DCE2DD] bg-[#F7F5EF]/80 p-1 transition focus-within:border-[#174B4A] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#8DD7CE]/40 lg:min-w-60'
                : 'min-w-0 flex-1 lg:min-w-60'}
              >
                <div className="min-w-0 flex-1">
                  <PoiSearchForm key={filters.search} initialValue={filters.search} options={searchOptions} compact={compact} onSubmit={submitSearch} />
                </div>
                {compact && cities.length > 0 ? (
                  <>
                    <span aria-hidden="true" className="hidden h-5 w-px shrink-0 bg-[#DCE2DD] lg:block" />
                    <TripMateSelect
                      ariaLabel="Chọn nhanh thành phố"
                      variant="ghost"
                      size="sm"
                      align="right"
                      className="hidden shrink-0 lg:inline-flex"
                      buttonClassName="h-8 px-3 text-xs"
                      value={filters.city ?? ''}
                      onChange={(city) => updateFilters({ city: city || null })}
                      options={[
                        { value: '', label: 'Tất cả điểm đến' },
                        ...cities.map((option) => ({ value: option.city, label: option.city })),
                      ]}
                    />
                  </>
                ) : null}
              </div>

              <button
                type="button"
                aria-expanded={panelOpen}
                aria-controls="poi-controls"
                onClick={() => setPanelOpen(!panelOpen)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 border border-[#DCE2DD] bg-white text-xs font-bold text-[#103B39] transition hover:border-[#174B4A]/40 hover:bg-[#E8F0EA] ${
                  compact ? 'h-9 rounded-full px-3.5' : 'min-h-11 rounded-xl px-3 lg:hidden'
                }`}
              >
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5" aria-hidden="true">
                  <path strokeLinecap="round" d="M3 5h14M5.5 10h9M8 15h4" />
                </svg>
                <span>{panelOpen ? 'Đóng' : 'Bộ lọc'}</span>
                {activeFilterCount > 0 ? (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#103B39] px-1 text-[10px] font-extrabold text-white tabular-nums">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>

              {compact && hasActiveFilters && !panelOpen ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="hidden h-9 cursor-pointer items-center rounded-full px-2.5 text-xs font-semibold text-[#5B6E69] transition hover:bg-[#F3F7F4] hover:text-[#103B39] lg:inline-flex"
                >
                  Xóa bộ lọc
                </button>
              ) : null}

              {panelOpen ? (
                <div
                  className="fixed inset-0 z-40 bg-[#103B39]/35 backdrop-blur-[2px] lg:hidden"
                  onClick={() => setPanelOpen(false)}
                  aria-hidden="true"
                />
              ) : null}

              <div
                id="poi-controls"
                data-lenis-prevent
                role={panelOpen ? 'dialog' : undefined}
                aria-modal={panelOpen ? true : undefined}
                aria-label={panelOpen ? 'Bộ lọc địa điểm' : undefined}
                className={panelOpen
                ? 'fixed inset-x-0 bottom-0 z-50 flex max-h-[84dvh] flex-col overflow-hidden rounded-t-3xl border-t border-[#DCE2DD] bg-white shadow-[0_-16px_48px_rgba(16,59,57,.22)] lg:static lg:z-auto lg:mt-2.5 lg:block lg:max-h-none lg:w-full lg:overflow-visible lg:rounded-none lg:border-t lg:border-[#ECEEEB] lg:bg-transparent lg:pt-3 lg:shadow-none'
                : compact ? 'hidden' : 'hidden lg:contents'}>
              <div className="flex flex-col border-b border-[#ECEEEB] px-4 pb-2.5 pt-2.5 lg:hidden">
                <span aria-hidden="true" className="mx-auto mb-2 h-1 w-10 rounded-full bg-[#CBD5D0]" />
                <div className="flex items-center justify-between">
                  <strong className="text-sm font-bold text-[#103B39]">Bộ lọc địa điểm</strong>
                  <button
                    type="button"
                    aria-label="Đóng bộ lọc"
                    onClick={() => setPanelOpen(false)}
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-base font-bold text-[#5B6E69] transition hover:bg-[#F3F7F4] hover:text-[#1C2928]"
                  >
                    ×
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto px-4 py-3 lg:contents lg:overflow-visible lg:p-0">
              <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                {hasOrigin && !area ? (
                  <TripMateSelect
                    ariaLabel="Bán kính tìm kiếm"
                    prefixLabel="Bán kính"
                    variant="cream"
                    buttonClassName="h-11"
                    value={origin.maxDistanceKm ? String(origin.maxDistanceKm) : ''}
                    onChange={(nextValue) => {
                      updateFilters({});
                      setOrigin((current) => ({
                        ...current,
                        maxDistanceKm: nextValue ? Number(nextValue) : undefined,
                      }));
                    }}
                    options={[
                      { value: '', label: 'Tất cả' },
                      { value: '5', label: '5 km' },
                      { value: '10', label: '10 km' },
                      { value: '20', label: '20 km' },
                      { value: '50', label: '50 km' },
                    ]}
                  />
                ) : null}

                <button
                  type="button"
                  onClick={() => updateFilters({ openNow: !filters.openNow })}
                  aria-pressed={filters.openNow}
                  className={`min-h-11 cursor-pointer rounded-xl border px-3.5 text-sm font-bold transition ${
                    filters.openNow
                      ? 'border-[#174B4A]/40 bg-[#E8F0EA] text-[#103B39]'
                      : 'border-[#DCE2DD] bg-[#F7F5EF] text-[#4A5D58] hover:border-[#174B4A]/35 hover:bg-[#E8F0EA]/60 hover:text-[#103B39]'
                  }`}
                >
                  {filters.openNow ? '● Đang mở cửa' : '○ Lọc đang mở cửa'}
                </button>

                <button
                  type="button"
                  aria-pressed={hasOrigin}
                  disabled={locating}
                  title={hasOrigin ? 'Nhấn để tắt định vị' : 'Bật định vị để tìm địa điểm gần bạn'}
                  onClick={() => {
                    if (hasOrigin) {
                      disableLocation();
                    } else {
                      requestLocation({ explicit: true });
                    }
                  }}
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-sm font-bold transition disabled:cursor-wait disabled:opacity-70 ${
                    hasOrigin
                      ? 'border-[#174B4A]/35 bg-[#E8F0EA] text-[#103B39] hover:bg-[#DCE8E0]'
                      : 'border-[#DCE2DD] bg-white text-[#174B4A] hover:border-[#174B4A]/45 hover:bg-[#E8F0EA]/50'
                  }`}
                >
                  {locating ? (
                    <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-[#006B5F]" />
                  ) : hasOrigin ? (
                    <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-600" />
                  ) : (
                    <span aria-hidden="true" className="text-base leading-none">⌖</span>
                  )}
                  {locating ? 'Đang định vị…' : hasOrigin ? 'Đã bật vị trí' : 'Bật định vị'}
                </button>
              </div>

            {/* Row 2: City tabs (UC-12 "Selected area") and concise filter actions */}
            <div className="mt-2 flex w-full flex-wrap items-center justify-between gap-2 border-t border-[#ECEEEB] pt-3">
              {cities.length > 0 ? (
                <PoiCityTabs
                  cities={cities}
                  selected={filters.city}
                  onSelect={(city) => updateFilters({ city })}
                />
              ) : <span />}
              <div className="flex flex-wrap items-center gap-2">
                {area ? (
                  <button
                    type="button"
                    aria-label={`Bỏ bộ lọc Vùng bản đồ · ${area.maxDistanceKm} km`}
                    onClick={() => { setArea(null); updateFilters({}); }}
                    className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg bg-[#E8F0EA] px-2.5 text-xs font-semibold text-[#103B39] transition hover:bg-[#DCE8E0]"
                  >
                    Vùng bản đồ · {area.maxDistanceKm} km <span aria-hidden="true">×</span>
                  </button>
                ) : null}
                {activeCategoryName && !categoryChipsOpen ? (
                  <button
                    type="button"
                    aria-label={`Bỏ bộ lọc ${activeCategoryName}`}
                    onClick={() => updateFilters({ categoryId: null })}
                    className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg bg-[#E8F0EA] px-2.5 text-xs font-semibold text-[#103B39] transition hover:bg-[#DCE8E0]"
                  >
                    {activeCategoryName} <span aria-hidden="true">×</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setExtraFiltersOpen((open) => !open)}
                  aria-expanded={categoryChipsOpen}
                  aria-controls="poi-extra-filters"
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCE2DD] bg-white px-3 text-xs font-bold text-[#174B4A] transition hover:border-[#174B4A]/40 hover:bg-[#E8F0EA]"
                >
                  Bộ lọc thêm
                  <span aria-hidden="true">{categoryChipsOpen ? '▴' : '▾'}</span>
                </button>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="min-h-9 cursor-pointer px-2 text-xs font-bold text-[#174B4A] transition hover:text-[#103B39] hover:underline"
                  >
                    Xóa bộ lọc
                  </button>
                ) : null}
              </div>
            </div>

            {/* Row 3: Optional category chips, hidden until opened */}
            {categoryChipsOpen ? (
            <div
              id="poi-extra-filters"
              className="mt-3 flex w-full items-center gap-2 border-t border-[#ECEEEB] pt-3"
            >
              <div className="relative min-w-0 flex-1">
                {categoryStatus === 'error' ? (
                  <div className="flex flex-wrap items-center gap-x-3 text-sm text-brand-textPrimary">
                    <span role="status">Chưa tải được danh mục.</span>
                    <button
                      type="button"
                      className="min-h-11 cursor-pointer rounded-lg px-2 font-bold text-brand-teal underline focus-visible:ring-2"
                      onClick={() => {
                        setCategoryStatus('loading');
                        setCategoryRequest((value) => value + 1);
                      }}
                    >
                      Tải lại danh mục
                    </button>
                  </div>
                ) : null}
                <div
                  ref={categoryStripRef}
                  className="flex flex-wrap items-center gap-1.5 pb-0.5 lg:flex-nowrap lg:overflow-x-auto lg:pr-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  aria-label="Danh mục"
                >
                <button
                  type="button"
                  onClick={() => updateFilters({ categoryId: null })}
                  aria-pressed={filters.categoryId === null}
                  className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition ${
                    filters.categoryId === null
                      ? 'border-[#174B4A] bg-[#174B4A] text-white shadow-xs'
                      : 'border-[#E2E7E3] bg-[#F7F5EF] text-[#4A5D58] hover:border-[#174B4A]/40 hover:bg-[#E8F0EA] hover:text-[#103B39]'
                  }`}
                >
                  Tất cả
                </button>

                {categoryStatus === 'loading' && categories.length === 0 ? (
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {[88, 76, 82, 92, 74, 86].map((width, index) => (
                      <span
                        key={index}
                        style={{ width }}
                        className="h-9 shrink-0 animate-pulse rounded-lg bg-[#EDEAE1]"
                      />
                    ))}
                  </div>
                ) : null}

                {categories.map((category) => {
                  const isActive = filters.categoryId === category.id;
                  const iconKind = resolvePoiCategoryKind(category.name);

                  return (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => updateFilters({ categoryId: category.id })}
                      aria-pressed={isActive}
                      className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition ${
                        isActive
                          ? 'border-[#174B4A] bg-[#174B4A] text-white shadow-xs'
                          : 'border-[#E2E7E3] bg-[#F7F5EF] text-[#4A5D58] hover:border-[#174B4A]/40 hover:bg-[#E8F0EA] hover:text-[#103B39]'
                      }`}
                    >
                      <PoiCategoryIcon kind={iconKind} className="h-3.5 w-3.5 shrink-0 opacity-85" />
                      <span>{getPoiCategoryLabel(category.name)}</span>
                      {typeof category.poiCount === 'number' && category.poiCount > 0 ? (
                        <span
                          aria-hidden="true"
                          className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-white text-[#5B6E69]'
                          }`}
                        >
                          {countFormatter.format(category.poiCount)}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
                </div>
                {categories.length > 5 ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 right-0 top-0 w-6 bg-gradient-to-l from-white via-white/75 to-transparent"
                  />
                ) : null}
              </div>

              {categories.length > 5 ? (
                <div className="hidden shrink-0 items-center gap-1 sm:flex">
                  <button
                    type="button"
                    onClick={() => scrollCategories(-1)}
                    aria-label="Cuộn danh mục sang trái"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#DCE2DD] bg-[#F7F5EF] text-xs font-bold text-[#4A5D58] transition hover:border-[#174B4A]/40 hover:bg-[#E8F0EA] hover:text-[#103B39]"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollCategories(1)}
                    aria-label="Cuộn danh mục sang phải"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#DCE2DD] bg-[#F7F5EF] text-xs font-bold text-[#4A5D58] transition hover:border-[#174B4A]/40 hover:bg-[#E8F0EA] hover:text-[#103B39]"
                  >
                    ›
                  </button>
                </div>
              ) : null}
            </div>
            ) : null}
              </div>
              <div className="border-t border-[#ECEEEB] bg-[#FAF9F5] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
                <button
                  type="button"
                  onClick={() => setPanelOpen(false)}
                  className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-[#103B39] px-4 text-sm font-bold text-white transition hover:bg-[#174B4A]"
                >
                  {data ? `Xem ${countFormatter.format(data.totalCount)} địa điểm` : 'Xem kết quả'}
                </button>
              </div>
              </div>
            </div>
            {loading && data && <div className="mt-1 h-0.5 animate-pulse bg-[#006B5F]" aria-hidden="true" />}
            {favorites.favoriteError && <p role="alert" className="text-sm text-red-800">{favorites.favoriteError}</p>}
          </div>
        </section>

        <div className="mx-auto max-w-[1440px] px-4 pb-6 pt-1 sm:px-6 lg:px-8">
          <PoiDiscoveryBar active={currentFeed} onChange={chooseFeed} showPersonalized={showPersonalizedFeed} />
          {!loginRequired && <div className="mt-4 flex rounded-xl border border-[#DCE2DD] bg-[#EDEAE1] p-1 lg:hidden" aria-label="Chế độ hiển thị">
            {(['list', 'map'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                aria-pressed={viewMode === mode}
                className={`min-h-11 flex-1 rounded-lg text-sm font-extrabold ${
                  viewMode === mode ? 'bg-[#174B4A] text-white shadow-xs' : 'text-[#5B6E69]'
                }`}
              >
                {mode === 'list' ? '☷ Danh sách' : '⌖ Bản đồ'}
              </button>
            ))}
          </div>}

          <div className={`mt-5 grid gap-5 xl:gap-6 ${loginRequired ? '' : 'lg:grid-cols-[minmax(0,42fr)_minmax(0,58fr)]'}`}>
            <section className={`${viewMode === 'list' ? 'block' : 'hidden'} min-w-0 lg:block`} aria-label="Danh sách địa điểm">
              <div className="mb-3.5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[.14em] text-[#103B39]">Kết quả khám phá</p>
                  <h2 ref={resultsHeadingRef} tabIndex={-1} className="mt-0.5 scroll-mt-[var(--poi-offset,11rem)] text-lg font-black text-[#1C2928] outline-none sm:text-xl" aria-live="polite">
                    {loginRequired ? 'Địa điểm yêu thích' : data && result ? resultHeading(data, result.filters, result.feed, result.area) : error ? 'Chưa tải được kết quả' : 'Đang tải kết quả'}
                  </h2>
                </div>
                <div className="flex items-center gap-2.5">
                  {loading && data ? <span className="text-xs font-bold text-[#103B39]">Đang cập nhật…</span> : null}

                </div>
              </div>

              {loginRequired && (
                <p className="rounded-xl bg-white p-5 text-sm">
                  <Link className="font-bold text-[#006B5F] underline" href={withReturnUrl(ROUTES.signIn, queryKey ? `/pois?${queryKey}` : ROUTES.pois)}>Đăng nhập</Link> để xem địa điểm đã lưu.
                </p>
              )}
              {fallback && (
                <p role="status" className="mb-4 text-sm text-[#5B6E69]">
                  Chưa tải được thứ tự theo sở thích. Đang hiển thị địa điểm nổi bật.{' '}
                  <button type="button" className="font-bold underline" onClick={() => { setLoading(true); setRequestVersion(n => n + 1); }}>Thử lại gợi ý</button>
                </p>
              )}
              {noProfile && (
                <p className="mb-4 text-sm text-[#5B6E69]">
                  Đang xếp theo độ nổi bật. <Link className="font-bold text-[#006B5F] underline" href={ROUTES.account.preferences}>Cập nhật sở thích</Link> hoặc chọn phong cách ở trên.
                </p>
              )}
              {currentFeed === 'personalized' && data && !noProfile && (
                <p className="mb-4 text-sm text-[#5B6E69]">
                  {data.personalizedCount ? (
                    <strong className="font-bold text-[#1C2928]">
                      {`${countFormatter.format(data.personalizedCount)} địa điểm phù hợp được xếp trước.`}
                    </strong>
                  ) : (
                    'Chưa tìm thấy địa điểm khớp sở thích. Các kết quả được xếp theo độ nổi bật.'
                  )}
                </p>
              )}
              {!loginRequired && loading && !data ? <PoiListSkeleton /> : null}
              {!loginRequired && !loading && error ? <PoiErrorState onRetry={() => { setLoading(true); setRequestVersion(value => value + 1); }} /> : null}
              {!loading && !error && savedOnly && data?.totalCount === 0 && !hasActiveFilters ? (
                <p className="rounded-xl bg-white p-5 text-sm">Bạn chưa lưu địa điểm nào. <button className="font-bold underline" onClick={() => chooseFeed('popular')}>Khám phá địa điểm</button></p>
              ) : !loading && !error && data?.totalCount === 0 ? <PoiEmptyState onReset={resetFilters}
                onRemoveOpenNow={filters.openNow ? () => updateFilters({ openNow: false }) : undefined}
                onExpandRadius={!area && origin.maxDistanceKm && origin.maxDistanceKm < 50 ? () => {
                  setOrigin({ ...origin, maxDistanceKm: Math.min(50, origin.maxDistanceKm! * 2) });
                  updateFilters({});
                } : undefined} /> : null}
              {data && visibleItems.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1">
                  {visibleItems.map((poi, index) => (
                    <PoiCard
                      key={poi.id}
                      poi={poi}
                      now={now}
                      favorites={favorites}
                      itinerary={token ? itinerary : undefined}
                      onHover={setHoveredId}
                      rank={showRank ? rankOffset + index + 1 : undefined}
                      showRankReason={filters.sort === 'popular'}
                      isSelected={poi.id === (hoveredId ?? effectiveSelectedId)}
                      onSelect={() => setSelectedPoiId(poi.id)}
                      onOpenDetail={setDetailPoi}
                    />
                  ))}
                  {data.totalPages > 1 ? (
                    <div ref={pagination} className="col-span-full rounded-2xl border border-[#E5EAE6] bg-white px-4 py-3">
                      <PoiPagination page={data.page} totalPages={data.totalPages} onPageChange={(page) => updateFilters({ page })} />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>

            {!loginRequired && <aside className={`${viewMode === 'map' ? 'block' : 'hidden'} min-w-0 lg:block`} aria-label="Bản đồ địa lý khám phá địa điểm">
              <div className="lg:sticky lg:top-[var(--poi-offset,10rem)]">
                {desktop || viewMode === 'map' ? (
                  loading && !data ? <MapPlaceholder /> : (
                    <PoiMapboxView
                      items={visibleItems}
                      now={now}
                      rankOffset={showRank ? rankOffset : undefined}
                      selectedId={effectiveSelectedId}
                      onSelectPoi={selectMarker}
                      onOpenDetail={setDetailPoi}
                      hoveredId={hoveredId}
                      onHover={setHoveredId}
                      favorites={favorites}
                      userLocation={hasOrigin ? { latitude: origin.latitude!, longitude: origin.longitude! } : null}
                      locating={locating}
                      onLocateUser={() => requestLocation({ explicit: true })}
                      onSearchArea={(latitude, longitude, maxDistanceKm) => {
                        manualCity.current = true;
                        setLocationMessage(null);
                        setArea({ latitude, longitude, maxDistanceKm });
                        navigate({ ...filters, feed: savedOnly ? 'favorites' : undefined, style: undefined, city: null, page: 1 });
                      }}
                    />
                  )
                ) : null}
                {data ? (
                  <div className="mt-4 lg:hidden">
                    <PoiPagination page={data.page} totalPages={data.totalPages} onPageChange={(page) => updateFilters({ page })} />
                  </div>
                ) : null}
              </div>
            </aside>}
          </div>
        </div>
      </main>
      {token ? <PoiItineraryBar itinerary={itinerary} defaultCity={filters.city} /> : null}
      <PoiDetailDrawer
        poi={detailPoi}
        now={now}
        favorites={favorites}
        itinerary={token ? itinerary : undefined}
        onClose={() => setDetailPoi(null)}
      />
    </div>
  );
}

interface PoiSearchFormProps {
  initialValue: string;
  options: string[];
  compact?: boolean;
  onSubmit: (value: string) => void;
}

function recentSearches(): string[] {
  try {
    const recent: unknown = JSON.parse(sessionStorage.getItem('poi-recent-searches') ?? '[]');
    return Array.isArray(recent) ? recent.filter(item => typeof item === 'string').slice(0, 6) : [];
  } catch { return []; }
}

function PoiSearchForm({ initialValue, options, compact = false, onSubmit }: PoiSearchFormProps) {
  const [value, setValue] = useState(initialValue);

  const [suggestions, setSuggestions] = useState<string[]>([]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const history = recentSearches();
      const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('đ', 'd');
      const term = normalize(value.trim());
      const choices = term ? [...new Set([...history, ...options])] : history;
      setSuggestions(choices.filter(item => normalize(item).includes(term)).slice(0, 6));
    }, 320);
    return () => window.clearTimeout(timer);
  }, [value, options]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = value.trim();
    if (term && term.length <= 200) {
      const history = recentSearches();
      try {
        sessionStorage.setItem('poi-recent-searches', JSON.stringify([term, ...history.filter(item => item !== term)].slice(0, 6)));
      } catch { /* Search works with storage disabled. */ }
    }
    onSubmit(term);
  }

  return (
    <form role="search" onSubmit={handleSubmit} className="flex gap-2">
      <label className="sr-only" htmlFor="poi-search">Tìm kiếm địa điểm</label>
      <div className="relative min-w-0 flex-1">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#60717a]"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          id="poi-search"
          list="poi-search-history"
          type="search"
          maxLength={200}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Tìm danh lam, bãi biển, quán ăn, bảo tàng…"
          className={compact
            ? 'h-8 w-full rounded-full border-0 bg-transparent py-1 pl-9 pr-9 text-xs font-medium text-[#1C2928] placeholder:text-[#718087] focus:outline-none'
            : 'min-h-11 w-full rounded-xl border border-[#CED9DD] bg-[#F7F5EF] py-2.5 pl-10 pr-4 text-sm font-semibold text-[#1C2928] placeholder:text-[#718087] focus:border-[#103B39] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8DD7CE]'}
        />
        <datalist id="poi-search-history">{suggestions.map(term => <option key={term} value={term} />)}</datalist>
        {compact ? (
          <button
            type="submit"
            aria-label="Tìm kiếm"
            className="absolute right-1 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-[#103B39] text-xs font-bold text-white transition hover:bg-[#174B4A]"
          >
            →
          </button>
        ) : null}
      </div>
      {!compact ? (
        <button
          type="submit"
          aria-label="Tìm kiếm"
          className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#103B39] px-3.5 text-sm font-extrabold text-white transition hover:bg-[#174B4A] sm:px-5"
        >
          <span className="sm:hidden" aria-hidden="true">→</span>
          <span className="sr-only sm:not-sr-only">Tìm kiếm</span>
        </button>
      ) : null}
    </form>
  );
}
