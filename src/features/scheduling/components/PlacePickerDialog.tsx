'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { AuthStorage } from '@/features/auth/session/authSession';
import {
  canUseStayStartPoint,
  stayRequest,
  type StayFacility,
  type StayInquiry,
} from '@/features/stays/stayApi';
import { errorText } from '@/lib/vietnameseText';

import { calculateDistanceKm } from '../utils/schedulingGeometry';
import {
  AddressCandidate,
  createAddressSession,
  DA_NANG_BBOX,
  GeoPoint,
  isAddressSearchAvailable,
  PlaceSearchError,
  retrieveAddress,
  searchSelectablePois,
  searchSelectablePoisPage,
  SelectablePoi,
  suggestAddresses,
} from '../services/placeSearchApi';

export interface PickedPlace extends GeoPoint {
  label: string;
  /** Present when a catalog place was picked (required for Finish at / Must-see). */
  poi?: SelectablePoi;
  /** Present when a partner stay facility was picked from the Stays tab. */
  stayPoiId?: number;
}

export type PoiHoursTone = 'open' | 'amber' | 'closed';

export interface PoiHoursBadgeInfo {
  label: string;
  tone: PoiHoursTone;
}

function fmt5(hms: string): string {
  return hms.length >= 5 ? hms.substring(0, 5) : hms;
}

function parseHmMinutes(hm: string | null | undefined): number | null {
  if (!hm) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(hm.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function getVietnamNowMinutes(now: Date): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return (h % 24) * 60 + m;
  } catch {
    return now.getHours() * 60 + now.getMinutes();
  }
}

export function buildPoiHoursBadge(
  poi: SelectablePoi,
  plannedStartTime?: string | null,
  plannedEndTime?: string | null,
  now: Date = new Date(),
): PoiHoursBadgeInfo | null {
  if (poi.isClosedToday) {
    return { label: 'Đóng cửa', tone: 'closed' };
  }
  const closeMin = parseHmMinutes(poi.todayCloseTime);
  if (closeMin === null) return null;

  const openMin = parseHmMinutes(poi.todayOpenTime);
  const closeLabel = fmt5(poi.todayCloseTime!);
  const estimated = poi.openingHoursStatus === 'Estimated' ? ' (ước tính)' : '';
  const rangeLabel =
    (openMin !== null && poi.todayOpenTime
      ? `${fmt5(poi.todayOpenTime)}–${closeLabel}`
      : `Đóng ${closeLabel}`) + estimated;

  const wStart = parseHmMinutes(plannedStartTime);
  const wEnd = parseHmMinutes(plannedEndTime);
  if (wStart !== null && wEnd !== null) {
    const effWEnd = wEnd <= wStart ? wEnd + 1440 : wEnd;
    if (openMin !== null) {
      const effClose = closeMin <= openMin ? closeMin + 1440 : closeMin;
      if (effClose <= wStart) {
        return { label: `${rangeLabel} · Đóng`, tone: 'closed' };
      }
      if (openMin >= effWEnd) {
        return { label: rangeLabel, tone: 'amber' };
      }
      return { label: rangeLabel, tone: 'open' };
    }
    return closeMin <= wStart
      ? { label: `${rangeLabel} · Đóng`, tone: 'closed' }
      : { label: rangeLabel, tone: 'open' };
  }

  const nowMin = getVietnamNowMinutes(now);
  if (openMin !== null) {
    const isOpenNow =
      closeMin <= openMin
        ? nowMin >= openMin || nowMin < closeMin
        : nowMin >= openMin && nowMin < closeMin;
    if (isOpenNow) {
      return { label: rangeLabel, tone: 'open' };
    }
    if (closeMin > openMin && nowMin < openMin) {
      return { label: rangeLabel, tone: 'amber' };
    }
    return { label: `${rangeLabel} · Đóng`, tone: 'closed' };
  }
  return nowMin >= closeMin
    ? { label: `${rangeLabel} · Đóng`, tone: 'closed' }
    : { label: rangeLabel, tone: 'open' };
}

/** The hours the trip visits places, one entry per day. */
export interface PlannedDayHours {
  startTime: string;
  endTime: string;
}

/** Judges a place against every day of the trip: it suits the trip when it suits one day. */
export function buildTripHoursBadge(
  poi: SelectablePoi,
  days: readonly PlannedDayHours[],
  now: Date = new Date(),
): PoiHoursBadgeInfo | null {
  const badges = (days.length > 0 ? days : [null]).map((day) =>
    buildPoiHoursBadge(poi, day?.startTime, day?.endTime, now),
  );
  return (
    badges.find((badge) => badge?.tone === 'open') ??
    badges.find((badge) => badge?.tone === 'amber') ??
    badges[0]
  );
}

/** "08:00–17:00" when every day has the same hours. */
function plannedHoursLabel(days: readonly PlannedDayHours[]): string | null {
  if (days.length === 0) return null;
  const labels = new Set(days.map((day) => `${day.startTime}–${day.endTime}`));
  return labels.size === 1 ? [...labels][0] : 'theo từng ngày';
}

function priceLabel(cost: number | null): string {
  if (cost === null) return 'Chưa có giá';
  return cost === 0 ? 'Miễn phí' : `${cost.toLocaleString('vi-VN')}đ`;
}

const HOURS_DOT_CLASSES: Record<PoiHoursTone, { text: string; dot: string }> = {
  open: { text: 'text-[#174B4A]', dot: 'bg-[#0E7A56]' },
  amber: { text: 'text-amber-700', dot: 'bg-amber-500' },
  closed: { text: 'text-rose-700', dot: 'bg-rose-600' },
};

