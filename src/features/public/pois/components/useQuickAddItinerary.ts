'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  getItineraryById,
  ItineraryHttpError,
  listMyItineraries,
  updateItineraryStops,
  type ItinerarySummaryDto,
} from '@/features/scheduling/services/schedulingApi';
import { DRAFT_AGAIN_AFTER_SAVE } from '@/features/scheduling/utils/itineraryAcceptedCopy';
import { currentStops } from '@/features/scheduling/utils/itineraryStops';

const PAGE_SIZE = 50;
const STORAGE_KEY = 'poi-active-itinerary-id';

export interface QuickAddPoiTarget {
  id: number;
  name: string;
  city?: string | null;
}

export interface QuickAddFeedback {
  kind: 'added' | 'removed' | 'error';
  message: string;
  itineraryId?: number;
  undo?: () => void;
}

/** An add into an accepted itinerary that waits for the traveler's answer (saving makes it a draft). */
export interface PendingActiveAdd {
  itineraryId: number;
  poi: QuickAddPoiTarget;
  title: string | null;
}

export interface QuickAddItineraryController {
  itineraries: ItinerarySummaryDto[];
  loadingList: boolean;
  listLoaded: boolean;
  hasMore: boolean;
  listError: string | null;
  activeItineraryId: number | null;
  activeItineraryTitle: string | null;
  activeStopsCount: number;
  addedPoiIds: ReadonlySet<number>;
  pickerOpen: boolean;
  pickerPoi: QuickAddPoiTarget | null;
  busyPoiId: number | null;
  feedback: QuickAddFeedback | null;
  pendingActiveAdd: PendingActiveAdd | null;
  quickAddPoi: (poi: QuickAddPoiTarget) => Promise<void>;
  selectItineraryAndAdd: (itineraryId: number) => Promise<void>;
  openSwitcher: () => void;
  closePicker: () => void;
  loadMore: () => Promise<void>;
  retryList: () => Promise<void>;
  clearActiveItinerary: () => void;
  dismissFeedback: () => void;
  confirmActiveAdd: () => Promise<void>;
  cancelActiveAdd: () => void;
}

function formatTripLabel(trip: Pick<ItinerarySummaryDto, 'itineraryId' | 'title' | 'tripId' | 'dayNo' | 'dayCount'>): string {
  const baseTitle = trip.title?.trim() || `Lịch trình #${trip.itineraryId}`;
  const daySuffix =
    trip.tripId != null && trip.dayNo != null && trip.dayCount != null
      ? ` (Ngày ${trip.dayNo}/${trip.dayCount})`
      : '';
  return `${baseTitle}${daySuffix}`;
}

function isEditableSummary(trip: ItinerarySummaryDto): boolean {
  return (
    trip.canManage
    && trip.schedulingRequestId !== null
    && trip.openNavigationSessionId === null
    && trip.status !== 'Completed'
    && trip.status !== 'Cancelled'
  );
}

function readStoredItineraryId(): number | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredItineraryId(id: number | null): void {
  try {
    if (id === null) sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, String(id));
  } catch {
    /* Storage may be disabled. */
  }
}