function PoiHoursBadge({ badge }: { badge: PoiHoursBadgeInfo | null }) {
  if (!badge) return null;
  const cls = HOURS_DOT_CLASSES[badge.tone];
  return (
    <span
      data-tone={badge.tone}
      className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold tabular-nums whitespace-nowrap ${cls.text}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${cls.dot}`} aria-hidden="true" />
      {badge.label}
    </span>
  );
}

function PoiCategoryTile({
  categoryName,
  dimmed = false,
}: {
  categoryName?: string | null;
  dimmed?: boolean;
}) {
  const cat = (categoryName ?? '').toLowerCase();
  const icon = cat.includes('bảo tàng') || cat.includes('museum')
    ? 'museum'
    : cat.includes('biển') || cat.includes('beach')
      ? 'beach_access'
      : cat.includes('chợ') || cat.includes('market') || cat.includes('shopping')
        ? 'shopping_bag'
        : 'place';
  return (
    <span
      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${
        dimmed ? 'bg-[#EFF1EE] text-[#5B6E69]' : 'bg-[#E8F0EA] text-[#174B4A]'
      }`}
      aria-hidden="true"
    >
      <span className="material-symbols-outlined text-[18px]">{icon}</span>
    </span>
  );
}

export type PlacePickerTab = 'places' | 'stays' | 'favorites';
type StayQuickFilter = 'all' | 'accepting' | 'inquired';

const FAVORITES_PAGE_SIZE = 20;

interface PlacePickerDialogProps {
  title: string;
  /** Pre-fills and searches this query on open (e.g. from quick destination chips). */
  initialQuery?: string;
  /** Addresses (Mapbox) are offered only for the starting point; other fields need catalog places. */
  allowAddresses: boolean;
  /** Shown under "no place found" after the user typed a search (e.g. why an address finds nothing). */
  emptyHint?: string;
  /** Enables the integrated "Cơ sở lưu trú" quick-pick tab (used for Starting Point). */
  allowStays?: boolean;
  /** Restricts the dialog to partner stays only (no tab switcher; used for multi-day lodging). */
  staysOnly?: boolean;
  /** Custom action button label for usable stays (defaults to "Chọn làm nơi ở" in staysOnly mode). */
  stayActionLabel?: string;
  /** Custom subtitle shown on the stays tab. */
  staySubtitle?: string;
  /** Enables the integrated "Yêu thích ♥" multi-select tab. */
  allowFavorites?: boolean;
  /** True when opened from "Khu vực khám phá" (updates existing favorite selection & marks ★ Điểm chính). */
  isExploration?: boolean;
  primaryPoiId?: number;
  hasLockedPrimary?: boolean;
  initialFavoriteSelections?: SelectablePoi[];
  alreadySelectedIds?: number[];
  maxSelectableCount?: number;
  /** Overall cap shown in favorites copy (e.g. 6 * dayCount); defaults to max(6, maxSelectableCount). */
  maxTotalCount?: number;
  /** Which tab opens first when allowStays is true. */
  initialTab?: PlacePickerTab;
  /** Optional custom loader for stays (defaults to live stayRequest API). */
  loadStays?: (query: string) => Promise<StayFacility[]>;
  /** Ranks catalog places around this point and shows how far each one is. */
  near?: GeoPoint | null;
  /** Leaves out places farther than this from `near`; no limit when null. */
  radiusKm?: number | null;
  /** What `near` is, for the header ('điểm xuất phát' when omitted). */
  distanceFromLabel?: string;
  /** Leave restaurants out (must-see places, Review 2 D2). */
  excludeFoodAndDrink?: boolean;
  excludeAccommodation?: boolean;
  /** The trip's hours per day; entries that are not "HH:mm" are ignored. */
  plannedDays?: readonly PlannedDayHours[];
  /** The trip day ("YYYY-MM-DD"): opening hours are that day's instead of today's (DN-01). */
  visitDate?: string;
  /** Places already on the list: marked, and not pickable again except as a new main place. */
  chosenPoiIds?: readonly number[];
  onSelect: (place: PickedPlace) => void;
  onConfirmFavorites?: (pois: SelectablePoi[]) => void;
  onClose: () => void;
}

export function PlacePickerDialog({
  title,
  initialQuery,
  allowAddresses,
  emptyHint,
  allowStays = false,
  staysOnly = false,
  stayActionLabel,
  staySubtitle,
  allowFavorites = false,
  isExploration = false,
  primaryPoiId,
  hasLockedPrimary = false,
  initialFavoriteSelections = [],
  alreadySelectedIds = [],
  maxSelectableCount = 6,
  maxTotalCount,
  initialTab = 'places',
  loadStays,
  near,
  radiusKm,
  distanceFromLabel = 'điểm xuất phát',
  excludeFoodAndDrink = false,
  excludeAccommodation = false,
  plannedDays = [],
  visitDate,
  chosenPoiIds = [],
  onSelect,
  onConfirmFavorites,
  onClose,
}: PlacePickerDialogProps) {
  const validDays = plannedDays.filter(
    (day) => parseHmMinutes(day.startTime) !== null && parseHmMinutes(day.endTime) !== null,
  );
  const tripHoursLabel = plannedHoursLabel(validDays);
  const hoursBadgeOf = (poi: SelectablePoi) => buildTripHoursBadge(poi, validDays);
  const effectiveAllowStays = allowStays || staysOnly;
  const effectiveAllowFavorites = !staysOnly && allowFavorites;
  const effectiveStayActionLabel =
    stayActionLabel ?? (staysOnly ? 'Chọn làm nơi ở' : 'Chọn làm điểm đi');
  const effectiveStaySubtitle =
    staySubtitle ??
    (staysOnly
      ? 'Chọn khách sạn hoặc homestay làm nơi ở của chuyến đi.'
      : 'Chọn nhanh khách sạn hoặc homestay làm điểm xuất phát mà không mất dữ liệu đang nhập.');
  const displayMaxTotalCount = maxTotalCount ?? Math.max(6, maxSelectableCount);

  const showAddresses = !staysOnly && allowAddresses && isAddressSearchAvailable();
  const [activeTab, setActiveTab] = useState<PlacePickerTab>(
    staysOnly || (effectiveAllowStays && initialTab === 'stays')
      ? 'stays'
      : effectiveAllowFavorites && initialTab === 'favorites'
        ? 'favorites'
        : 'places',
  );
  const [query, setQuery] = useState(initialQuery ?? '');
  const [hasSearched, setHasSearched] = useState(false);
  const [onlyOpenFilter, setOnlyOpenFilter] = useState(false);
  const [places, setPlaces] = useState<SelectablePoi[]>([]);
  const [addresses, setAddresses] = useState<AddressCandidate[]>([]);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [addressesError, setAddressesError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  // Favorites quick-pick state
  const [favorites, setFavorites] = useState<SelectablePoi[]>([]);
  const [favoritesTotalCount, setFavoritesTotalCount] = useState(0);
  const [hiddenFavoriteCount, setHiddenFavoriteCount] = useState(0);
  const [favoritesPage, setFavoritesPage] = useState(1);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [favoritesLoadingMore, setFavoritesLoadingMore] = useState(false);
  const [favoritesError, setFavoritesError] = useState<string | null>(null);
  const [selectedFavorites, setSelectedFavorites] = useState<SelectablePoi[]>(
    () => [...initialFavoriteSelections],
  );
  const favoritesFetchStartedRef = useRef(false);

  // Stays quick-pick state
  const [stayQuery, setStayQuery] = useState('');
  const [stayFilter, setStayFilter] = useState<StayQuickFilter>('all');
  const [stays, setStays] = useState<StayFacility[]>([]);
  const [staysLoaded, setStaysLoaded] = useState(false);
  const [staysLoading, setStaysLoading] = useState(false);
  const [staysError, setStaysError] = useState<string | null>(null);
  const [inquiredPoiIds, setInquiredPoiIds] = useState<Set<number>>(new Set());

  const sessionRef = useRef(createAddressSession());
  const searchGeneration = useRef(0);
  const favoritesGeneration = useRef(0);
  const staySearchGeneration = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const stayInputRef = useRef<HTMLInputElement>(null);
  const isFirstMount = useRef(true);
  const isFirstStayMount = useRef(true);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'stays') {
      stayInputRef.current?.focus({ preventScroll: true });
    } else if (activeTab === 'places') {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [activeTab]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const search = async (overrideQuery?: string) => {
    const q = overrideQuery !== undefined ? overrideQuery : query;
    const generation = ++searchGeneration.current;
    setHasSearched(true);
    setIsSearching(true);
    setPlacesError(null);
    setAddressesError(null);
    const [placeResult, addressResult] = await Promise.allSettled([
      searchSelectablePois({
        query: q,
        near: near ?? null,
        radiusKm,
        ...(excludeFoodAndDrink ? { excludeFoodAndDrink: true } : {}),
        ...(excludeAccommodation ? { excludeAccommodation: true } : {}),
        ...(visitDate ? { visitDate } : {}),
      }),
      showAddresses
        ? suggestAddresses(q, sessionRef.current, near, DA_NANG_BBOX)
        : Promise.resolve<AddressCandidate[]>([]),
    ]);
    if (generation !== searchGeneration.current) return;
    if (placeResult.status === 'fulfilled') {
      setPlaces(placeResult.value);
    } else {
      setPlaces([]);
      setPlacesError(messageOf(placeResult.reason));
    }
    if (addressResult.status === 'fulfilled') {
      setAddresses(addressResult.value);
    } else {
      setAddresses([]);
      setAddressesError(messageOf(addressResult.reason));
    }
    setIsSearching(false);
  };

  const searchStays = async (overrideQuery?: string) => {
    const q = (overrideQuery !== undefined ? overrideQuery : stayQuery).trim();
    const generation = ++staySearchGeneration.current;
    setStaysLoading(true);
    setStaysError(null);
    try {
      const result = loadStays
        ? await loadStays(q)
        : await stayRequest<StayFacility[]>(q ? `/stays?query=${encodeURIComponent(q)}` : '/stays');
      if (generation !== staySearchGeneration.current) return;
      setStays(Array.isArray(result) ? result : []);
      setStaysLoaded(true);
    } catch (error) {
      if (generation !== staySearchGeneration.current) return;
      setStays([]);
      setStaysError(
        errorText(error, 'Không thể tải danh sách cơ sở lưu trú lúc này. Vui lòng thử lại.'),
      );
    } finally {
      if (generation === staySearchGeneration.current) {
        setStaysLoading(false);
      }
    }
  };

  const loadFavorites = async (pageToLoad = 1) => {
    if (pageToLoad === 1) {
      favoritesFetchStartedRef.current = true;
    }
    const generation = ++favoritesGeneration.current;
    if (pageToLoad === 1) {
      setFavoritesLoading(true);
    } else {
      setFavoritesLoadingMore(true);
    }
    setFavoritesError(null);
    try {
      const result = await searchSelectablePoisPage({
        near,
        favoritesOnly: true,
        page: pageToLoad,
        pageSize: FAVORITES_PAGE_SIZE,
        ...(excludeFoodAndDrink ? { excludeFoodAndDrink: true } : {}),
        ...(excludeAccommodation ? { excludeAccommodation: true } : {}),
        ...(visitDate ? { visitDate } : {}),
      });
      if (generation !== favoritesGeneration.current) return;
      setFavoritesPage(pageToLoad);
      setFavoritesTotalCount(result.totalCount);
      setHiddenFavoriteCount(result.hiddenFavoriteCount);
      setFavoritesLoaded(true);
      setFavorites((prev) => {
        if (pageToLoad === 1) return result.items;
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...result.items.filter((item) => !seen.has(item.id))];
      });
    } catch (error) {
      if (generation !== favoritesGeneration.current) return;
      if (pageToLoad === 1) {
        setFavorites([]);
      }
      setFavoritesError(messageOf(error));
    } finally {
      if (generation === favoritesGeneration.current) {
        setFavoritesLoading(false);
        setFavoritesLoadingMore(false);
      }
    }
  };

  const loadMoreFavorites = () => {
    if (favoritesLoading || favoritesLoadingMore || favorites.length >= favoritesTotalCount) {
      return;
    }
    void loadFavorites(favoritesPage + 1);
  };

  useEffect(() => {
    if (
      !allowFavorites ||
      activeTab !== 'favorites' ||
      favoritesLoaded ||
      favoritesLoading ||
      favoritesFetchStartedRef.current
    ) {
      return;
    }
    const timer = setTimeout(() => {
      if (!favoritesFetchStartedRef.current) {
        void loadFavorites(1);
      }
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowFavorites, activeTab, favoritesLoaded, favoritesLoading]);

  const toggleFavorite = (poi: SelectablePoi) => {
    setSelectedFavorites((prev) => {
      const exists = prev.some((item) => item.id === poi.id);
      if (exists) {
        return prev.filter((item) => item.id !== poi.id);
      }
      if (prev.length >= maxSelectableCount) {
        return prev;
      }
      return [...prev, poi];
    });
  };

  const candidatePrimaryId = (() => {
    if (!isExploration) return primaryPoiId;
    if (hasLockedPrimary) return undefined;
    if (primaryPoiId !== undefined && selectedFavorites.some((p) => p.id === primaryPoiId)) {
      return primaryPoiId;
    }
    return selectedFavorites[0]?.id;
  })();

  // Load traveler's recent stay inquiries silently when Stays tab is active & user is signed in
  useEffect(() => {
    if (!effectiveAllowStays || activeTab !== 'stays') return;
    if (!AuthStorage.getContext()?.accessToken) return;
    const controller = new AbortController();
    stayRequest<StayInquiry[]>('/traveler/stay-inquiries', { signal: controller.signal })
      .then((list) => {
        if (controller.signal.aborted || !Array.isArray(list)) return;
        const ids = new Set<number>();
        for (const item of list) {
          if (typeof item.poiId === 'number' && item.poiId > 0) ids.add(item.poiId);
        }
        setInquiredPoiIds(ids);
      })
      .catch(() => {
        // Inquiry badges are optional; guests or non-traveler roles simply skip them.
      });
    return () => controller.abort();
  }, [effectiveAllowStays, activeTab]);

  // Initial load for Places tab (immediately show POIs without forcing a search tap)
  useEffect(() => {
    if (activeTab !== 'places') return;
    if (!hasSearched) {
      const timer = setTimeout(() => {
        void search(initialQuery ?? '');
      }, 0);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, initialQuery]);

  // Debounced search for Places tab
  useEffect(() => {
    if (activeTab !== 'places') return;
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    const timer = setTimeout(() => {
      void search(query);
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  // Initial load + debounced search for Stays tab
  useEffect(() => {
    if (!effectiveAllowStays || activeTab !== 'stays') return;
    if (!staysLoaded && isFirstStayMount.current) {
      isFirstStayMount.current = false;
      const timer = setTimeout(() => {
        void searchStays(stayQuery);
      }, 0);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => {
      void searchStays(stayQuery);
    }, 280);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveAllowStays, activeTab, stayQuery]);

  const displayedStays = useMemo(() => {
    const filtered = stays.filter((stay) => {
      if (stayFilter === 'accepting' && !stay.acceptingRequests) return false;
      if (stayFilter === 'inquired' && !inquiredPoiIds.has(stay.poiId)) return false;
      return true;
    });

    return filtered
      .map((stay) => ({
        stay,
        usable: canUseStayStartPoint(stay),
        inquired: inquiredPoiIds.has(stay.poiId),
        distKm:
          near && canUseStayStartPoint(stay)
            ? calculateDistanceKm(near.latitude, near.longitude, stay.latitude, stay.longitude)
            : null,
      }))
      .sort((a, b) => {
        if (a.inquired !== b.inquired) return a.inquired ? -1 : 1;
        if (a.usable !== b.usable) return a.usable ? -1 : 1;
        if (a.distKm !== null && b.distKm !== null) return a.distKm - b.distKm;
        return 0;
      });
  }, [stays, stayFilter, inquiredPoiIds, near]);

  const pickAddress = async (candidate: AddressCandidate) => {
    setResolvingId(candidate.id);
    try {
      const resolved = await retrieveAddress(candidate, sessionRef.current);
      onSelect(resolved);
    } catch (error) {
      setAddressesError(messageOf(error));
    } finally {
      setResolvingId(null);
    }
  };

  if (typeof document === 'undefined') return null;

  const dialog = (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4"
      data-lenis-prevent
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="place-picker-title"
        data-lenis-prevent
        className={`flex max-h-[88vh] w-full flex-col rounded-t-2xl border border-[#DCE2DD] bg-white p-5 shadow-xl sm:m-auto sm:max-h-[85vh] sm:rounded-2xl ${
          effectiveAllowStays ? 'max-w-xl' : 'max-w-lg'
        }`}
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 id="place-picker-title" className="text-base font-bold text-[#1C2928]">
              {title}
            </h2>
            {title === 'Chọn khu vực khám phá' && (
              <p className="mt-0.5 text-xs text-[#5B6E69]">
                Địa điểm bạn chọn sẽ là tâm chính để tìm kiếm và lập lịch trình.
              </p>
            )}
            {effectiveAllowStays && activeTab === 'stays' && (
              <p className="mt-0.5 text-xs text-[#5B6E69]">{effectiveStaySubtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1 text-[#5B6E69] hover:bg-[#F7F5EF] hover:text-[#1C2928]"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {!staysOnly && effectiveAllowStays && (
          <div
            role="tablist"
            aria-label="Nguồn chọn điểm xuất phát"
            className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'places'}
              onClick={() => setActiveTab('places')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                activeTab === 'places'
                  ? 'bg-white text-[#174B4A] shadow-2xs'
                  : 'text-[#5B6E69] hover:text-[#1C2928]'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                location_on
              </span>
              Địa điểm &amp; Địa chỉ
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'stays'}
              onClick={() => setActiveTab('stays')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                activeTab === 'stays'
                  ? 'bg-[#174B4A] text-white shadow-2xs'
                  : 'text-[#5B6E69] hover:text-[#1C2928]'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                hotel
              </span>
              Cơ sở lưu trú
            </button>
          </div>
        )}

        {!effectiveAllowStays && effectiveAllowFavorites && (
          <div
            role="tablist"
            aria-label="Nguồn chọn địa điểm"
            className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'places'}
              onClick={() => setActiveTab('places')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                activeTab === 'places'
                  ? 'bg-white text-[#174B4A] shadow-2xs'
                  : 'text-[#5B6E69] hover:text-[#1C2928]'
              }`}
            >
              Tìm kiếm
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'favorites'}
              onClick={() => {
                setActiveTab('favorites');
                if (
                  !favoritesLoaded &&
                  !favoritesLoading &&
                  !favoritesFetchStartedRef.current
                ) {
                  void loadFavorites(1);
                }
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                activeTab === 'favorites'
                  ? 'bg-white text-[#174B4A] shadow-2xs'
                  : 'text-[#5B6E69] hover:text-[#1C2928]'
              }`}
            >
              Yêu thích ♥
            </button>
          </div>
        )}

        {activeTab === 'favorites' && effectiveAllowFavorites ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {!favoritesLoading && !favoritesError && favorites.length > 0 && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-2">
                <span
                  className={`text-xs font-semibold ${
                    selectedFavorites.length > 0 ||
                    selectedFavorites.length >= maxSelectableCount
                      ? 'text-[#174B4A]'
                      : 'text-[#5B6E69]'
                  }`}
                >
                  Đã tích {selectedFavorites.length}/{maxSelectableCount} điểm
                  {selectedFavorites.length >= maxSelectableCount
                    ? ` • Tối đa ${displayMaxTotalCount} điểm`
                    : ''}
                </span>
                {selectedFavorites.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedFavorites([])}
                    className="shrink-0 text-xs font-bold text-[#174B4A] underline-offset-2 hover:underline"
                  >
                    Bỏ chọn hết
                  </button>
                )}
              </div>
            )}
            <div
              className="min-h-[200px] flex-1 overflow-y-auto pr-0.5"
              aria-live="polite"
              onScroll={(event) => {
                const el = event.currentTarget;
                if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) {
                  loadMoreFavorites();
                }
              }}
            >
              {favoritesLoading ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  Đang tải địa điểm yêu thích…
                </p>
              ) : favoritesError ? (
                <div className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] p-4 text-center">
                  <p className="text-xs font-semibold text-[#991B1B]">{favoritesError}</p>
                  <button
                    type="button"
                    onClick={() => void loadFavorites(1)}
                    className="mt-2.5 rounded-lg border border-[#991B1B]/20 bg-white px-3 py-1.5 text-xs font-bold text-[#991B1B] hover:bg-[#FFF5F6]"
                  >
                    Thử lại
                  </button>
                </div>
              ) : favorites.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#5B6E69]">
                  Chưa có địa điểm yêu thích. Bấm ♥ ở trang địa điểm để lưu lại đây.
                </p>
              ) : (
                <>
                  {favorites.some((p) => hoursBadgeOf(p) !== null) && (
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF1EE] pb-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setOnlyOpenFilter(false)}
                          className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition ${
                            !onlyOpenFilter
                              ? 'border-[#C5D9CE] bg-[#E8F0EA] text-[#174B4A]'
                              : 'border-[#DCE2DD] bg-white text-[#5B6E69]'
                          }`}
                        >
                          Tất cả ({favorites.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setOnlyOpenFilter(true)}
                          className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition ${
                            onlyOpenFilter
                              ? 'border-[#C5D9CE] bg-[#E8F0EA] text-[#174B4A]'
                              : 'border-[#DCE2DD] bg-white text-[#5B6E69]'
                          }`}
                        >
                          Mở hợp giờ đi (
                          {
                            favorites.filter((p) => {
                              const b = hoursBadgeOf(p);
                              return b === null || b.tone === 'open';
                            }).length
                          }
                          )
                        </button>
                      </div>
                      {tripHoursLabel && (
                        <span className="text-[11px] text-[#5B6E69]">
                          Lịch: <strong className="text-[#174B4A]">{tripHoursLabel}</strong>
                        </span>
                      )}
                    </div>
                  )}
                  <ul className="divide-y divide-[#EEF1EE]">
                    {favorites
                      .filter((p) => {
                        if (!onlyOpenFilter) return true;
                        const b = hoursBadgeOf(p);
                        return b === null || b.tone === 'open';
                      })
                      .map((poi) => {
                        const isLocked = alreadySelectedIds.includes(poi.id);
                        const isChecked = selectedFavorites.some((item) => item.id === poi.id);
                        const atLimit = selectedFavorites.length >= maxSelectableCount;
                        const isDisabled = isLocked || (!isChecked && atLimit);
                        const isPrimary = poi.id === candidatePrimaryId;
                        const distKm = near
                          ? calculateDistanceKm(near.latitude, near.longitude, poi.latitude, poi.longitude)
                          : null;
                        const hoursBadge = hoursBadgeOf(poi);
                        const isClosed = hoursBadge?.tone === 'closed';
                        return (
                          <li key={poi.id}>
                            <label
                              className={`flex cursor-pointer items-start gap-3 rounded-[10px] px-2 py-3 transition hover:bg-[#F6F8F6] ${
                                isDisabled && !isLocked
                                  ? 'cursor-not-allowed opacity-45'
                                  : isClosed
                                    ? 'opacity-65 hover:opacity-90'
                                    : ''
                              } ${isLocked ? 'bg-[#F7F5EF] cursor-not-allowed' : ''}`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked || isLocked}
                                disabled={isDisabled}
                                onChange={() => toggleFavorite(poi)}
                                className="mt-[3px] h-4 w-4 shrink-0 accent-[#174B4A]"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-baseline justify-between gap-2.5">
                                  <span className="min-w-0 truncate text-sm font-semibold text-[#1C2928]">
                                    {poi.name}
                                    {isLocked ? (
                                      <span className="ml-1.5 inline-flex items-center rounded-md bg-[#DCE2DD]/60 px-1.5 py-0.5 align-middle text-[10.5px] font-bold text-[#5B6E69]">
                                        Đã chọn
                                      </span>
                                    ) : isPrimary ? (
                                      <span className="ml-1.5 inline-flex items-center rounded-md bg-[#E8F0EA] px-1.5 py-0.5 align-middle text-[10.5px] font-bold text-[#174B4A]">
                                        ★ Điểm chính
                                      </span>
                                    ) : null}
                                  </span>
                                  <PoiHoursBadge badge={hoursBadge} />
                                </span>
                                <span className="mt-1 flex items-center justify-between gap-2 text-xs text-[#5B6E69]">
                                  <span className="min-w-0 truncate">
                                    <span className="font-semibold text-[#465A56]">
                                      {poi.categoryName || 'Điểm tham quan'}
                                    </span>
                                    {poi.address ? ` · ${poi.address}` : ''}
                                  </span>
                                  {distKm !== null && (
                                    <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[#5B6E69]">
                                      {distKm.toFixed(1).replace('.', ',')} km
                                    </span>
                                  )}
                                </span>
                              </span>
                            </label>
                          </li>
                        );
                      })}
                  </ul>
                </>
              )}
              {favorites.length < favoritesTotalCount && !favoritesLoading && (
                <div className="mt-2 text-center">
                  <button
                    type="button"
                    disabled={favoritesLoadingMore}
                    onClick={loadMoreFavorites}
                    className="rounded-lg border border-[#DCE2DD] px-3 py-1.5 text-xs font-semibold text-[#174B4A] hover:bg-[#F7F5EF]"
                  >
                    {favoritesLoadingMore ? 'Đang tải thêm…' : 'Tải thêm'}
                  </button>
                </div>
              )}
            </div>
            {hiddenFavoriteCount > 0 && (
              <p className="mt-2 text-xs text-[#5B6E69]">
                {hiddenFavoriteCount} điểm yêu thích bị ẩn (khách sạn hoặc chưa đủ thông tin).
              </p>
            )}
            <div className="mt-3 border-t border-[#DCE2DD]/70 pt-3">
              <button
                type="button"
                disabled={selectedFavorites.length === 0 && initialFavoriteSelections.length === 0}
                onClick={() => onConfirmFavorites?.(selectedFavorites)}
                className="w-full rounded-xl bg-[#174B4A] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isExploration ? `Chọn (${selectedFavorites.length})` : `Thêm (${selectedFavorites.length})`}
              </button>
            </div>
          </div>
        ) : activeTab === 'stays' && effectiveAllowStays ? (
          <>
            <form
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                void searchStays();
              }}
              className="flex gap-2"
            >
              <input
                ref={stayInputRef}
                type="search"
                aria-label="Tìm khách sạn, homestay hoặc khu vực"
                placeholder="Tìm tên khách sạn, homestay, đường phố…"
                value={stayQuery}
                onChange={(event) => setStayQuery(event.target.value)}
                className="w-full rounded-xl border border-[#DCE2DD] px-3.5 py-2.5 text-sm text-[#1C2928] focus:border-[#174B4A] focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#174B4A] px-4 text-sm font-bold text-white transition hover:bg-[#103B39]"
              >
                Tìm
              </button>
            </form>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all' as StayQuickFilter, label: 'Tất cả' },
                  { id: 'accepting' as StayQuickFilter, label: 'Đang nhận yêu cầu' },
                  ...(inquiredPoiIds.size > 0
                    ? [{ id: 'inquired' as StayQuickFilter, label: `Đã hỏi phòng (${inquiredPoiIds.size})` }]
                    : []),
                ].map((chip) => {
                  const active = stayFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setStayFilter(chip.id)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                        active
                          ? 'border-[#174B4A] bg-[#E8F0EA] text-[#174B4A]'
                          : 'border-[#DCE2DD] bg-white text-[#5B6E69] hover:border-[#174B4A] hover:text-[#1C2928]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>
              {near && (
                <span className="text-[11px] font-medium text-[#5B6E69]">
                  Sắp xếp gần khu vực khám phá
                </span>
              )}
            </div>

            <div
              className="mt-3 min-h-[220px] flex-1 overflow-y-auto pr-0.5"
              aria-live="polite"
            >
              {staysLoading ? (
                <div className="space-y-2.5 py-2">
                  {[0, 1, 2].map((skeleton) => (
                    <div
                      key={skeleton}
                      className="flex animate-pulse items-center gap-3 rounded-xl border border-[#DCE2DD]/70 bg-[#FBF9F4] p-3"
                    >
                      <div className="h-16 w-20 shrink-0 rounded-lg bg-[#E8F0EA]" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-2/3 rounded bg-[#DCE2DD]" />
                        <div className="h-3 w-4/5 rounded bg-[#E8F0EA]" />
                        <div className="h-7 w-40 rounded-lg bg-[#DCE2DD]" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : staysError ? (
                <div className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] p-4 text-center">
                  <p className="text-xs font-semibold text-[#991B1B]">{staysError}</p>
                  <button
                    type="button"
                    onClick={() => void searchStays()}
                    className="mt-2.5 rounded-lg border border-[#991B1B]/20 bg-white px-3 py-1.5 text-xs font-bold text-[#991B1B] hover:bg-[#FFF5F6]"
                  >
                    Thử tải lại
                  </button>
                </div>
              ) : displayedStays.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#DCE2DD] bg-[#FBF9F4] px-4 py-8 text-center">
                  <span
                    className="material-symbols-outlined text-3xl text-[#7C8E89]"
                    aria-hidden="true"
                  >
                    hotel
                  </span>
                  <p className="mt-2 text-sm font-bold text-[#1C2928]">
                    Không tìm thấy cơ sở lưu trú phù hợp
                  </p>
                  <p className="mt-1 text-xs text-[#5B6E69]">
                    Thử từ khóa khác hoặc mở trang Lưu trú để xem toàn bộ danh mục.
                  </p>
                </div>
              ) : (
                <section aria-label="Danh sách cơ sở lưu trú">
                  <ul className="space-y-2.5">
                    {displayedStays.map(({ stay, usable, inquired, distKm }) => (
                      <li
                        key={stay.poiId}
                        className="rounded-xl border border-[#DCE2DD] bg-white p-3 transition hover:border-[#174B4A]/50 hover:shadow-xs"
                      >
                        <div className="flex items-start gap-3">
                          <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg border border-[#DCE2DD]/60 bg-[#E8F0EA]">
                            {stay.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={stay.imageUrl}
                                alt={stay.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#174B4A]">
                                <span
                                  className="material-symbols-outlined text-2xl"
                                  aria-hidden="true"
                                >
                                  hotel
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="truncate text-sm font-bold text-[#1C2928]">
                                {stay.name}
                              </h3>
                              {inquired && (
                                <span className="inline-flex items-center rounded-full border border-[#EECAB7] bg-[#FDF2EC] px-2 py-0.5 text-[10px] font-bold text-[#995436]">
                                  Đã hỏi phòng
                                </span>
                              )}
                              {stay.acceptingRequests && (
                                <span className="inline-flex items-center rounded-full border border-[#A7F3D0] bg-[#E6F7F0] px-2 py-0.5 text-[10px] font-bold text-[#065F46]">
                                  Đang nhận yêu cầu
                                </span>
                              )}
                            </div>

                            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#5B6E69]">
                              <span className="min-w-0 truncate">
                                {stay.address || 'Chưa cập nhật địa chỉ'}
                              </span>
                              {distKm !== null && (
                                <span className="shrink-0 font-semibold text-[#174B4A]">
                                  • Cách ~
                                  {distKm < 1
                                    ? `${Math.round(distKm * 1000)} m`
                                    : `${distKm.toFixed(1).replace('.', ',')} km`}
                                </span>
                              )}
                            </div>

                            {stay.description && (
                              <p className="mt-1 line-clamp-1 text-[11px] text-[#5B6E69]">
                                {stay.description}
                              </p>
                            )}

                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={!usable}
                                onClick={() =>
                                  onSelect({
                                    label: stay.name,
                                    latitude: stay.latitude,
                                    longitude: stay.longitude,
                                    stayPoiId: stay.poiId,
                                  })
                                }
                                title={
                                  usable
                                    ? `${effectiveStayActionLabel}: ${stay.name}`
                                    : 'Cơ sở lưu trú chưa có tọa độ bản đồ hợp lệ'
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-[#174B4A] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <span
                                  className="material-symbols-outlined text-[14px]"
                                  aria-hidden="true"
                                >
                                  check_circle
                                </span>
                                {usable ? effectiveStayActionLabel : 'Chưa có tọa độ'}
                              </button>
                              <Link
                                href={`/stays/${stay.poiId}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2DD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3B4E4A] transition hover:border-[#174B4A] hover:text-[#174B4A]"
                              >
                                Xem chi tiết
                                <span
                                  className="material-symbols-outlined text-[13px]"
                                  aria-hidden="true"
                                >
                                  open_in_new
                                </span>
                              </Link>
                            </div>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE2DD]/70 pt-3 text-xs">
              <span className="text-[#5B6E69]">Muốn lọc sâu hoặc hỏi phòng nhiều nơi?</span>
              <Link
                href="/stays"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-[#174B4A] hover:text-[#103B39] hover:underline"
              >
                Mở trang Lưu trú đầy đủ
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  open_in_new
                </span>
              </Link>
            </div>
          </>
        ) : (
          <>
            <form
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                void search();
              }}
              className="relative"
            >
              <input
                ref={inputRef}
                type="search"
                aria-label={showAddresses ? 'Địa chỉ hoặc tên địa điểm' : 'Tên địa điểm'}
                placeholder={showAddresses ? 'Tìm địa chỉ, khách sạn hoặc địa điểm…' : 'Tìm tên địa điểm…'}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="w-full rounded-xl border border-[#DCE2DD] py-2.5 pl-3.5 pr-10 text-sm text-[#1C2928] focus:border-[#174B4A] focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20"
              />
              <button
                type="submit"
                aria-label="Tìm"
                title="Tìm"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#5B6E69] transition hover:bg-[#F7F5EF] hover:text-[#174B4A]"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  search
                </span>
              </button>
            </form>

            {!showAddresses && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {['Bà Nà Hills', 'Sơn Trà', 'Ngũ Hành Sơn', 'Cầu Rồng', 'Mỹ Khê', 'Hội An'].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setQuery(suggestion);
                      void search(suggestion);
                    }}
                    className="rounded-full border border-[#DCE2DD] bg-[#F7F5EF] px-2.5 py-1 text-xs font-medium text-[#1C2928] transition hover:border-[#174B4A] hover:bg-[#E8F0EA] hover:text-[#174B4A]"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
            {(places.some((p) => hoursBadgeOf(p) !== null) ||
              near ||
              tripHoursLabel !== null) && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-y border-[#EEF1EE] py-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOnlyOpenFilter(false)}
                    className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition ${
                      !onlyOpenFilter
                        ? 'border-[#C5D9CE] bg-[#E8F0EA] text-[#174B4A]'
                        : 'border-[#DCE2DD] bg-white text-[#5B6E69]'
                    }`}
                  >
                    Tất cả ({places.length})
                  </button>
                  {places.some((p) => hoursBadgeOf(p) !== null) && (
                    <button
                      type="button"
                      onClick={() => setOnlyOpenFilter(true)}
                      className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition ${
                        onlyOpenFilter
                          ? 'border-[#C5D9CE] bg-[#E8F0EA] text-[#174B4A]'
                          : 'border-[#DCE2DD] bg-white text-[#5B6E69]'
                      }`}
                    >
                      Mở hợp giờ đi (
                      {
                        places.filter((p) => {
                          const b = hoursBadgeOf(p);
                          return b === null || b.tone === 'open';
                        }).length
                      }
                      )
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-[#5B6E69]">
                  {near ? (
                    <span>
                      {radiusKm
                        ? `Tìm trong ${Math.round(radiusKm)} km quanh ${distanceFromLabel}`
                        : `Không giới hạn khoảng cách · số km tính từ ${distanceFromLabel}`}
                    </span>
                  ) : null}
                  {tripHoursLabel ? (
                    <span>
                      Lịch: <strong className="text-[#174B4A]">{tripHoursLabel}</strong>
                    </span>
                  ) : null}
                </div>
              </div>
            )}

            <div className="mt-2 min-h-[160px] flex-1 overflow-y-auto" aria-live="polite">
              {!hasSearched || isSearching ? (
                <p className="py-8 text-center text-xs text-slate-500">Đang tải địa điểm…</p>
              ) : (
                <>
                  {showAddresses && (addressesError || addresses.length > 0) && (
                    <section aria-label="Địa chỉ">
                      <h3 className="mb-1 mt-1 text-xs font-bold uppercase tracking-wide text-slate-500">
                        Địa chỉ
                      </h3>
                      {addressesError ? (
                        <p className="py-2 text-xs text-rose-600">{addressesError}</p>
                      ) : (
                        <ul>
                          {addresses.map((candidate) => (
                            <li key={candidate.id}>
                              <button
                                type="button"
                                disabled={resolvingId !== null}
                                onClick={() => void pickAddress(candidate)}
                                className="flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-slate-50 disabled:opacity-60"
                              >
                                <span className="material-symbols-outlined mt-0.5 text-lg text-slate-500">
                                  home_work
                                </span>
                                <span>
                                  <span className="block text-sm font-semibold text-slate-800">{candidate.name}</span>
                                  <span className="block text-xs text-slate-500">
                                    {resolvingId === candidate.id ? 'Đang lấy vị trí…' : candidate.fullAddress}
                                  </span>
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )}

                  <section aria-label="Địa điểm tham quan">
                    {showAddresses && (
                      <h3 className="mb-1 mt-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                        Địa điểm tham quan
                      </h3>
                    )}
                    {placesError ? (
                      <p className="py-2 text-xs text-rose-600">{placesError}</p>
                    ) : (() => {
                      const filteredPlaces = onlyOpenFilter
                        ? places.filter((p) => {
                            const b = hoursBadgeOf(p);
                            return b === null || b.tone === 'open';
                          })
                        : places;
                      if (filteredPlaces.length === 0) {
                        return (
                          <div className="py-4 text-center text-xs text-slate-500">
                            <p>Không có địa điểm phù hợp.</p>
                            {emptyHint && query.trim() !== '' && <p className="mt-1">{emptyHint}</p>}
                          </div>
                        );
                      }
                      return (
                        <ul className="divide-y divide-[#EEF1EE]">
                          {filteredPlaces.map((poi) => {
                            const distKm = near
                              ? calculateDistanceKm(near.latitude, near.longitude, poi.latitude, poi.longitude)
                              : null;
                            const hoursBadge = hoursBadgeOf(poi);
                            const isClosed = hoursBadge?.tone === 'closed';
                            const isMain = isExploration && poi.id === primaryPoiId;
                            const isChosen = chosenPoiIds.includes(poi.id);
                            return (
                              <li key={poi.id}>
                                <button
                                  type="button"
                                  disabled={isMain || (isChosen && !isExploration)}
                                  onClick={() => onSelect({
                                    label: poi.name,
                                    latitude: poi.latitude,
                                    longitude: poi.longitude,
                                    poi,
                                  })}
                                  className={`flex w-full items-start gap-3 rounded-[10px] px-2 py-3 text-left transition hover:bg-[#F6F8F6] disabled:cursor-not-allowed disabled:bg-[#F7F5EF] ${
                                    isClosed ? 'opacity-65 hover:opacity-90' : ''
                                  }`}
                                >
                                  <PoiCategoryTile categoryName={poi.categoryName} dimmed={isClosed} />
                                  <span className="min-w-0 flex-1">
                                    <span className="flex items-baseline justify-between gap-2.5">
                                      <span className="min-w-0 truncate text-sm font-semibold text-[#1C2928]">
                                        {poi.name}
                                        {(isMain || isChosen) && (
                                          <span className="ml-1.5 inline-flex items-center rounded-md bg-[#E8F0EA] px-1.5 py-0.5 align-middle text-[10.5px] font-bold text-[#174B4A]">
                                            {isMain ? '★ Điểm chính' : 'Đã chọn'}
                                          </span>
                                        )}
                                      </span>
                                      <PoiHoursBadge badge={hoursBadge} />
                                    </span>
                                    <span className="mt-1 flex items-center justify-between gap-2 text-xs text-[#5B6E69]">
                                      <span className="min-w-0 truncate">
                                        {poi.categoryName ? (
                                          <>
                                            <span className="font-semibold text-[#465A56]">{poi.categoryName}</span>
                                            {poi.address ? ` · ${poi.address}` : ''}
                                          </>
                                        ) : (
                                          poi.address ?? 'Điểm tham quan'
                                        )}
                                      </span>
                                      {poi.estimatedVisitCost !== undefined && (
                                        <span className="ml-auto shrink-0 whitespace-nowrap font-semibold text-[#174B4A]">
                                          {priceLabel(poi.estimatedVisitCost)}
                                        </span>
                                      )}
                                      {distKm !== null && (
                                        <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[#5B6E69]">
                                          {distKm < 1 ? `${Math.round(distKm * 1000)} m` : `${distKm.toFixed(1).replace('.', ',')} km`}
                                        </span>
                                      )}
                                    </span>
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      );
                    })()}
                  </section>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );

  return createPortal(dialog, document.body);
}

function messageOf(error: unknown): string {
  return error instanceof PlaceSearchError
    ? error.message
    : 'Không tìm được lúc này. Vui lòng thử lại.';
}