export function useQuickAddItinerary(accessToken?: string): QuickAddItineraryController {
  const [itineraries, setItineraries] = useState<ItinerarySummaryDto[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [activeItineraryId, setActiveItineraryId] = useState<number | null>(null);
  const [activeItineraryTitle, setActiveItineraryTitle] = useState<string | null>(null);
  const [activeStopsCount, setActiveStopsCount] = useState(0);
  const [addedPoiIds, setAddedPoiIds] = useState<Set<number>>(() => new Set());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerPoi, setPickerPoi] = useState<QuickAddPoiTarget | null>(null);
  const [busyPoiId, setBusyPoiId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<QuickAddFeedback | null>(null);
  const [pendingActiveAdd, setPendingActiveAdd] = useState<PendingActiveAdd | null>(null);

  const tokenRef = useRef(accessToken);
  useEffect(() => {
    tokenRef.current = accessToken;
  }, [accessToken]);

  const loadListPage = useCallback(async (nextPage: number) => {
    const token = tokenRef.current;
    if (!token) return;
    setLoadingList(true);
    setListError(null);
    try {
      const result = await listMyItineraries(nextPage, PAGE_SIZE, { accessToken: token, sort: 'newest' });
      const editable = result.items.filter(isEditableSummary);
      setItineraries((prev) =>
        nextPage === 1
          ? editable
          : [...prev, ...editable.filter((trip) => !prev.some((item) => item.itineraryId === trip.itineraryId))],
      );
      setPage(nextPage);
      setHasMore(result.items.length > 0 && nextPage * result.pageSize < result.totalCount);
    } catch (failure) {
      setListError(failure instanceof ItineraryHttpError ? failure.message : 'Không thể tải danh sách lịch trình.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  const syncActiveDetail = useCallback(async (itineraryId: number, fallbackTitle?: string | null) => {
    const token = tokenRef.current;
    if (!token) return;
    try {
      const detail = await getItineraryById(itineraryId, { accessToken: token });
      if (
        !detail.canManage
        || detail.isNavigationInProgress
        || detail.schedulingRequestId === null
        || detail.status === 'Completed'
        || detail.status === 'Cancelled'
      ) {
        writeStoredItineraryId(null);
        setActiveItineraryId(null);
        setActiveItineraryTitle(null);
        setActiveStopsCount(0);
        setAddedPoiIds(new Set());
        return;
      }
      const stops = currentStops(detail.items);
      setActiveItineraryId(detail.itineraryId);
      setActiveItineraryTitle(fallbackTitle ?? (detail.title?.trim() || `Lịch trình #${detail.itineraryId}`));
      setActiveStopsCount(stops.length);
      setAddedPoiIds(new Set(stops.map((stop) => stop.poiId)));
    } catch {
      /* Keep current active selection until user acts. */
    }
  }, []);

  // Restore active itinerary on sign-in.
  useEffect(() => {
    if (!accessToken) return;
    const stored = readStoredItineraryId();
    if (stored === null) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) void syncActiveDetail(stored);
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [accessToken, syncActiveDetail]);

  const removeStopFromItinerary = useCallback(async (itineraryId: number, poi: QuickAddPoiTarget) => {
    const token = tokenRef.current;
    if (!token) return;
    setBusyPoiId(poi.id);
    try {
      const itinerary = await getItineraryById(itineraryId, { accessToken: token });
      const stops = currentStops(itinerary.items);
      const nextStops = stops.filter((stop) => stop.poiId !== poi.id);
      if (nextStops.length === stops.length) {
        setFeedback(null);
        return;
      }
      await updateItineraryStops(itinerary.itineraryId, nextStops, {
        accessToken: token,
        requireCurrentVersion: true,
      });
      setActiveStopsCount(nextStops.length);
      setAddedPoiIds(new Set(nextStops.map((stop) => stop.poiId)));
      setFeedback({
        kind: 'removed',
        message: `Đã hoàn tác “${poi.name}”.`,
        itineraryId,
      });
    } catch (failure) {
      setFeedback({
        kind: 'error',
        message: failure instanceof ItineraryHttpError ? failure.message : 'Chưa thể hoàn tác. Vui lòng thử lại.',
      });
    } finally {
      setBusyPoiId(null);
    }
  }, []);

  const addStopToItinerary = useCallback(
    async (itineraryId: number, poi: QuickAddPoiTarget, knownTitle?: string | null, confirmed = false) => {
      const token = tokenRef.current;
      if (!token) return;
      setBusyPoiId(poi.id);
      setFeedback(null);
      try {
        const itinerary = await getItineraryById(itineraryId, { accessToken: token });
        if (
          !itinerary.canManage
          || itinerary.isNavigationInProgress
          || itinerary.schedulingRequestId === null
          || itinerary.status === 'Completed'
          || itinerary.status === 'Cancelled'
        ) {
          setFeedback({ kind: 'error', message: 'Lịch trình này hiện không thể chỉnh sửa.' });
          return;
        }
        const stops = currentStops(itinerary.items);
        const title = knownTitle ?? (itinerary.title?.trim() || `Lịch trình #${itinerary.itineraryId}`);
        writeStoredItineraryId(itinerary.itineraryId);
        setActiveItineraryId(itinerary.itineraryId);
        setActiveItineraryTitle(title);
        setActiveStopsCount(stops.length);
        setAddedPoiIds(new Set(stops.map((stop) => stop.poiId)));

        if (stops.some((stop) => stop.poiId === poi.id)) {
          setFeedback({
            kind: 'error',
            message: `“${poi.name}” đã có trong ${title}.`,
            itineraryId: itinerary.itineraryId,
          });
          return;
        }
        if (stops.length >= 20) {
          setFeedback({
            kind: 'error',
            message: 'Lịch trình đã có tối đa 20 điểm dừng.',
            itineraryId: itinerary.itineraryId,
          });
          return;
        }
        // Saving into an accepted itinerary makes a draft version, so ask first (the same question as its page).
        if (itinerary.status === 'Active' && !confirmed) {
          setPendingActiveAdd({ itineraryId: itinerary.itineraryId, poi, title });
          return;
        }
        const nextStops = [...stops, { poiId: poi.id }];
        const wasAccepted = itinerary.status === 'Active';
        const saved = await updateItineraryStops(itinerary.itineraryId, nextStops, {
          accessToken: token,
          requireCurrentVersion: true,
        });
        setActiveStopsCount(nextStops.length);
        setAddedPoiIds(new Set(nextStops.map((stop) => stop.poiId)));
        setFeedback({
          kind: 'added',
          message: wasAccepted
            ? `Đã thêm “${poi.name}”. ${DRAFT_AGAIN_AFTER_SAVE}`
            : `Đã thêm “${poi.name}”`,
          itineraryId: saved.itineraryId,
          undo: () => {
            void removeStopFromItinerary(saved.itineraryId, poi);
          },
        });
      } catch (failure) {
        setFeedback({
          kind: 'error',
          message:
            failure instanceof ItineraryHttpError && failure.code === 'itinerary.version_changed'
              ? 'Lịch trình vừa thay đổi. Vui lòng thử lại.'
              : failure instanceof ItineraryHttpError
                ? failure.message
                : 'Chưa thêm được địa điểm. Vui lòng thử lại.',
        });
      } finally {
        setBusyPoiId(null);
      }
    },
    [removeStopFromItinerary],
  );

  const openPickerFor = useCallback(
    (poi: QuickAddPoiTarget | null) => {
      setPickerPoi(poi);
      setPickerOpen(true);
      if (page === 0 && !loadingList) {
        void loadListPage(1);
      }
    },
    [page, loadingList, loadListPage],
  );

  const quickAddPoi = useCallback(
    async (poi: QuickAddPoiTarget) => {
      if (!tokenRef.current || busyPoiId !== null) return;
      if (activeItineraryId !== null && !addedPoiIds.has(poi.id)) {
        await addStopToItinerary(activeItineraryId, poi, activeItineraryTitle);
        return;
      }
      openPickerFor(poi);
    },
    [activeItineraryId, activeItineraryTitle, addedPoiIds, addStopToItinerary, busyPoiId, openPickerFor],
  );

  const selectItineraryAndAdd = useCallback(
    async (itineraryId: number) => {
      const match = itineraries.find((item) => item.itineraryId === itineraryId);
      const label = match ? formatTripLabel(match) : null;
      const targetPoi = pickerPoi;
      setPickerOpen(false);
      setPickerPoi(null);

      if (targetPoi) {
        await addStopToItinerary(itineraryId, targetPoi, label);
      } else {
        writeStoredItineraryId(itineraryId);
        await syncActiveDetail(itineraryId, label);
      }
    },
    [itineraries, pickerPoi, addStopToItinerary, syncActiveDetail],
  );

  const openSwitcher = useCallback(() => {
    openPickerFor(null);
  }, [openPickerFor]);

  const closePicker = useCallback(() => {
    setPickerOpen(false);
    setPickerPoi(null);
  }, []);

  const loadMore = useCallback(async () => {
    if (!hasMore || loadingList) return;
    await loadListPage(page + 1);
  }, [hasMore, loadingList, loadListPage, page]);

  const retryList = useCallback(async () => {
    await loadListPage(1);
  }, [loadListPage]);

  const clearActiveItinerary = useCallback(() => {
    writeStoredItineraryId(null);
    setActiveItineraryId(null);
    setActiveItineraryTitle(null);
    setActiveStopsCount(0);
    setAddedPoiIds(new Set());
    setFeedback(null);
  }, []);

  const dismissFeedback = useCallback(() => {
    setFeedback(null);
  }, []);

  const cancelActiveAdd = useCallback(() => {
    setPendingActiveAdd(null);
  }, []);

  const confirmActiveAdd = useCallback(async () => {
    const pending = pendingActiveAdd;
    if (!pending) return;
    setPendingActiveAdd(null);
    await addStopToItinerary(pending.itineraryId, pending.poi, pending.title, true);
  }, [pendingActiveAdd, addStopToItinerary]);

  const signedIn = Boolean(accessToken);

  return {
    itineraries: signedIn ? itineraries : [],
    loadingList: signedIn ? loadingList : false,
    listLoaded: signedIn ? page > 0 : false,
    hasMore: signedIn ? hasMore : false,
    listError: signedIn ? listError : null,
    activeItineraryId: signedIn ? activeItineraryId : null,
    activeItineraryTitle: signedIn ? activeItineraryTitle : null,
    activeStopsCount: signedIn ? activeStopsCount : 0,
    addedPoiIds: signedIn ? addedPoiIds : new Set<number>(),
    pickerOpen: signedIn ? pickerOpen : false,
    pickerPoi: signedIn ? pickerPoi : null,
    busyPoiId: signedIn ? busyPoiId : null,
    feedback: signedIn ? feedback : null,
    pendingActiveAdd: signedIn ? pendingActiveAdd : null,
    quickAddPoi,
    selectItineraryAndAdd,
    openSwitcher,
    closePicker,
    loadMore,
    retryList,
    clearActiveItinerary,
    dismissFeedback,
    confirmActiveAdd,
    cancelActiveAdd,
  };
}

export { formatTripLabel };
