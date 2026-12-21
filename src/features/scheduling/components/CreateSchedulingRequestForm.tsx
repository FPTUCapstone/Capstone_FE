'use client';

import { canUseStayStartPoint, stayRequest, type StayFacility } from '@/features/stays/stayApi';
import { fetchPoiDetail } from '@/features/public/pois/services/poiApi';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';

import { ActionButton } from '@/components/ui/ActionButton';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { getTravelPreferences } from '@/features/account/preferences/travelPreferencesApi';
import { getMapboxPublicToken } from '@/lib/mapboxToken';
import { ROUTES } from '@/lib/routes';
import { formatDisplayDate } from '@/lib/displayDate';

import { getBrowserLocation, PlaceSearchError, SelectablePoi } from '../services/placeSearchApi';
import { createSchedulingRequest, generateIdempotencyKey, previewSchedulingRequest } from '../services/schedulingApi';
import { isMultiDayTripsEnabled } from '../featureFlags';
import { registerExplanationPending } from '../utils/explanationRefresh';
import { loadPlanDraft, savePlanDraft } from '../utils/planDraft';
import {
  addDaysToVietnamDate,
  budgetErrorOf,
  buildVietnamStartAtIso,
  calculateDurationFromRange,
  CreateSchedulingRequestPayload,
  type CreateTripPayload,
  formatTripDateSpanFromStart,
  formatTripDurationVi,
  getVietnamCalendarDate,
  getVietnamTomorrowDateString,
  isFutureVietnamStartAt,
  MAX_MANDATORY_POIS_PER_DAY,
  MAX_TRIP_TITLE_LENGTH,
  parseAvailableDuration,
  type PlanFeasibilityDto,
  type PlanOptionDto,
  RestPreference,
  SchedulingResponseDto,
  shiftTimeByMinutes,
  TransportMode,
  TRIPMATE_TIME_ZONE,
  type TripResponseDto,
  validateTripDayWindow,
} from '../types/schedulingTypes';
import { radiusWarning, stopCountLabel } from '../utils/itineraryPresentation';
import { calculateDistanceKm } from '../utils/schedulingGeometry';
import {
  estimateTravelFeasibility,
  mayBeVeryLate,
  noPlaceCanFit,
  tomorrowWindowOf,
  type VeryLatePlan,
  veryLatePlanOf,
} from '../utils/travelFeasibility';
import { InfeasibleScheduleDialog } from './InfeasibleScheduleDialog';
import { LatePlanConfirmDialog } from './LatePlanConfirmDialog';
import { LazyRadiusMap } from './maps/LazyMaps';
import { PickedPlace, PlacePickerDialog, type PlacePickerTab } from './PlacePickerDialog';
import { TripDayHoursEditor, type TripDayHoursEntry } from './TripDayHoursEditor';
import { TripLodgingField } from './TripLodgingField';
import { useMultiDayTripSubmit } from './useMultiDayTripSubmit';
import {
  addSinglePoi,
  appendMandatoryFavorites,
  applyExplorationFavorites,
  dropMandatoryIds,
  favoriteOriginPoisOf,
  MAX_MANDATORY_POIS,
  maxFavoritesForExplorationOf,
  PlanningPoiSelectionState,
  promotePrimaryPoi,
  remainingSlotsOf,
  removeMandatoryPoi,
  replacePrimaryPoi,
  toPickedPlace,
  trimMandatoryPoisToLimit,
} from '../utils/planningPoiSelection';
import { TravelServicesQuickDrawer } from '@/features/commercial-services/TravelServicesQuickDrawer';
import type { TravelServiceTab } from '@/features/commercial-services/TravelServicesTabs';

export { calculateDistanceKm, SPEED_KMH } from '../utils/schedulingGeometry';

// Mirrors the BE limit on SchedulingRequest.StartLocationNameMaxLength.
const MAX_START_LOCATION_NAME_LENGTH = 200;
// Same bounds as the API (and the mobile app): Da Nang to Hue is about 85 km.
const MIN_SEARCH_RADIUS_KM = 1;
const MAX_SEARCH_RADIUS_KM = 100;
const EXPLORATION_QUICK_SUGGESTIONS = [
  'Sơn Trà',
  'Bà Nà Hills',
  'Hội An',
  'Ngũ Hành Sơn',
  'Cầu Rồng',
  'Mỹ Khê',
] as const;
const TIME_SESSION_PRESETS = [
  { id: 'morning', label: 'Sáng', startTime: '08:00', endTime: '12:00' },
  { id: 'afternoon', label: 'Chiều', startTime: '13:30', endTime: '17:30' },
  { id: 'full-day', label: 'Cả ngày', startTime: '08:00', endTime: '17:00' },
  { id: 'evening', label: 'Tối', startTime: '17:30', endTime: '21:30' },
] as const;
const QUICK_DEPARTURE_TIMES = [
  '06:00',
  '07:00',
  '07:30',
  '08:00',
  '08:30',
  '09:00',
  '10:00',
  '13:30',
  '15:00',
  '17:00',
  '19:00',
  '20:00',
] as const;
const QUICK_END_TIMES = [
  '11:30',
  '12:00',
  '15:00',
  '16:00',
  '17:00',
  '17:30',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '21:30',
  '22:00',
] as const;
const TIME_24H_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const HOURS_24 = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'));
const MINUTE_STEPS = ['00', '15', '30', '45'] as const;
const CARD_CLASS =
  'rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-[0_4px_20px_-2px_rgba(0,21,42,0.05)] sm:p-6';

const ERROR_FIELD_IDS: Record<string, string> = {
  startPoint: 'start-point-picker',
  exploration: 'exploration-picker',
  endPoi: 'end-poi-picker',
  tripTitle: 'trip-title',
  lodging: 'trip-lodging-picker',
  startDate: 'start-date',
  startTime: 'start-time',
  endTime: 'end-time',
  tripDay_0: 'trip-day-1-start',
  tripDay_1: 'trip-day-2-start',
  tripDay_2: 'trip-day-3-start',
  tripDay_3: 'trip-day-4-start',
  searchRadiusKm: 'radius-slider',
  budgetVnd: 'budget-input',
};

type PickerTarget = 'start' | 'exploration' | 'end' | 'mandatory' | 'lodging';

const DAY_COUNT_OPTIONS = [1, 2, 3, 4] as const;
type TripDayCount = (typeof DAY_COUNT_OPTIONS)[number];
const DEFAULT_TRIP_DAY_WINDOW: TripDayHoursEntry = { startTime: '08:00', endTime: '20:00' };

function normalizeTripDayHours(
  existing: TripDayHoursEntry[] | undefined,
  count: number,
): TripDayHoursEntry[] {
  return Array.from({ length: count }, (_, idx) => {
    const entry = existing?.[idx];
    if (entry && typeof entry.startTime === 'string' && typeof entry.endTime === 'string') {
      return { startTime: entry.startTime, endTime: entry.endTime };
    }
    return { ...DEFAULT_TRIP_DAY_WINDOW };
  });
}

interface CreateSchedulingRequestFormProps {
  /** Owner of the in-tab form draft; without it nothing is kept. */
  userId?: string | number | null;
  stayPoiId?: number;
  initialPoiId?: number;
  onSuccess?: (itinerary: SchedulingResponseDto) => void;
  onSuccessTrip?: (trip: TripResponseDto) => void;
}

type PendingSchedulingAttempt = {
  payloadFingerprint: string;
  idempotencyKey: string;
};

export function CreateSchedulingRequestForm({
  userId,
  onSuccess,
  onSuccessTrip,
  stayPoiId,
  initialPoiId,
}: CreateSchedulingRequestFormProps) {
  // Restores what was typed before leaving the page. The page renders this form only in the
  // browser, after the session is known.
  const multiDayEnabled = isMultiDayTripsEnabled();
  const [draft] = useState(() => (userId == null ? null : loadPlanDraft(userId)));
  // A hotel passed in the link wins over the drafted start point.
  const draftStart = stayPoiId ? null : draft;

  // UC-10 multi-day state (strictly gated by NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED).
  const [dayCount, setDayCount] = useState<TripDayCount>(() => {
    if (!multiDayEnabled) return 1;
    const raw = draft?.dayCount;
    return raw === 2 || raw === 3 || raw === 4 ? raw : 1;
  });
  const isMultiDay = multiDayEnabled && dayCount >= 2;
  const maxMandatoryPois = isMultiDay
    ? MAX_MANDATORY_POIS_PER_DAY * dayCount
    : MAX_MANDATORY_POIS;
  const [tripTitle, setTripTitle] = useState<string>(() =>
    multiDayEnabled ? draft?.tripTitle ?? '' : '',
  );
  const [lodging, setLodging] = useState<PickedPlace | null>(() =>
    multiDayEnabled ? draft?.lodging ?? null : null,
  );
  const [tripDayHours, setTripDayHours] = useState<TripDayHoursEntry[]>(() =>
    normalizeTripDayHours(draft?.tripDayHours, Math.max(2, draft?.dayCount ?? 2)),
  );
  const [loadedStayFromLink, setLoadedStayFromLink] = useState<PickedPlace | null>(null);

  // Where: the same choices as the mobile app.
  const [startPoint, setStartPoint] = useState<PickedPlace | null>(draftStart?.startPoint ?? null);
  const [hotelStartLabel, setHotelStartLabel] = useState<string | null>(
    draftStart?.hotelStartLabel ?? null,
  );
  const [selectedStayPoiId, setSelectedStayPoiId] = useState<number | null>(
    draftStart?.selectedStayPoiId ?? null,
  );
  const [unavailableStayId, setUnavailableStayId] = useState<number>();
  useEffect(() => {
    if (!stayPoiId) return;
    const controller = new AbortController();
    stayRequest<StayFacility>(`/stays/${stayPoiId}`, { signal: controller.signal })
      .then((stay) => {
        if (controller.signal.aborted) return;
        if (!canUseStayStartPoint(stay)) {
          setUnavailableStayId(stayPoiId);
          return;
        }
        const pickedStay: PickedPlace = {
          label: stay.name,
          latitude: stay.latitude,
          longitude: stay.longitude,
          stayPoiId: stay.poiId,
        };
        setLoadedStayFromLink(pickedStay);
        setHotelStartLabel(stay.name);
        setSelectedStayPoiId(stay.poiId);
        setStartPoint((current) => current ?? pickedStay);
      })
      .catch(() => {
        if (!controller.signal.aborted) setUnavailableStayId(stayPoiId);
      });
    return () => controller.abort();
  }, [stayPoiId]);
  const [poiSelection, setPoiSelection] = useState<PlanningPoiSelectionState>(() => ({
    explorationPoi: draft?.explorationPoi ?? null,
    mandatoryPois: draft?.mandatoryPois ?? [],
    searchOriginIds: [],
  }));
  useEffect(() => {
    if (!initialPoiId) return;
    const controller = new AbortController();
    fetchPoiDetail(String(initialPoiId), controller.signal)
      .then((detail) => {
        if (controller.signal.aborted) return;
        const weekdayShort = new Intl.DateTimeFormat('en-US', { timeZone: TRIPMATE_TIME_ZONE, weekday: 'short' }).format(new Date());
        const todayDay = ({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 } as Record<string, number>)[weekdayShort] ?? new Date().getDay();
        const todayHour = detail.openingHours.find((item) => item.dayOfWeek === todayDay);
        const selectable: SelectablePoi = {
          id: detail.id,
          name: detail.name,
          categoryName: detail.categoryName,
          address: detail.address,
          latitude: detail.latitude,
          longitude: detail.longitude,
          averageVisitDurationMinutes: detail.averageVisitDurationMinutes,
          todayOpenTime: todayHour?.openTime ?? null,
          todayCloseTime: todayHour?.closeTime ?? null,
          isClosedToday: todayHour?.isClosed ?? null,
        };
        setPoiSelection((prev) => ({
          ...addSinglePoi(prev, selectable, true, maxMandatoryPois),
          explorationPoi: toPickedPlace(selectable),
        }));
      })
      .catch(() => {
        /* Keep manual selection available when initial POI cannot be loaded. */
      });
    return () => controller.abort();
  }, [initialPoiId, maxMandatoryPois]);
  const explorationPoi = poiSelection.explorationPoi;
  const mandatoryPois = poiSelection.mandatoryPois;
  const [endPoi, setEndPoi] = useState<PickedPlace | null>(draft?.endPoi ?? null);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [pickerInitialQuery, setPickerInitialQuery] = useState<string | undefined>(undefined);
  const [pickerInitialTab, setPickerInitialTab] = useState<PlacePickerTab>('places');
  const [serviceDrawerTab, setServiceDrawerTab] = useState<TravelServiceTab | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [infeasibleDialog, setInfeasibleDialog] = useState<{
    message: string;
    feasibility: PlanFeasibilityDto | null;
    tomorrowWindowLabel: string;
    isNextDayOfSelected: boolean;
  } | null>(null);
  const [latePlanDialog, setLatePlanDialog] = useState<VeryLatePlan | null>(null);

  // Time & duration
  const [startDate, setStartDate] = useState(() =>
    draft && isFutureVietnamStartAt(draft.startDate, draft.startTime)
      ? draft.startDate
      : getVietnamTomorrowDateString(),
  );
  const [startTime, setStartTime] = useState(draft?.startTime ?? '08:00');
  const [endTime, setEndTime] = useState(() => {
    if (draft?.endTime && TIME_24H_PATTERN.test(draft.endTime)) {
      return draft.endTime;
    }
    if (draft?.durationHours !== undefined || draft?.durationMinutes !== undefined) {
      const legacyDuration = parseAvailableDuration(
        draft.durationHours ?? '8',
        draft.durationMinutes ?? '0',
      );
      if (legacyDuration.minutes !== null) {
        const shifted = shiftTimeByMinutes(draft.startTime ?? '08:00', legacyDuration.minutes);
        if (shifted) return shifted;
      }
    }
    return '16:00';
  });
  const [openTimePicker, setOpenTimePicker] = useState<'start' | 'end' | null>(null);
  const startTimePickerRef = useRef<HTMLDivElement>(null);
  const endTimePickerRef = useRef<HTMLDivElement>(null);
  const lastValidMinutesRef = useRef<number>(480);
  const timeRange = calculateDurationFromRange(startDate, startTime, endTime);

  useEffect(() => {
    if (timeRange.minutes !== null) {
      lastValidMinutesRef.current = timeRange.minutes;
    }
  }, [timeRange.minutes]);

  // Constraints
  const [searchRadiusKm, setSearchRadiusKm] = useState(draft?.searchRadiusKm ?? 10);
  const [returnToStart, setReturnToStart] = useState(draft?.returnToStart ?? true);
  const [transportMode, setTransportMode] = useState<TransportMode>(
    draft?.transportMode ?? 'Motorbike',
  );
  const [restPreference, setRestPreference] = useState<RestPreference>(
    draft?.restPreference ?? 'Auto',
  );
  const [lunchBreak, setLunchBreak] = useState<boolean>(draft?.lunchBreak ?? false);
  const [budgetVnd, setBudgetVnd] = useState<number | ''>(draft?.budgetVnd ?? '');
  const [optionalOpen, setOptionalOpen] = useState(false);

  // UC-09 can pre-fill a supported transport mode only. Budget belongs to this request and is
  // intentionally not read from the Traveler profile.
  const [preferencesSynced, setPreferencesSynced] = useState(false);
  const transportTouched = useRef(draft?.transportMode !== undefined);

  useEffect(() => {
    if (userId == null) return;
    savePlanDraft(userId, {
      startPoint,
      hotelStartLabel,
      selectedStayPoiId,
      explorationPoi,
      endPoi,
      mandatoryPois,
      startDate,
      startTime,
      endTime,
      searchRadiusKm,
      returnToStart,
      transportMode: transportTouched.current ? transportMode : undefined,
      restPreference,
      budgetVnd,
      lunchBreak,
      ...(multiDayEnabled
        ? {
            dayCount,
            tripTitle,
            lodging,
            tripDayHours,
          }
        : {}),
    });
  }, [
    userId,
    startPoint,
    hotelStartLabel,
    selectedStayPoiId,
    explorationPoi,
    endPoi,
    mandatoryPois,
    startDate,
    startTime,
    endTime,
    searchRadiusKm,
    returnToStart,
    transportMode,
    restPreference,
    budgetVnd,
    lunchBreak,
    multiDayEnabled,
    dayCount,
    tripTitle,
    lodging,
    tripDayHours,
  ]);

  useEffect(() => {
    let active = true;
    void getTravelPreferences()
      .then((result) => {
        if (!active || !result.ok) return;
        const mode = result.data.preferredTransportMode;
        if (mode && mode !== 'PublicTransit' && !transportTouched.current) {
          setTransportMode(mode);
          setPreferencesSynced(true);
        }
      })
      .catch(() => {
        // Preference prefill is optional; scheduling remains usable when it cannot load.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!openTimePicker) return;

    const handlePointerDown = (event: MouseEvent) => {
      const targetNode = event.target as Node;
      const inStart = startTimePickerRef.current?.contains(targetNode) ?? false;
      const inEnd = endTimePickerRef.current?.contains(targetNode) ?? false;
      if (!inStart && !inEnd) {
        setOpenTimePicker(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenTimePicker(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openTimePicker]);

  const applyStartTime = (nextTime: string) => {
    setStartTime(nextTime);
    if (
      TIME_24H_PATTERN.test(nextTime) &&
      TIME_24H_PATTERN.test(endTime) &&
      calculateDurationFromRange(startDate, nextTime, endTime).error !== null
    ) {
      const shiftedEnd = shiftTimeByMinutes(nextTime, lastValidMinutesRef.current);
      if (shiftedEnd) {
        setEndTime(shiftedEnd);
      }
    }
    setValidationErrors((prev) => ({ ...prev, startTime: '', startDate: '', endTime: '' }));
  };

  const applyEndTime = (nextTime: string) => {
    setEndTime(nextTime);
    setValidationErrors((prev) => ({ ...prev, endTime: '' }));
  };

  const applySessionPreset = (nextStart: string, nextEnd: string) => {
    setStartTime(nextStart);
    setEndTime(nextEnd);
    setOpenTimePicker(null);
    setValidationErrors((prev) => ({ ...prev, startTime: '', startDate: '', endTime: '' }));
  };

  const chooseTransportMode = (mode: TransportMode) => {
    transportTouched.current = true;
    setTransportMode(mode);
  };

  const chooseBudget = (value: number | '') => {
    setBudgetVnd(value);
  };

  const handleSelectDayCount = (nextDayCount: TripDayCount) => {
    if (!multiDayEnabled || nextDayCount === dayCount) return;
    const prevDayCount = dayCount;
    setDayCount(nextDayCount);
    setValidationErrors((prev) => {
      const next = { ...prev };
      delete next.startTime;
      delete next.endTime;
      delete next.tripTitle;
      delete next.lodging;
      for (let i = 0; i < 4; i++) delete next[`tripDay_${i}`];
      return next;
    });

    if (nextDayCount >= 2) {
      setTripDayHours((prev) => normalizeTripDayHours(prev, nextDayCount));
      if (prevDayCount === 1 && lodging === null && loadedStayFromLink !== null) {
        setLodging(loadedStayFromLink);
      }
    }

    const nextLimit = MAX_MANDATORY_POIS_PER_DAY * nextDayCount;
    if (poiSelection.mandatoryPois.length > nextLimit) {
      const trimmed = trimMandatoryPoisToLimit(poiSelection, nextLimit);
      setPoiSelection(trimmed.state);
      const removed = poiSelection.mandatoryPois.filter(
        (poi) => !trimmed.state.mandatoryPois.some((kept) => kept.id === poi.id),
      );
      setFeedback({
        tone: 'info',
        source: 'day-limit',
        title: 'Đã điều chỉnh danh sách điểm muốn ghé',
        message: `Đã bỏ: ${removed.map((poi) => poi.name).join(', ')}. Giới hạn tối đa ${nextLimit} điểm cho chuyến ${nextDayCount} ngày.`,
        undo: { dayCount: prevDayCount, removed },
      });
    } else {
      setFeedback((current) => (current?.source === 'day-limit' ? null : current));
    }
  };

  const undoDayLimit = (undo: { dayCount: TripDayCount; removed: SelectablePoi[] }) => {
    setDayCount(undo.dayCount);
    setPoiSelection((prev) => ({
      ...prev,
      mandatoryPois: [
        ...prev.mandatoryPois,
        ...undo.removed.filter((poi) => !prev.mandatoryPois.some((kept) => kept.id === poi.id)),
      ],
    }));
    setFeedback(null);
  };

  const handleChangeTripDayHours = (dayIndex: number, nextEntry: TripDayHoursEntry) => {
    setTripDayHours((prev) => {
      const copy = normalizeTripDayHours(prev, Math.max(dayCount, dayIndex + 1));
      copy[dayIndex] = nextEntry;
      return copy;
    });
    setValidationErrors((prev) => ({
      ...prev,
      [`tripDay_${dayIndex}`]: '',
      ...(dayIndex === 0 ? { startDate: '' } : {}),
    }));
  };

  const handleApplyDay1HoursToAll = () => {
    setTripDayHours((prev) => {
      const day1 = prev[0] ?? DEFAULT_TRIP_DAY_WINDOW;
      return Array.from({ length: dayCount }, () => ({
        startTime: day1.startTime,
        endTime: day1.endTime,
      }));
    });
    setValidationErrors((prev) => {
      const next = { ...prev };
      for (let i = 0; i < 4; i++) delete next[`tripDay_${i}`];
      return next;
    });
  };

  // Idempotency attempt tracking across retries
  const attemptRef = useRef<PendingSchedulingAttempt | null>(null);

  // Submission & Optimization state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { isSubmittingTrip, rateLimitRemainingSeconds, startRateLimitCountdown, submitTrip } =
    useMultiDayTripSubmit({ onSuccessTrip });
  const isFormSubmitting = isSubmitting || isSubmittingTrip;
  const [optimizationPhase, setOptimizationPhase] = useState<string | null>(null);
  const [generatedItinerary, setGeneratedItinerary] = useState<SchedulingResponseDto | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'warning' | 'error' | 'info';
    title?: string;
    message: string;
    /** Set on notices that a later action makes out of date. */
    source?: 'location' | 'day-limit';
    /** Puts back the day count and the places a shorter trip left out. */
    undo?: { dayCount: TripDayCount; removed: SelectablePoi[] };
  } | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const focusField = (fieldId: string) => {
    if (typeof window === 'undefined') return;

    window.requestAnimationFrame(() => {
      const field = document.getElementById(fieldId);
      field?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      field?.focus();
    });
  };

  const locateStartPoint = async () => {
    setIsLocating(true);
    try {
      const location = await getBrowserLocation();
      setHotelStartLabel(null);
      setSelectedStayPoiId(null);
      setStartPoint({ label: 'Vị trí hiện tại', ...location });
      setValidationErrors((prev) => ({ ...prev, startPoint: '' }));
      // The warning of an earlier attempt is no longer true (QA 2026-12-19, F08).
      setFeedback((current) => (current?.source === 'location' ? null : current));
    } catch (error) {
      setFeedback({
        tone: 'warning',
        source: 'location',
        message: error instanceof PlaceSearchError
          ? error.message
          : 'Không lấy được vị trí hiện tại. Hãy chọn một địa điểm.',
      });
    } finally {
      setIsLocating(false);
    }
  };

  const openPicker = (
    target: PickerTarget,
    initialQuery?: string,
    initialTab: PlacePickerTab = 'places',
  ) => {
    setPickerInitialQuery(initialQuery);
    setPickerInitialTab(target === 'start' ? initialTab : 'places');
    setPickerTarget(target);
  };

  const handlePicked = (place: PickedPlace) => {
    const target = pickerTarget;
    setPickerTarget(null);
    setPickerInitialQuery(undefined);
    setPickerInitialTab('places');
    setFeedback(null);
    switch (target) {
      case 'start':
        setStartPoint(place);
        if (place.stayPoiId) {
          setHotelStartLabel(place.label);
          setSelectedStayPoiId(place.stayPoiId);
        } else {
          setHotelStartLabel(null);
          setSelectedStayPoiId(null);
        }
        setValidationErrors((prev) => ({ ...prev, startPoint: '' }));
        break;
      case 'exploration':
      case 'mandatory': {
        const poi = place.poi;
        if (!poi) {
          if (target === 'exploration') {
            setPoiSelection((prev) => ({
              ...prev,
              explorationPoi: prev.explorationPoi ?? place,
            }));
            setValidationErrors((prev) => ({ ...prev, exploration: '' }));
          }
          break;
        }
        if (target === 'exploration') {
          setPoiSelection((prev) => replacePrimaryPoi(prev, poi, maxMandatoryPois));
          setValidationErrors((prev) => ({ ...prev, exploration: '' }));
          break;
        }
        if (
          poiSelection.mandatoryPois.length >= maxMandatoryPois &&
          !poiSelection.mandatoryPois.some((item) => item.id === poi.id)
        ) {
          setFeedback({ tone: 'warning', message: `Tối đa ${maxMandatoryPois} điểm` });
          break;
        }
        setPoiSelection((prev) => addSinglePoi(prev, poi, true, maxMandatoryPois));
        break;
      }
      case 'lodging':
        setLodging(place);
        setValidationErrors((prev) => ({ ...prev, lodging: '' }));
        break;
      case 'end':
        setEndPoi(place);
        setValidationErrors((prev) => ({ ...prev, endPoi: '' }));
        break;
      default:
        break;
    }
  };

  const handleConfirmFavorites = (pickedFavorites: SelectablePoi[]) => {
    const target = pickerTarget;
    setPickerTarget(null);
    setPickerInitialQuery(undefined);
    setPickerInitialTab('places');
    setFeedback(null);
    setPoiSelection((prev) =>
      target === 'exploration'
        ? applyExplorationFavorites(prev, pickedFavorites, maxMandatoryPois)
        : appendMandatoryFavorites(prev, pickedFavorites, maxMandatoryPois),
    );
    if (target === 'exploration') {
      setValidationErrors((prev) => ({ ...prev, exploration: '' }));
    }
  };

  const travelFeasibility =
    isMultiDay || !startPoint || !explorationPoi || !timeRange.minutes
      ? null
      : estimateTravelFeasibility({
          start: startPoint,
          end: returnToStart ? null : endPoi,
          places: [explorationPoi, ...mandatoryPois],
          transportMode,
          availableMinutes: timeRange.minutes,
          multiDayEnabled,
        });

  // A few metres apart is the same place for a trip that starts and ends there (QA 2026-12-18, BUG-18).
  const endsWhereItStarts =
    !returnToStart &&
    startPoint !== null &&
    endPoi !== null &&
    calculateDistanceKm(startPoint.latitude, startPoint.longitude, endPoi.latitude, endPoi.longitude) < 0.3;


  // Review 2 (D9): the radius circle is drawn around the exploration area (or the start).
  const mapboxToken = getMapboxPublicToken();
  const [radiusMapFailed, setRadiusMapFailed] = useState(false);
  const radiusCenterSource = explorationPoi ?? startPoint;
  const radiusCenterLatitude = radiusCenterSource?.latitude;
  const radiusCenterLongitude = radiusCenterSource?.longitude;
  const radiusCenter = useMemo(
    () =>
      radiusCenterLatitude === undefined || radiusCenterLongitude === undefined
        ? null
        : { latitude: radiusCenterLatitude, longitude: radiusCenterLongitude },
    [radiusCenterLatitude, radiusCenterLongitude],
  );

  // Live range check
  const isStartTimeValid = TIME_24H_PATTERN.test(startTime);
  const isEndTimeValid = TIME_24H_PATTERN.test(endTime);

  // Validate form
  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    if (!startPoint) {
      errors.startPoint = 'Vui lòng chọn điểm xuất phát.';
    }

    if (!explorationPoi) {
      errors.exploration = 'Vui lòng chọn khu vực muốn khám phá.';
    }

    if (!returnToStart && !endPoi?.poi) {
      errors.endPoi = 'Chọn điểm kết thúc hoặc bật "Quay về điểm xuất phát".';
    }

    if (!startDate) {
      errors.startDate = 'Vui lòng chọn ngày bắt đầu chuyến đi.';
    } else if (startDate < getVietnamCalendarDate()) {
      errors.startDate = 'Ngày bắt đầu chuyến đi không thể ở trong quá khứ.';
    }

    if (isMultiDay) {
      if (tripTitle.trim().length > MAX_TRIP_TITLE_LENGTH) {
        errors.tripTitle = `Tên chuyến đi tối đa ${MAX_TRIP_TITLE_LENGTH} ký tự.`;
      }
      const activeDays = normalizeTripDayHours(tripDayHours, dayCount);
      activeDays.forEach((day, index) => {
        const result = validateTripDayWindow(day.startTime, day.endTime);
        if (result.error) {
          errors[`tripDay_${index}`] = result.error;
        }
      });
      const day1Start = activeDays[0]?.startTime ?? '08:00';
      if (
        startDate &&
        !errors.startDate &&
        !errors.tripDay_0 &&
        !isFutureVietnamStartAt(startDate, day1Start)
      ) {
        errors.startDate =
          'Thời gian bắt đầu Ngày 1 phải sau thời điểm hiện tại theo giờ Việt Nam (Asia/Ho_Chi_Minh).';
      }
      if (mandatoryPois.length > maxMandatoryPois) {
        errors.mandatoryPois = `Tối đa ${maxMandatoryPois} điểm muốn ghé cho chuyến ${dayCount} ngày.`;
      }
      if (
        lodging?.stayPoiId != null &&
        mandatoryPois.some((poi) => poi.id === lodging.stayPoiId)
      ) {
        errors.lodging = 'Nơi ở không được trùng với địa điểm muốn ghé.';
      }
    } else {
      if (!startTime) {
        errors.startTime = 'Vui lòng chọn giờ bắt đầu.';
      } else if (!isStartTimeValid) {
        errors.startTime = 'Vui lòng nhập giờ hợp lệ theo định dạng HH:mm (VD: 08:00).';
      } else if (startDate && !errors.startDate && !isFutureVietnamStartAt(startDate, startTime)) {
        errors.startDate =
          'Thời gian bắt đầu phải sau thời điểm hiện tại theo giờ Việt Nam (Asia/Ho_Chi_Minh).';
      }

      if (!endTime) {
        errors.endTime = 'Vui lòng chọn giờ kết thúc.';
      } else if (!isEndTimeValid) {
        errors.endTime = 'Nhập giờ kết thúc hợp lệ (HH:mm, VD: 16:00).';
      } else if (isStartTimeValid && timeRange.error) {
        errors.endTime = timeRange.error;
      }
    }

    if (searchRadiusKm < MIN_SEARCH_RADIUS_KM || searchRadiusKm > MAX_SEARCH_RADIUS_KM) {
      errors.searchRadiusKm = `Bán kính tìm kiếm phải từ ${MIN_SEARCH_RADIUS_KM} đến ${MAX_SEARCH_RADIUS_KM} km.`;
    }

    const budgetError = budgetErrorOf(budgetVnd);
    if (budgetError) {
      errors.budgetVnd = budgetError;
      setOptionalOpen(true);
    }

    setValidationErrors(errors);
    const firstError = Object.keys(errors)[0];
    if (firstError) {
      focusField(ERROR_FIELD_IDS[firstError]);
    }
    return Object.keys(errors).length === 0;
  };

  /** The catalogue places on the form (the area when it is one, and every must-see place), for their opening hours. */
  const chosenPoisOf = (area: PickedPlace | null | undefined, mandatory: readonly SelectablePoi[]) =>
    area?.poi ? [area.poi, ...mandatory] : mandatory;

  const computeTomorrowSchedule = (chosenPlaces: readonly SelectablePoi[]) => {
    const todayStr = getVietnamCalendarDate();
    const isNextDayOfSelected = startDate > todayStr;
    const nextDate = addDaysToVietnamDate(isNextDayOfSelected ? startDate : todayStr, 1);
    const duration = timeRange.minutes ?? lastValidMinutesRef.current;
    const { startTime: nextStartTime, endTime: nextEndTime } = tomorrowWindowOf(chosenPlaces, duration);
    return {
      startDate: nextDate,
      startTime: nextStartTime,
      endTime: nextEndTime,
      windowLabel: `${nextStartTime} – ${nextEndTime}`,
      isNextDayOfSelected,
    };
  };

  // Form submit implementation
  const executeSubmit = async (overrides?: {
    startDate?: string;
    startTime?: string;
    endTime?: string;
    poiSelection?: PlanningPoiSelectionState;
    transportMode?: TransportMode;
    budgetVnd?: number;
    /** The traveler has already said yes to a plan that is back late. */
    acceptLate?: boolean;
  }) => {
    setFeedback(null);
    setInfeasibleDialog(null);
    setLatePlanDialog(null);

    if (!overrides && !validate()) {
      setFeedback({
        tone: 'error',
        title: 'Thông tin chưa hợp lệ',
        message: 'Vui lòng kiểm tra lại các trường thông tin có viền đỏ bên dưới.',
      });
      return;
    }

    const effectiveStartDate = overrides?.startDate ?? startDate;
    const effectiveStartTime = overrides?.startTime ?? startTime;
    const effectiveEndTime = overrides?.endTime ?? endTime;
    const effectivePoiSelection = overrides?.poiSelection ?? poiSelection;
    const effectiveExplorationPoi = effectivePoiSelection.explorationPoi;
    const effectiveMandatoryPois = effectivePoiSelection.mandatoryPois;

    if (isMultiDay) {
      if (!startPoint || !effectiveExplorationPoi) return;
      const activeDays = normalizeTripDayHours(tripDayHours, dayCount);
      const tripPayload: CreateTripPayload = {
        title: tripTitle.trim() ? tripTitle.trim().slice(0, MAX_TRIP_TITLE_LENGTH) : null,
        startDate: effectiveStartDate,
        days: activeDays.map((day) => ({
          startTime: day.startTime,
          endTime: day.endTime,
        })),
        timeZoneId: TRIPMATE_TIME_ZONE,
        startLatitude: startPoint.latitude,
        startLongitude: startPoint.longitude,
        startLocationName:
          startPoint.label.trim().slice(0, MAX_START_LOCATION_NAME_LENGTH) || null,
        explorationLatitude: effectiveExplorationPoi.latitude,
        explorationLongitude: effectiveExplorationPoi.longitude,
        searchRadiusKm,
        endPoiId: returnToStart ? null : endPoi?.poi?.id ?? null,
        lodgingPoiId: lodging?.stayPoiId ?? null,
        transportMode,
        budgetVnd: budgetVnd === '' ? null : Number(budgetVnd),
        mandatoryPoiIds: effectiveMandatoryPois.map((poi) => poi.id),
        restPreference,
        allowShorterVisits: false,
        lunchBreak,
      };

      setOptimizationPhase('Đang gửi yêu cầu tạo chuyến nhiều ngày tới TripMate...');
      const tripResult = await submitTrip(tripPayload);
      setOptimizationPhase(null);
      if (tripResult.ok) {
        setFeedback({
          tone: 'success',
          title: 'Tạo chuyến đi thành công!',
          message: `Đã tạo chuyến đi ${tripResult.trip.dayCount} ngày.`,
        });
      } else {
        setFeedback({
          tone: 'error',
          title: tripResult.title,
          message: tripResult.message,
        });
        focusField('scheduling-feedback');
      }
      return;
    }

    const effectiveRange = calculateDurationFromRange(
      effectiveStartDate,
      effectiveStartTime,
      effectiveEndTime,
    );

    if (!startPoint || !effectiveExplorationPoi || effectiveRange.minutes === null) {
      return;
    }

    setIsSubmitting(true);

    // ADR-002 (G3): no scripted progress steps or artificial delay. validate() has just checked that
    // the start is in the future, and nothing waits between it and the POST.
    setOptimizationPhase('Đang gửi yêu cầu tới máy chủ TripMate...');

    // Construct backend payload (validate() guarantees the places are chosen).
    const startAtIso = buildVietnamStartAtIso(effectiveStartDate, effectiveStartTime);
    const payload: CreateSchedulingRequestPayload = {
      startAt: startAtIso,
      timeZoneId: TRIPMATE_TIME_ZONE,
      startLatitude: startPoint.latitude,
      startLongitude: startPoint.longitude,
      explorationLatitude: effectiveExplorationPoi.latitude,
      explorationLongitude: effectiveExplorationPoi.longitude,
      endPoiId: returnToStart ? null : endPoi?.poi?.id ?? null,
      returnToStart,
      availableMinutes: effectiveRange.minutes,
      transportMode: overrides?.transportMode ?? transportMode,
      searchRadiusKm,
      budgetVnd: overrides?.budgetVnd ?? (budgetVnd === '' ? null : Number(budgetVnd)),
      mandatoryPoiIds: effectiveMandatoryPois.map((poi) => poi.id),
      restPreference,
      startLocationName:
        startPoint.label.trim().slice(0, MAX_START_LOCATION_NAME_LENGTH) || null,
      lunchBreak,
    };

    // BUG-01 (QA 2026-12-18): a plan that is hours late is still created, but only after the traveler has agreed.
    const estimate = estimateTravelFeasibility({
      start: startPoint,
      end: returnToStart ? null : endPoi,
      places: [effectiveExplorationPoi, ...effectiveMandatoryPois],
      transportMode: payload.transportMode,
      availableMinutes: payload.availableMinutes,
      multiDayEnabled,
    });
    if (
      !overrides?.acceptLate &&
      effectiveMandatoryPois.length > 0 &&
      mayBeVeryLate(estimate?.transitMinutes ?? 0, effectiveMandatoryPois, payload.availableMinutes)
    ) {
      setOptimizationPhase('Đang kiểm tra thời gian của các điểm đã chọn...');
      const feasibility = await previewSchedulingRequest(payload);
      // Creating would be refused: say why now, with the ways out (QA 2026-12-19, F02).
      const chosenIds = effectiveMandatoryPois.map((poi) => poi.id);
      if (noPlaceCanFit(feasibility, chosenIds)) {
        const tomorrowSpec = computeTomorrowSchedule(chosenPoisOf(effectiveExplorationPoi, effectiveMandatoryPois));
        setInfeasibleDialog({
          message: 'Không điểm nào đã chọn kịp tham quan trong khung giờ này.',
          feasibility,
          tomorrowWindowLabel: tomorrowSpec.windowLabel,
          isNextDayOfSelected: tomorrowSpec.isNextDayOfSelected,
        });
        setIsSubmitting(false);
        setOptimizationPhase(null);
        return;
      }
      const late = veryLatePlanOf(feasibility, payload.availableMinutes, chosenIds);
      if (late) {
        setLatePlanDialog(late);
        setIsSubmitting(false);
        setOptimizationPhase(null);
        return;
      }
      setOptimizationPhase('Đang gửi yêu cầu tới máy chủ TripMate...');
    }

    // Stable idempotency key lifecycle across retries for the same payload
    const fingerprint = JSON.stringify(payload);
    let idempotencyKey: string;
    if (attemptRef.current?.payloadFingerprint === fingerprint) {
      idempotencyKey = attemptRef.current.idempotencyKey;
    } else {
      idempotencyKey = generateIdempotencyKey();
      attemptRef.current = {
        payloadFingerprint: fingerprint,
        idempotencyKey,
      };
    }

    try {
      const result = await createSchedulingRequest(payload, { idempotencyKey });
      setOptimizationPhase('Hoàn tất! Lịch trình đã sẵn sàng.');
      setGeneratedItinerary(result.data);
      // UC-10: the detail page refreshes once the AI sentences are written in the background.
      registerExplanationPending(result.data);

      setFeedback({
        tone: 'success',
        title: 'Tạo lịch trình thành công!',
        message: result.message,
      });

      if (onSuccess) {
        onSuccess(result.data);
      }
    } catch (err: unknown) {
      const apiErr = err as {
        code?: string;
        message?: string;
        status?: number;
        retryAfterSeconds?: number;
      };
      const is422 = apiErr.status === 422 || apiErr.code === 'planning.constraints_infeasible';

      if (is422) {
        const reasonMessage =
          apiErr.message ||
          'Các ràng buộc về ngân sách, giờ mở cửa hoặc khu vực không khả thi.';
        setFeedback({
          tone: 'error',
          title: 'Không thể xếp lịch với các ràng buộc hiện tại',
          message: `Lý do từ hệ thống: ${reasonMessage}`,
        });
        const feasibility = await previewSchedulingRequest(payload);
        const tomorrowSpec = computeTomorrowSchedule(chosenPoisOf(effectiveExplorationPoi, effectiveMandatoryPois));
        setInfeasibleDialog({
          message: reasonMessage,
          feasibility,
          tomorrowWindowLabel: tomorrowSpec.windowLabel,
          isNextDayOfSelected: tomorrowSpec.isNextDayOfSelected,
        });
      } else {
        const isRateLimited = apiErr.status === 429;
        if (isRateLimited && apiErr.retryAfterSeconds) startRateLimitCountdown(apiErr.retryAfterSeconds);
        setFeedback({
          tone: 'error',
          title: isRateLimited ? 'Vui lòng chờ trước khi tạo tiếp' : 'Không thể tạo lịch trình tối ưu',
          message:
            apiErr.message ||
            'Ràng buộc không khả thi hoặc hệ thống đang bận. Vui lòng thử lại sau.',
        });
        focusField('scheduling-feedback');
      }
    } finally {
      setIsSubmitting(false);
      setOptimizationPhase(null);
    }
  };

  const handleDropInfeasiblePois = (dropIds: ReadonlySet<number>) => {
    const nextPoiSelection = dropMandatoryIds(poiSelection, dropIds);
    setPoiSelection(nextPoiSelection);
    setInfeasibleDialog(null);
    if (!nextPoiSelection.explorationPoi) {
      setFeedback({ tone: 'info', message: 'Đã bỏ điểm này. Hãy chọn khu vực khám phá khác.' });
      focusField('exploration-picker');
      return;
    }
    void executeSubmit({ poiSelection: nextPoiSelection });
  };

  const handleDropLatePois = (dropIds: ReadonlySet<number>) => {
    const nextPoiSelection = dropMandatoryIds(poiSelection, dropIds);
    setPoiSelection(nextPoiSelection);
    void executeSubmit({ poiSelection: nextPoiSelection });
  };

  const handleScheduleTomorrow = () => {
    const next = computeTomorrowSchedule(chosenPoisOf(explorationPoi, mandatoryPois));
    setStartDate(next.startDate);
    setStartTime(next.startTime);
    setEndTime(next.endTime);
    setValidationErrors((prev) => ({ ...prev, startDate: '', startTime: '', endTime: '' }));
    setInfeasibleDialog(null);
    void executeSubmit({
      startDate: next.startDate,
      startTime: next.startTime,
      endTime: next.endTime,
    });
  };

  const handleStartEarlier = (option: PlanOptionDto) => {
    const startAt = new Date(option.startAtUtc);
    const nextDate = getVietnamCalendarDate(startAt);
    const nextStart = new Intl.DateTimeFormat('en-GB', {
      timeZone: TRIPMATE_TIME_ZONE,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(startAt);
    const nextEnd = shiftTimeByMinutes(nextStart, option.availableMinutes) ?? endTime;
    setStartDate(nextDate);
    setStartTime(nextStart);
    setEndTime(nextEnd);
    setValidationErrors((prev) => ({ ...prev, startDate: '', startTime: '', endTime: '' }));
    setInfeasibleDialog(null);
    void executeSubmit({ startDate: nextDate, startTime: nextStart, endTime: nextEnd });
  };

  const handleRaiseBudget = (nextBudget: number) => {
    setBudgetVnd(nextBudget);
    setValidationErrors((prev) => ({ ...prev, budgetVnd: '' }));
    setInfeasibleDialog(null);
    void executeSubmit({ budgetVnd: nextBudget });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeSubmit();
  };

  // Time picker helpers rendered via TimeInputField below

  const transportLabel =
    transportMode === 'Walking'
      ? 'Đi bộ'
      : transportMode === 'Car'
        ? 'Ô tô / Taxi'
        : 'Xe máy';
  const restSummaryLabel =
    restPreference === 'Frequent'
      ? 'thong thả'
      : restPreference === 'None'
        ? 'đi nhiều điểm'
        : 'tự động';
  const hasValidBudget = budgetVnd !== '' && budgetErrorOf(budgetVnd) === null;
  const budgetSummaryText =
    hasValidBudget
      ? `Ngân sách ${Number(budgetVnd).toLocaleString('vi-VN')}đ`
      : 'Chưa đặt ngân sách';

  return (
    <div className="mx-auto max-w-7xl">
      {/* Feedback banner */}
      {feedback && (
        <div id="scheduling-feedback" tabIndex={-1} className="mb-6 space-y-3">
          <FeedbackAlert
            tone={feedback.tone}
            title={feedback.title}
          >
            {feedback.message}
            {feedback.undo && (
              <button
                type="button"
                onClick={() => undoDayLimit(feedback.undo!)}
                className="ml-2 font-bold underline underline-offset-2"
              >
                Hoàn tác
              </button>
            )}
          </FeedbackAlert>
        </div>
      )}

      {/* Generated Itinerary Result Banner (Link to UC-11) */}
      {generatedItinerary && (
        <div className="mb-6 rounded-2xl border border-[#DCE2DD] bg-[#E8F0EA]/70 p-5 shadow-xs">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex items-center rounded-md bg-[#174B4A] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                Lịch trình #{generatedItinerary.itineraryId}
              </div>
              <h3 className="mt-1.5 text-base font-black text-[#1C2928] sm:text-lg">
                {generatedItinerary.title}
              </h3>
              <p className="mt-0.5 text-xs text-[#5B6E69] sm:text-sm">
                <strong>{stopCountLabel(generatedItinerary.items)}</strong> • Thời lượng:{' '}
                <strong>{Math.round(generatedItinerary.totalDurationMinutes / 60)} giờ</strong> • Chi phí dự kiến:{' '}
                <strong>{generatedItinerary.totalEstimatedCost.toLocaleString('vi-VN')} VNĐ</strong>
              </p>
            </div>
            <Link
              href={ROUTES.itinerary(generatedItinerary.itineraryId)}
              className="inline-flex items-center justify-center rounded-xl bg-[#174B4A] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#103B39]"
            >
              Xem lịch trình chi tiết
            </Link>
          </div>
        </div>
      )}

      {/* Main Form & Split Planning Studio Layout */}
      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* LEFT COLUMN: Guided Input Cards */}
          <div className="space-y-5 lg:col-span-6">
            {/* Card 1: Route (A -> ★ -> B) */}
            <section className={CARD_CLASS}>
              <div className="mb-4 border-b border-[#DCE2DD]/70 pb-3.5">
                <h2 className="text-base font-bold text-[#1C2928]">
                  1. Hành trình của bạn
                </h2>
                <p className="mt-0.5 text-xs text-[#5B6E69]">
                  Chọn tự do điểm xuất phát và khu vực bạn muốn khám phá
                </p>
              </div>

              <div className="space-y-4">
                {isMultiDay && (
                  <div>
                    <label
                      htmlFor="trip-title"
                      className="mb-1.5 block text-xs font-bold text-[#1C2928] sm:text-sm"
                    >
                      Tên chuyến đi (không bắt buộc)
                    </label>
                    <input
                      id="trip-title"
                      type="text"
                      maxLength={MAX_TRIP_TITLE_LENGTH}
                      disabled={isFormSubmitting}
                      value={tripTitle}
                      onChange={(e) => {
                        setTripTitle(e.target.value);
                        setValidationErrors((prev) => ({ ...prev, tripTitle: '' }));
                      }}
                      placeholder={`VD: Đà Nẵng ${dayCount} ngày`}
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-[#1C2928] transition focus:outline-hidden focus:ring-2 ${
                        validationErrors.tripTitle
                          ? 'border-[#E02D4D] bg-[#FDECEF]/40 focus:border-[#E02D4D] focus:ring-[#E02D4D]/20'
                          : 'border-[#DCE2DD] bg-white focus:border-[#174B4A] focus:ring-[#174B4A]/20'
                      }`}
                    />
                    {validationErrors.tripTitle && (
                      <p className="mt-1 text-xs text-[#E02D4D]">{validationErrors.tripTitle}</p>
                    )}
                  </div>
                )}

                {/* Starting point (A) */}
                <div className="flex items-start gap-3">
                  <div className="flex flex-col items-center pt-0.5" aria-hidden="true">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#174B4A] text-[11px] font-bold text-white">
                      A
                    </span>
                    <div className="mt-1.5 h-20 w-px border-l-2 border-dashed border-[#DCE2DD]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-bold text-[#1C2928] sm:text-sm">Điểm xuất phát</p>
                        {hotelStartLabel && startPoint?.label === hotelStartLabel && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#EECAB7] bg-[#FDF2EC] px-2.5 py-0.5 text-[11px] font-bold text-[#995436]">
                            Đã điền từ khách sạn
                          </span>
                        )}
                        {hotelStartLabel && startPoint?.label === hotelStartLabel && selectedStayPoiId && (
                          <Link
                            href={`/stays/${selectedStayPoiId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#174B4A] hover:underline"
                          >
                            Xem chi tiết
                            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                              open_in_new
                            </span>
                          </Link>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openPicker('start', undefined, 'stays')}
                          disabled={isFormSubmitting}
                          className="inline-flex items-center gap-1 rounded-full border border-[#DCE2DD] bg-white px-2.5 py-1 text-xs font-semibold text-[#5B6E69] transition hover:border-[#174B4A] hover:bg-[#FBF9F4] hover:text-[#174B4A] disabled:opacity-60"
                          title="Mở nhanh danh sách cơ sở lưu trú để chọn làm điểm xuất phát"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            hotel
                          </span>
                          Chọn từ lưu trú
                        </button>
                        <button
                          type="button"
                          onClick={() => void locateStartPoint()}
                          disabled={isLocating || isFormSubmitting}
                          className="inline-flex items-center rounded-full bg-[#E8F0EA] px-3 py-1 text-xs font-bold text-[#174B4A] transition hover:bg-[#174B4A] hover:text-white disabled:opacity-60"
                        >
                          {isLocating ? 'Đang lấy vị trí…' : 'Dùng vị trí hiện tại'}
                        </button>
                      </div>
                    </div>
                    {stayPoiId && stayPoiId === unavailableStayId && !startPoint && (
                      <p
                        role="alert"
                        className="mt-1.5 rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3 py-2 text-xs font-semibold text-[#991B1B]"
                      >
                        Chưa tải được khách sạn. Vui lòng chọn điểm xuất phát.
                      </p>
                    )}
                    <div className="relative mt-1.5">
                      <button
                        id="start-point-picker"
                        type="button"
                        onClick={() => openPicker('start')}
                        disabled={isFormSubmitting}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border py-2.5 pl-3.5 text-left text-sm transition hover:border-[#174B4A] disabled:opacity-60 ${
                          startPoint ? 'pr-11' : 'pr-3.5'
                        } ${
                          validationErrors.startPoint
                            ? 'border-[#E02D4D] bg-[#FDECEF]/40'
                            : hotelStartLabel && startPoint?.label === hotelStartLabel
                              ? 'border-[#B96D4C] bg-[#FDF2EC]'
                              : 'border-[#DCE2DD] bg-[#F7F5EF]/50'
                        }`}
                      >
                        <span
                          className={`truncate ${startPoint ? 'font-semibold text-[#1C2928]' : 'text-[#5B6E69]'}`}
                          data-testid="start-point-label"
                        >
                          {startPoint ? startPoint.label : 'Chưa chọn điểm xuất phát'}
                        </span>
                        <span className="shrink-0 text-xs font-bold text-[#174B4A]">
                          Chọn điểm xuất phát
                        </span>
                      </button>
                      {startPoint && (
                        <ClearPlaceButton
                          label="Bỏ điểm xuất phát"
                          disabled={isFormSubmitting}
                          onClear={() => {
                            setStartPoint(null);
                            setHotelStartLabel(null);
                            setSelectedStayPoiId(null);
                          }}
                        />
                      )}
                    </div>
                    {validationErrors.startPoint && (
                      <p className="mt-1.5 text-xs text-[#E02D4D]">{validationErrors.startPoint}</p>
                    )}
                  </div>
                </div>

                {/* Exploration area (★) — unlocked from the start */}
                <div className="flex items-start gap-3">
                  <div className="flex flex-col items-center pt-0.5" aria-hidden="true">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#B96D4C] text-[11px] font-bold text-white">
                      ★
                    </span>
                    {!returnToStart && (
                      <div className="mt-1.5 h-16 w-px border-l-2 border-dashed border-[#DCE2DD]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <PlaceField
                      id="exploration-picker"
                      label="Khu vực khám phá"
                      value={explorationPoi?.label ?? null}
                      helper="Chọn khu vực hoặc điểm tham quan bạn muốn khám phá xung quanh."
                      disabled={isFormSubmitting}
                      onOpen={() => openPicker('exploration')}
                      onClear={() =>
                        setPoiSelection((prev) =>
                          prev.explorationPoi?.poi
                            ? removeMandatoryPoi(prev, prev.explorationPoi.poi.id)
                            : { ...prev, explorationPoi: null },
                        )
                      }
                      error={validationErrors.exploration}
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[#5B6E69]">Gợi ý nhanh:</span>
                      {EXPLORATION_QUICK_SUGGESTIONS.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          disabled={isFormSubmitting}
                          onClick={() => openPicker('exploration', suggestion)}
                          className="rounded-full border border-[#DCE2DD] bg-white px-2.5 py-1 text-xs font-medium text-[#5B6E69] transition hover:border-[#B96D4C] hover:bg-[#FEF3E2]/40 hover:text-[#995436] disabled:opacity-50"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* End point (B) — only shown when not returning to start */}
                {!returnToStart && (
                  <div className="flex items-start gap-3">
                    <div className="flex flex-col items-center pt-0.5" aria-hidden="true">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#5B6E69] text-[11px] font-bold text-white">
                        B
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <PlaceField
                        id="end-poi-picker"
                        label="Điểm kết thúc"
                        value={endPoi?.label ?? null}
                        helper="Chọn nơi kết thúc chuyến đi."
                        disabled={isFormSubmitting}
                        onOpen={() => openPicker('end')}
                        error={validationErrors.endPoi}
                      />
                      {endsWhereItStarts && (
                        <div
                          role="status"
                          className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D97706]/30 bg-[#FEF3E2] px-3 py-2 text-xs text-[#92400E]"
                        >
                          <span>Điểm kết thúc trùng với điểm xuất phát.</span>
                          <button
                            type="button"
                            onClick={() => {
                              setReturnToStart(true);
                              setEndPoi(null);
                            }}
                            className="font-bold underline underline-offset-2"
                          >
                            Bật &quot;Quay về điểm xuất phát&quot;
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {isMultiDay && (
                  <TripLodgingField
                    lodging={lodging}
                    returnToStart={returnToStart}
                    disabled={isFormSubmitting}
                    error={validationErrors.lodging}
                    onOpenPicker={() => openPicker('lodging')}
                    onClear={() => {
                      setLodging(null);
                      setValidationErrors((prev) => ({ ...prev, lodging: '' }));
                    }}
                  />
                )}
              </div>

              {/* Return to start toggle switch */}
              <div className="mt-4 border-t border-[#DCE2DD]/70 pt-3.5">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <span className="block text-xs font-bold text-[#1C2928] sm:text-sm">
                      Quay về điểm xuất phát khi kết thúc hành trình
                    </span>
                    <span className="block text-[11px] text-[#5B6E69]">
                      Tắt đi nếu bạn muốn kết thúc chuyến đi tại một địa điểm khác
                    </span>
                  </div>
                  <span className="relative inline-flex shrink-0 items-center">
                    <input
                      type="checkbox"
                      checked={returnToStart}
                      onChange={(e) => {
                        setReturnToStart(e.target.checked);
                        setValidationErrors((prev) => ({ ...prev, endPoi: '' }));
                      }}
                      className="peer sr-only"
                    />
                    <span className="h-6 w-11 rounded-full bg-[#DCE2DD] transition-colors peer-checked:bg-[#174B4A] peer-focus-visible:ring-2 peer-focus-visible:ring-[#174B4A]/30" />
                    <span className="pointer-events-none absolute left-1 h-4 w-4 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-5" />
                  </span>
                </label>
              </div>
            </section>

            {/* Card 2: Time & Transport */}
            <section className={CARD_CLASS}>
              <div className="mb-4 border-b border-[#DCE2DD]/70 pb-3.5">
                <h2 className="text-base font-bold text-[#1C2928]">
                  2. Thời gian &amp; Phương tiện
                </h2>
                <p className="mt-0.5 text-xs text-[#5B6E69]">
                  {isMultiDay
                    ? 'Mỗi ngày từ 1 giờ đến 16 giờ, kết thúc trong cùng ngày'
                    : 'Chuyến đi trong một ngày, từ 1 giờ đến 16 giờ'}
                </p>
              </div>

              {multiDayEnabled && (
                <div className="mb-4">
                  <p className="mb-2 text-xs font-bold text-[#1C2928]">Số ngày chuyến đi</p>
                  <div
                    role="group"
                    aria-label="Số ngày chuyến đi"
                    className="grid grid-cols-4 gap-2"
                  >
                    {DAY_COUNT_OPTIONS.map((count) => {
                      const active = dayCount === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          disabled={isFormSubmitting}
                          aria-pressed={active}
                          onClick={() => handleSelectDayCount(count)}
                          className={`rounded-xl border px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${
                            active
                              ? 'border-[#174B4A] bg-[#174B4A] text-white shadow-2xs'
                              : 'border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#174B4A]'
                          }`}
                        >
                          {count} ngày
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="start-date"
                  className="mb-1.5 block text-xs font-bold text-[#1C2928]"
                >
                  Ngày bắt đầu
                </label>
                <input
                  id="start-date"
                  type="date"
                  value={startDate}
                  min={getVietnamCalendarDate()}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {
                      // Native picker trigger is optional across embedded webviews.
                    }
                  }}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setValidationErrors((prev) => ({ ...prev, startDate: '' }));
                  }}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-[#1C2928] transition focus:outline-hidden focus:ring-2 ${
                    validationErrors.startDate
                      ? 'border-[#E02D4D] bg-[#FDECEF]/40 focus:border-[#E02D4D] focus:ring-[#E02D4D]/20'
                      : 'border-[#DCE2DD] bg-white focus:border-[#174B4A] focus:ring-[#174B4A]/20'
                  }`}
                />
                {validationErrors.startDate && (
                  <p className="mt-1 text-xs text-[#E02D4D]">
                    {validationErrors.startDate}
                  </p>
                )}
              </div>

              {isMultiDay ? (
                <TripDayHoursEditor
                  startDate={startDate}
                  dayCount={dayCount}
                  dayHours={tripDayHours}
                  dayErrors={{
                    0: validationErrors.tripDay_0 ?? '',
                    1: validationErrors.tripDay_1 ?? '',
                    2: validationErrors.tripDay_2 ?? '',
                    3: validationErrors.tripDay_3 ?? '',
                  }}
                  disabled={isFormSubmitting}
                  onChangeDay={handleChangeTripDayHours}
                  onApplyDay1ToAll={handleApplyDay1HoursToAll}
                />
              ) : (
                <>
                  {/* Quick Session Presets */}
                  <div className="mt-4">
                    <p className="mb-2 text-xs font-bold text-[#1C2928]">Khung giờ nhanh</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {TIME_SESSION_PRESETS.map((preset) => {
                        const active =
                          startTime === preset.startTime && endTime === preset.endTime;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => applySessionPreset(preset.startTime, preset.endTime)}
                            className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition ${
                              active
                                ? 'border-[#174B4A] bg-[#174B4A] text-white'
                                : 'border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#174B4A]'
                            }`}
                          >
                            <span className="text-xs font-bold">{preset.label}</span>
                            <span
                              className={`mt-0.5 text-[11px] font-medium ${
                                active ? 'text-white/85' : 'text-[#5B6E69]'
                              }`}
                            >
                              {preset.startTime}–{preset.endTime}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Start & End Time Pickers */}
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TimeInputField
                      containerRef={startTimePickerRef}
                      id="start-time"
                      label="Giờ xuất phát"
                      placeholder="08:00"
                      popoverLabel="Bảng chọn giờ"
                      value={startTime}
                      isValid={isStartTimeValid}
                      isOpen={openTimePicker === 'start'}
                      quickTimes={QUICK_DEPARTURE_TIMES}
                      error={validationErrors.startTime}
                      onOpen={() => setOpenTimePicker('start')}
                      onClose={() => setOpenTimePicker(null)}
                      onChange={applyStartTime}
                    />
                    <TimeInputField
                      containerRef={endTimePickerRef}
                      id="end-time"
                      label="Giờ kết thúc"
                      placeholder="16:00"
                      popoverLabel="Bảng chọn giờ kết thúc"
                      value={endTime}
                      isValid={isEndTimeValid}
                      isOpen={openTimePicker === 'end'}
                      quickTimes={QUICK_END_TIMES}
                      error={validationErrors.endTime}
                      onOpen={() => setOpenTimePicker('end')}
                      onClose={() => setOpenTimePicker(null)}
                      onChange={applyEndTime}
                    />
                  </div>
                </>
              )}

              {/* Computed Duration & Lunch Break */}
              <div className="mt-4 border-t border-[#DCE2DD]/60 pt-4">
                {!isMultiDay && (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE2DD]/60 pb-3">
                    <p className="text-xs font-bold text-[#1C2928]">Thời lượng dự kiến</p>
                    {timeRange.error || timeRange.minutes === null ? (
                      <span
                        role="status"
                        className="inline-flex items-center rounded-full bg-[#FDECEF] px-3 py-1 text-xs font-semibold text-[#E02D4D]"
                      >
                        {timeRange.error}
                      </span>
                    ) : (
                      <span className="inline-flex flex-wrap items-center gap-1 rounded-full bg-[#E8F0EA] px-3 py-1 text-xs font-medium text-[#174B4A]">
                        <span>Thời lượng:</span>
                        <strong className="font-bold">{formatTripDurationVi(timeRange.minutes)}</strong>
                        <span>
                          ({startTime} → {endTime}{' '}
                          {timeRange.dayOffset === 0
                            ? '· cùng ngày'
                            : `· sang ngày ${timeRange.endDate}`})
                        </span>
                      </span>
                    )}
                  </div>
                )}

                <div>
                  <label className="flex cursor-pointer items-center justify-between gap-3">
                    <div>
                      <span className="block text-xs font-bold text-[#1C2928]">
                        Nghỉ trưa 45 phút
                      </span>
                      <span className="block text-[11px] text-[#5B6E69]">
                        Tự động chèn khoảng nghỉ trưa 45 phút nếu lịch trình qua buổi trưa
                      </span>
                    </div>
                    <span className="relative inline-flex shrink-0 items-center">
                      <input
                        type="checkbox"
                        checked={lunchBreak}
                        disabled={isFormSubmitting}
                        onChange={(e) => setLunchBreak(e.target.checked)}
                        className="peer sr-only"
                      />
                      <span className="h-6 w-11 rounded-full bg-[#DCE2DD] transition-colors peer-checked:bg-[#174B4A] peer-focus-visible:ring-2 peer-focus-visible:ring-[#174B4A]/30" />
                      <span className="pointer-events-none absolute left-1 h-4 w-4 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-5" />
                    </span>
                  </label>
                </div>
              </div>

              {/* Transport mode (3 supported modes only) */}
              <div className="mt-4 border-t border-[#DCE2DD]/60 pt-4">
                <label className="mb-2 block text-xs font-bold text-[#1C2928]">
                  Phương tiện di chuyển chính
                </label>

                {preferencesSynced && (
                  <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#DCE2DD] bg-[#E8F0EA]/60 px-3 py-2 text-xs text-[#174B4A]">
                    <span>
                      TripMate đã tự động điền phương tiện từ sở thích du lịch đã lưu của bạn.
                    </span>
                    <Link
                      href={ROUTES.account.preferences}
                      className="shrink-0 font-bold text-[#174B4A] underline underline-offset-2 hover:text-[#103B39]"
                    >
                      Tùy chỉnh sở thích
                    </Link>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { id: 'Motorbike' as TransportMode, label: 'Xe máy', desc: 'Linh hoạt (~35 km/h)' },
                    { id: 'Car' as TransportMode, label: 'Ô tô / Taxi', desc: 'Thoải mái (~30 km/h)' },
                    { id: 'Walking' as TransportMode, label: 'Đi bộ', desc: 'Gần trung tâm' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => chooseTransportMode(opt.id)}
                      className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                        transportMode === opt.id
                          ? 'border-[#103B39] bg-[#E8F0EA]/80 text-[#174B4A] ring-2 ring-[#174B4A]/20'
                          : 'border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#5B6E69]'
                      }`}
                    >
                      <span className="text-xs font-bold sm:text-sm">{opt.label}</span>
                      <span className="mt-0.5 text-[11px] text-[#5B6E69]">{opt.desc}</span>
                    </button>
                  ))}
                </div>

                {(transportMode === 'Motorbike' || transportMode === 'Car') && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] px-3.5 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#5B6E69]">
                      <span className="material-symbols-outlined text-[16px] text-[#174B4A]" aria-hidden="true">
                        two_wheeler
                      </span>
                      <span>Chưa có phương tiện tại điểm đến?</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setServiceDrawerTab('Vehicle')}
                      disabled={isFormSubmitting}
                      className="inline-flex items-center gap-1 rounded-full border border-[#C2D6CC] bg-white px-3 py-1 text-xs font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA] disabled:opacity-50"
                    >
                      Xem nhanh dịch vụ thuê xe
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Card 3: Collapsible Optional Preferences */}
            <section className="overflow-hidden rounded-2xl border border-[#DCE2DD] bg-white shadow-[0_4px_20px_-2px_rgba(0,21,42,0.05)]">
              <button
                type="button"
                aria-expanded={optionalOpen}
                onClick={() => setOptionalOpen((prev) => !prev)}
                className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-[#F7F5EF]/50 sm:px-6"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-[#1C2928]">3. Tùy chọn thêm</h2>
                    <span className="rounded-full bg-[#F7F5EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B6E69]">
                      Không bắt buộc
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-[#5B6E69]">
                    {mandatoryPois.length}/{maxMandatoryPois} điểm muốn ghé • Nghỉ {restSummaryLabel} • {budgetSummaryText}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-bold text-[#174B4A]">
                  {optionalOpen ? 'Thu gọn' : 'Mở rộng'}
                </span>
              </button>

              {/* Keep auto-bound or chosen must-see POIs visible even when collapsed */}
              {!optionalOpen && mandatoryPois.length > 0 && (
                <div className="border-t border-[#DCE2DD]/60 px-5 py-3 sm:px-6">
                  <MandatoryPoiChips
                    pois={mandatoryPois}
                    primaryPoiId={explorationPoi?.poi?.id}
                    disabled={isFormSubmitting}
                    onMakePrimary={(poi) =>
                      setPoiSelection((prev) => promotePrimaryPoi(prev, poi))
                    }
                    onRemove={(id) =>
                      setPoiSelection((prev) => removeMandatoryPoi(prev, id))
                    }
                  />
                </div>
              )}

              {optionalOpen && (
                <div className="space-y-5 border-t border-[#DCE2DD]/70 p-5 sm:p-6">
                  {/* Must-see places */}
                  <div>
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-[#1C2928] sm:text-sm">Địa điểm muốn ghé</p>
                      <span className="rounded-full bg-[#F7F5EF] px-2 py-0.5 text-[11px] font-bold text-[#5B6E69]">
                        {mandatoryPois.length} / {maxMandatoryPois}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#5B6E69]">
                      {mandatoryPois.length >= maxMandatoryPois
                        ? `Đã chọn tối đa ${maxMandatoryPois} điểm.`
                        : `Thêm tối đa ${maxMandatoryPois} nơi bạn không muốn bỏ lỡ trong khu vực khám phá.`}
                    </p>
                    {mandatoryPois.length > 0 && (
                      <div className="mt-2.5">
                        <MandatoryPoiChips
                          pois={mandatoryPois}
                          primaryPoiId={explorationPoi?.poi?.id}
                          disabled={isFormSubmitting}
                          onMakePrimary={(poi) =>
                            setPoiSelection((prev) => promotePrimaryPoi(prev, poi))
                          }
                          onRemove={(id) =>
                            setPoiSelection((prev) => removeMandatoryPoi(prev, id))
                          }
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => openPicker('mandatory')}
                      disabled={
                        !(explorationPoi || startPoint) ||
                        isFormSubmitting ||
                        mandatoryPois.length >= maxMandatoryPois
                      }
                      className="mt-2.5 inline-flex items-center rounded-xl border border-dashed border-[#DCE2DD] px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A] hover:text-[#174B4A] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      + Thêm địa điểm muốn ghé
                    </button>
                  </div>

                  {/* Rest preference */}
                  <div className="border-t border-[#DCE2DD]/60 pt-4">
                    <label className="mb-2 block text-xs font-bold text-[#1C2928] sm:text-sm">
                      Nhịp độ nghỉ ngơi
                    </label>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {[
                        { id: 'Auto' as RestPreference, label: 'Tự động', desc: 'Cân đối tham quan & nghỉ' },
                        { id: 'Frequent' as RestPreference, label: 'Thong thả', desc: 'Nhiều chặng dừng cà phê' },
                        { id: 'None' as RestPreference, label: 'Đi nhiều điểm', desc: 'Tối ưu số điểm tham quan' },
                      ].map((pref) => (
                        <button
                          key={pref.id}
                          type="button"
                          onClick={() => setRestPreference(pref.id)}
                          className={`rounded-xl border p-3 text-left transition ${
                            restPreference === pref.id
                              ? 'border-[#174B4A] bg-[#E8F0EA]/70 text-[#174B4A] ring-2 ring-[#174B4A]/20'
                              : 'border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#5B6E69]'
                          }`}
                        >
                          <div className="text-xs font-bold sm:text-sm">{pref.label}</div>
                          <div className="mt-0.5 text-[11px] text-[#5B6E69]">{pref.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Budget input */}
                  <div className="border-t border-[#DCE2DD]/60 pt-4">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="budget-input"
                        className="mb-1.5 block text-xs font-bold text-[#1C2928] sm:text-sm"
                      >
                        {isMultiDay
                          ? 'Ngân sách dự kiến cho cả chuyến (VNĐ/người)'
                          : 'Ngân sách dự kiến (VNĐ/người)'}
                      </label>
                      <span className="text-xs text-[#5B6E69]">Để trống nếu không giới hạn</span>
                    </div>
                    <div className="relative">
                      <input
                        id="budget-input"
                        type="number"
                        min={0}
                        step={50000}
                        value={budgetVnd}
                        onChange={(e) => {
                          const next = e.target.value === '' ? '' : Number(e.target.value);
                          chooseBudget(next);
                          setValidationErrors((prev) => ({ ...prev, budgetVnd: budgetErrorOf(next) ?? '' }));
                        }}
                        placeholder="VD: 500000"
                        className={`w-full rounded-xl border px-3.5 py-2.5 pr-14 text-sm text-[#1C2928] transition focus:outline-hidden focus:ring-2 ${
                          validationErrors.budgetVnd
                            ? 'border-[#E02D4D] bg-[#FDECEF]/40 focus:border-[#E02D4D] focus:ring-[#E02D4D]/20'
                            : 'border-[#DCE2DD] bg-white focus:border-[#174B4A] focus:ring-[#174B4A]/20'
                        }`}
                      />
                      <span className="absolute right-3.5 top-2.5 text-xs font-bold text-[#5B6E69]">
                        VNĐ
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {[
                        { amount: 300000, label: '300.000đ (Tiết kiệm)' },
                        { amount: 800000, label: '800.000đ (Tiêu chuẩn)' },
                        { amount: 2000000, label: '2.000.000đ (Thoải mái)' },
                      ].map((p) => (
                        <button
                          key={p.amount}
                          type="button"
                          onClick={() => {
                            chooseBudget(p.amount);
                            setValidationErrors((prev) => ({ ...prev, budgetVnd: '' }));
                          }}
                          className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                            budgetVnd === p.amount
                              ? 'border-[#174B4A] bg-[#E8F0EA] font-bold text-[#174B4A]'
                              : 'border-[#DCE2DD] bg-white text-[#5B6E69] hover:border-[#174B4A]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                      {budgetVnd !== '' && (
                        <button
                          type="button"
                          onClick={() => {
                            chooseBudget('');
                            setValidationErrors((prev) => ({ ...prev, budgetVnd: '' }));
                          }}
                          className="rounded-full border border-[#DCE2DD] bg-white px-3 py-1 text-xs font-medium text-[#5B6E69] transition hover:border-[#174B4A]"
                        >
                          Không giới hạn
                        </button>
                      )}
                    </div>

                    {validationErrors.budgetVnd && (
                      <p className="mt-1 text-xs text-[#E02D4D]">
                        {validationErrors.budgetVnd}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* RIGHT COLUMN: Sticky Map Preview & Always-Visible Action Card */}
          <aside className="space-y-4 lg:sticky lg:top-24 lg:col-span-6">
            {/* Map & Integrated Radius Slider */}
            <section className="overflow-hidden rounded-2xl border border-[#DCE2DD] bg-white shadow-[0_4px_20px_-2px_rgba(0,21,42,0.05)]">
              <div className="flex items-center justify-between border-b border-[#DCE2DD]/70 px-5 py-3.5">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#1C2928]">Bản đồ khu vực &amp; Bán kính tìm kiếm</h3>
                  <p className="truncate text-xs text-[#5B6E69]">
                    {radiusCenterSource
                      ? `Tâm ★: ${radiusCenterSource.label}`
                      : 'Chọn điểm xuất phát hoặc khu vực để xem bán kính'}
                  </p>
                </div>
                <span className="ml-2 shrink-0 rounded-full bg-[#E8F0EA] px-3 py-1 text-xs font-bold text-[#174B4A]">
                  {searchRadiusKm} km
                </span>
              </div>

              <div className="p-4">
                {mapboxToken && radiusCenter && !radiusMapFailed ? (
                  <div className="overflow-hidden rounded-xl border border-[#DCE2DD]">
                    <LazyRadiusMap
                      token={mapboxToken}
                      center={radiusCenter}
                      radiusKm={searchRadiusKm}
                      onUnavailable={() => setRadiusMapFailed(true)}
                    />
                  </div>
                ) : (
                  <div className="relative flex h-72 flex-col items-center justify-center overflow-hidden rounded-xl border border-[#DCE2DD] bg-[#D8ECF1] p-4 text-center">
                    <MapPlaceholderIllustration />
                    <div className="relative z-10 max-w-xs rounded-2xl border border-[#DCE2DD] bg-white/95 px-4 py-3.5 shadow-xs backdrop-blur-xs">
                      <p className="text-xs font-bold text-[#1C2928]">
                        {!mapboxToken
                          ? 'Bản đồ xem trước không khả dụng (chưa có khóa bản đồ Mapbox)'
                          : !radiusCenter
                            ? 'Chọn điểm xuất phát hoặc khu vực khám phá để kích hoạt bản đồ'
                            : 'Không thể tải bản đồ'}
                      </p>
                      <span className="mt-1 block text-[11px] text-[#5B6E69]">
                        TripMate sẽ tìm kiếm các địa điểm trong bán kính {searchRadiusKm} km
                      </span>
                    </div>
                  </div>
                )}

                {/* Radius Slider directly integrated beneath map */}
                <div className="mt-3 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF]/60 p-3.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="radius-slider"
                      className="text-xs font-bold text-[#1C2928]"
                    >
                      Bán kính tìm kiếm điểm tham quan xung quanh
                    </label>
                    <span className="text-xs font-bold text-[#174B4A]">
                      R = {searchRadiusKm} km
                    </span>
                  </div>
                  <input
                    id="radius-slider"
                    type="range"
                    min={MIN_SEARCH_RADIUS_KM}
                    max={MAX_SEARCH_RADIUS_KM}
                    step={1}
                    value={searchRadiusKm}
                    onChange={(e) => {
                      const newRadius = Number(e.target.value);
                      setSearchRadiusKm(newRadius);
                    }}
                    className="mt-2 h-2 w-full cursor-pointer accent-[#174B4A]"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-[#5B6E69]">
                    <span>{MIN_SEARCH_RADIUS_KM} km (Gần)</span>
                    <span>50 km (Ngoại ô)</span>
                    <span>{MAX_SEARCH_RADIUS_KM} km (Liên tỉnh)</span>
                  </div>
                  {radiusWarning(searchRadiusKm) && (
                    <p role="status" className="mt-2 rounded-lg border border-[#D97706]/30 bg-[#FEF3E2] px-3 py-2 text-xs text-[#92400E]">
                      {radiusWarning(searchRadiusKm)}
                    </p>
                  )}
                  {validationErrors.searchRadiusKm && (
                    <p className="mt-1 text-xs text-[#E02D4D]">
                      {validationErrors.searchRadiusKm}
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* Sticky Compact Summary & Always-Visible CTA */}
            <section className={CARD_CLASS}>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-[#E8F0EA] px-3 py-1 font-bold text-[#174B4A]">
                  {startPoint && explorationPoi
                    ? returnToStart
                      ? `${startPoint.label} ↔ ${explorationPoi.label}`
                      : `${startPoint.label} → ${explorationPoi.label}${endPoi ? ` → ${endPoi.label}` : ''}`
                    : explorationPoi
                      ? `★ ${explorationPoi.label} (chưa chọn điểm đi)`
                      : startPoint
                        ? `A ${startPoint.label} (chưa chọn khu vực)`
                        : 'Chưa chọn hành trình'}
                </span>
                <span className="rounded-full bg-[#F7F5EF] px-2.5 py-1 font-semibold text-[#1C2928]">
                  {isMultiDay
                    ? `${dayCount} ngày (${formatTripDateSpanFromStart(startDate, dayCount) ?? formatDisplayDate(startDate)})`
                    : timeRange.minutes !== null
                      ? `${formatTripDurationVi(timeRange.minutes)} (${formatDisplayDate(startDate)} • ${startTime}–${endTime}${timeRange.dayOffset === 1 ? ' (+1 ngày)' : ''})`
                      : `${formatDisplayDate(startDate)} • Chưa hợp lệ`}
                </span>
                {isMultiDay && lodging && (
                  <span className="rounded-full bg-[#FDF2EC] px-2.5 py-1 font-semibold text-[#995436]">
                    Nơi ở: {lodging.label}
                  </span>
                )}
                <span className="rounded-full bg-[#F7F5EF] px-2.5 py-1 font-semibold text-[#1C2928]">
                  {transportLabel}
                </span>
                <span className="rounded-full bg-[#F7F5EF] px-2.5 py-1 font-semibold text-[#1C2928]">
                  R = {searchRadiusKm} km
                </span>
                {mandatoryPois.length > 0 && (
                  <span className="rounded-full bg-[#F7F5EF] px-2.5 py-1 font-semibold text-[#1C2928]">
                    {mandatoryPois.length}/{maxMandatoryPois} điểm ghé
                  </span>
                )}
                {hasValidBudget && (
                  <span className="rounded-full bg-[#E6F7F0] px-2.5 py-1 font-bold text-[#0E9F6E]">
                    {Number(budgetVnd).toLocaleString('vi-VN')}đ
                  </span>
                )}
              </div>

              {/* Travel Feasibility Gate Warning (Soft Alert) */}
              {travelFeasibility?.isWarning && (
                <div
                  role="alert"
                  className="mt-3.5 rounded-xl border border-[#D97706]/30 bg-[#FEF3E2] p-3 text-xs text-[#92400E]"
                >
                  <p className="font-bold">Lưu ý về thời gian di chuyển</p>
                  <p className="mt-0.5 leading-relaxed">
                    {travelFeasibility.message}
                  </p>
                </div>
              )}

              <div className="mt-4">
                {isFormSubmitting ? (
                  <div className="space-y-2.5 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF]/70 py-4 text-center">
                    <div
                      className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-[#174B4A] border-t-transparent"
                      aria-hidden="true"
                    />
                    <h3 className="text-sm font-bold text-[#1C2928]">
                      Đang tối ưu lịch trình cho bạn...
                    </h3>
                    <p className="text-xs font-medium text-[#174B4A] animate-pulse">
                      {optimizationPhase}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 text-center">
                    <ActionButton
                      type="submit"
                      variant="teal"
                      disabled={rateLimitRemainingSeconds > 0}
                      className="w-full py-3.5 text-sm font-bold shadow-[0_4px_12px_0_rgba(23,75,74,0.24)]"
                    >
                      {rateLimitRemainingSeconds > 0
                        ? `Thử lại sau ${rateLimitRemainingSeconds} giây`
                        : isMultiDay
                          ? `Tạo lịch trình ${dayCount} ngày`
                          : 'Tạo lịch trình tối ưu'}
                    </ActionButton>
                    <p className="text-[11px] text-[#5B6E69]">
                      Tự động sắp xếp thứ tự tham quan, giờ mở cửa và thời gian di chuyển.
                    </p>
                  </div>
                )}
              </div>
            </section>
          </aside>
        </div>
      </form>

      {pickerTarget && (
        <PlacePickerDialog
          title={PICKER_TITLES[pickerTarget]}
          initialQuery={pickerInitialQuery}
          allowAddresses={pickerTarget === 'start'}
          allowStays={pickerTarget === 'start'}
          staysOnly={pickerTarget === 'lodging'}
          stayActionLabel={pickerTarget === 'lodging' ? 'Chọn làm nơi ở' : undefined}
          staySubtitle={
            pickerTarget === 'lodging'
              ? 'Chọn khách sạn hoặc homestay làm nơi ở cho chuyến nhiều ngày.'
              : undefined
          }
          allowFavorites={pickerTarget === 'exploration' || pickerTarget === 'mandatory'}
          isExploration={pickerTarget === 'exploration'}
          primaryPoiId={explorationPoi?.poi?.id}
          hasLockedPrimary={
            pickerTarget === 'exploration' &&
            explorationPoi?.poi != null &&
            poiSelection.searchOriginIds.includes(explorationPoi.poi.id)
          }
          initialFavoriteSelections={
            pickerTarget === 'exploration' ? favoriteOriginPoisOf(poiSelection) : []
          }
          alreadySelectedIds={
            pickerTarget === 'exploration'
              ? poiSelection.searchOriginIds
              : mandatoryPois.map((poi) => poi.id)
          }
          maxSelectableCount={
            pickerTarget === 'exploration'
              ? maxFavoritesForExplorationOf(poiSelection, maxMandatoryPois)
              : remainingSlotsOf(poiSelection, maxMandatoryPois)
          }
          maxTotalCount={maxMandatoryPois}
          initialTab={pickerTarget === 'start' ? pickerInitialTab : 'places'}
          excludeFoodAndDrink={pickerTarget === 'start'}
          excludeAccommodation={pickerTarget === 'mandatory' || pickerTarget === 'exploration'}
          near={
            pickerTarget === 'start'
              ? explorationPoi
              : pickerTarget === 'mandatory' || pickerTarget === 'lodging'
                ? explorationPoi ?? startPoint
                : startPoint
          }
          radiusKm={
            pickerTarget === 'exploration' && startPoint
              ? 100
              : null
          }
          chosenPoiIds={
            pickerTarget === 'exploration' || pickerTarget === 'mandatory'
              ? mandatoryPois.map((poi) => poi.id)
              : undefined
          }
          plannedDays={
            isMultiDay
              ? normalizeTripDayHours(tripDayHours, dayCount)
              : [{ startTime, endTime }]
          }
          onSelect={handlePicked}
          onConfirmFavorites={handleConfirmFavorites}
          onClose={() => {
            setPickerTarget(null);
            setPickerInitialQuery(undefined);
            setPickerInitialTab('places');
          }}
        />
      )}

      {infeasibleDialog && (
        <InfeasibleScheduleDialog
          message={infeasibleDialog.message}
          feasibility={infeasibleDialog.feasibility}
          selectedMandatoryPois={mandatoryPois}
          explorationPoiId={explorationPoi?.poi?.id}
          tomorrowWindowLabel={infeasibleDialog.tomorrowWindowLabel}
          isNextDayOfSelected={infeasibleDialog.isNextDayOfSelected}
          onDropPois={handleDropInfeasiblePois}
          onScheduleTomorrow={handleScheduleTomorrow}
          onStartEarlier={handleStartEarlier}
          onRaiseBudget={handleRaiseBudget}
          onClose={() => {
            setInfeasibleDialog(null);
            focusField('scheduling-feedback');
          }}
        />
      )}

      {latePlanDialog && (
        <LatePlanConfirmDialog
          plan={latePlanDialog}
          endTime={endTime}
          dropOptions={latePlanDialog.dropOptions.map((ids) => ({
            ids,
            names: mandatoryPois.filter((poi) => ids.includes(poi.id)).map((poi) => poi.name),
          }))}
          transportMode={transportMode}
          onCreateAnyway={() => void executeSubmit({ acceptLate: true })}
          onDrop={handleDropLatePois}
          onSwitchToMotorbike={() => {
            chooseTransportMode('Motorbike');
            void executeSubmit({ transportMode: 'Motorbike' });
          }}
          onClose={() => setLatePlanDialog(null)}
        />
      )}

      {serviceDrawerTab && (
        <TravelServicesQuickDrawer
          initialTab={serviceDrawerTab}
          openLinksInNewTab
          contextSummary="Tham khảo nhanh giá và dịch vụ sẵn có — các trang chi tiết sẽ mở ở tab mới để giữ nguyên lịch trình bạn đang nhập."
          onSelectStayAsStart={(stay) => {
            setStartPoint({
              label: stay.name,
              latitude: stay.latitude,
              longitude: stay.longitude,
              stayPoiId: stay.poiId,
            });
            setHotelStartLabel(stay.name);
            setSelectedStayPoiId(stay.poiId);
            setValidationErrors((prev) => ({ ...prev, startPoint: '' }));
          }}
          onClose={() => setServiceDrawerTab(null)}
        />
      )}
    </div>
  );
}

const PICKER_TITLES: Record<PickerTarget, string> = {
  start: 'Chọn điểm xuất phát',
  exploration: 'Chọn khu vực khám phá',
  end: 'Chọn điểm kết thúc',
  mandatory: 'Thêm địa điểm muốn ghé',
  lodging: 'Chọn nơi ở',
};

function MandatoryPoiChips({
  pois,
  primaryPoiId,
  disabled,
  onMakePrimary,
  onRemove,
}: {
  pois: SelectablePoi[];
  primaryPoiId?: number;
  disabled: boolean;
  onMakePrimary?: (poi: SelectablePoi) => void;
  onRemove: (id: number) => void;
}) {
  return (
    <ul className="flex flex-wrap gap-2">
      {pois.map((poi) => {
        const isPrimary = poi.id === primaryPoiId;
        return (
          <li
            key={poi.id}
            className={`inline-flex flex-wrap items-center gap-1.5 rounded-full border py-1 pl-3 pr-1.5 text-xs font-semibold ${
              isPrimary
                ? 'border-[#174B4A]/30 bg-[#E8F0EA] text-[#174B4A]'
                : 'border-[#DCE2DD] bg-[#F7F5EF] text-[#1C2928]'
            }`}
          >
            <span>{poi.name}</span>
            {isPrimary ? (
              <span className="rounded-full bg-[#174B4A]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#174B4A]">
                Điểm khám phá chính
              </span>
            ) : (
              onMakePrimary && (
                <button
                  type="button"
                  onClick={() => onMakePrimary(poi)}
                  disabled={disabled}
                  aria-label={`Đặt ${poi.name} làm điểm chính`}
                  className="rounded-full border border-[#DCE2DD] bg-white px-2 py-0.5 text-[10px] font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  ☆ Đặt làm điểm chính
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => onRemove(poi.id)}
              disabled={disabled}
              aria-label={`Bỏ ${poi.name}`}
              className="flex h-4 w-4 items-center justify-center rounded-full text-xs leading-none hover:bg-black/10"
            >
              <span aria-hidden="true">×</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function MapPlaceholderIllustration() {
  return (
    <svg
      viewBox="0 0 600 320"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80"
    >
      <rect width="600" height="320" fill="#D8ECF1" />
      <path
        d="M0,0 L290,0 C315,40 318,72 308,108 C295,126 320,145 340,154 C362,186 392,235 438,295 L458,320 L0,320 Z"
        fill="#EFECE3"
      />
      <path
        d="M312,112 C332,92 380,74 426,86 C450,94 460,122 434,138 C405,152 358,152 326,142 Z"
        fill="#D5E6DA"
        stroke="#C1D8C8"
        strokeWidth="1.5"
      />
      <path
        d="M278,102 C286,134 292,168 288,208 C284,242 310,275 375,310"
        fill="none"
        stroke="#BBDCE6"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d="M40,92 C140,116 220,148 295,158 C330,164 360,202 412,282"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeOpacity="0.85"
      />
      <circle cx="395" cy="112" r="56" fill="#174B4A" fillOpacity="0.08" stroke="#174B4A" strokeWidth="1.5" strokeDasharray="5 4" />
    </svg>
  );
}

/** Sits on top of the field: a button cannot contain another one. */
function ClearPlaceButton({
  label,
  disabled,
  onClear,
}: {
  label: string;
  disabled: boolean;
  onClear: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClear}
      disabled={disabled}
      aria-label={label}
      className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-base leading-none text-[#5B6E69] transition hover:bg-black/10 hover:text-[#1C2928] disabled:opacity-50"
    >
      <span aria-hidden="true">×</span>
    </button>
  );
}

function PlaceField({
  id,
  label,
  value,
  helper,
  disabled,
  onOpen,
  onClear,
  error,
}: {
  id: string;
  label: string;
  value: string | null;
  helper: string;
  disabled: boolean;
  onOpen: () => void;
  onClear?: () => void;
  error?: string;
}) {
  const clearable = value !== null && onClear !== undefined;
  return (
    <div>
      <p className="text-xs font-bold text-[#1C2928] sm:text-sm">{label}</p>
      <div className="relative mt-1.5">
        <button
          id={id}
          type="button"
          onClick={onOpen}
          disabled={disabled}
          aria-label={`${label}: ${value ?? helper}`}
          className={`flex w-full items-center justify-between gap-3 rounded-xl border py-2.5 pl-3.5 text-left text-sm transition hover:border-[#174B4A] disabled:cursor-not-allowed disabled:bg-[#F7F5EF] ${
            clearable ? 'pr-11' : 'pr-3.5'
          } ${error ? 'border-[#E02D4D] bg-[#FDECEF]/40' : 'border-[#DCE2DD] bg-white'}`}
        >
          <span className={`truncate ${value ? 'font-semibold text-[#1C2928]' : 'text-[#5B6E69]'}`}>
            {value ?? helper}
          </span>
          <span className="shrink-0 text-xs font-bold text-[#174B4A]">
            {value ? 'Đổi' : 'Chọn'}
          </span>
        </button>
        {clearable && (
          <ClearPlaceButton label={`Bỏ ${label.toLowerCase()}`} disabled={disabled} onClear={onClear} />
        )}
      </div>
      {error && <p className="mt-1.5 text-xs text-[#E02D4D]">{error}</p>}
    </div>
  );
}

function TimeInputField({
  containerRef,
  id,
  label,
  placeholder,
  popoverLabel,
  value,
  isValid,
  isOpen,
  quickTimes,
  error,
  onOpen,
  onClose,
  onChange,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
  id: string;
  label: string;
  placeholder: string;
  popoverLabel: string;
  value: string;
  isValid: boolean;
  isOpen: boolean;
  quickTimes: readonly string[];
  error?: string;
  onOpen: () => void;
  onClose: () => void;
  onChange: (nextTime: string) => void;
}) {
  const [selectedHour, selectedMinute] = isValid ? value.split(':') : placeholder.split(':');
  const minuteOptions = MINUTE_STEPS.includes(selectedMinute as (typeof MINUTE_STEPS)[number])
    ? MINUTE_STEPS
    : ([...MINUTE_STEPS, selectedMinute].sort() as string[]);

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="mb-1.5 block text-xs font-bold text-[#1C2928]">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          maxLength={5}
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          onClick={onOpen}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full rounded-xl border px-3.5 py-2.5 pr-9 text-sm text-[#1C2928] transition focus:outline-hidden focus:ring-2 ${
            error
              ? 'border-[#E02D4D] bg-[#FDECEF]/40 focus:border-[#E02D4D] focus:ring-[#E02D4D]/20'
              : isOpen
                ? 'border-[#174B4A] bg-white ring-2 ring-[#174B4A]/20'
                : 'border-[#DCE2DD] bg-white focus:border-[#174B4A] focus:ring-[#174B4A]/20'
          }`}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#5B6E69]"
        >
          {isOpen ? '▴' : '▾'}
        </span>
      </div>

      {isOpen && (
        <div
          role="region"
          aria-label={popoverLabel}
          className="absolute right-0 z-30 mt-2 w-full min-w-[272px] rounded-2xl border border-[#DCE2DD] bg-white p-3.5 shadow-xl"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-bold text-[#1C2928]">Chọn giờ &amp; phút (24h)</span>
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-semibold text-[#5B6E69] hover:text-[#1C2928]"
            >
              Đóng
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="mb-1 block text-[11px] font-medium text-[#5B6E69]">Giờ</span>
              <select
                aria-label="Chọn giờ"
                value={selectedHour}
                onChange={(e) => onChange(`${e.target.value}:${selectedMinute}`)}
                className="w-full rounded-xl border border-[#DCE2DD] bg-white px-2.5 py-2 text-sm font-semibold text-[#1C2928] focus:border-[#174B4A] focus:outline-none"
              >
                {HOURS_24.map((hour) => (
                  <option key={hour} value={hour}>
                    {hour} giờ
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="mb-1 block text-[11px] font-medium text-[#5B6E69]">Phút</span>
              <select
                aria-label="Chọn phút"
                value={selectedMinute}
                onChange={(e) => onChange(`${selectedHour}:${e.target.value}`)}
                className="w-full rounded-xl border border-[#DCE2DD] bg-white px-2.5 py-2 text-sm font-semibold text-[#1C2928] focus:border-[#174B4A] focus:outline-none"
              >
                {minuteOptions.map((minute) => (
                  <option key={minute} value={minute}>
                    {minute} phút
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 border-t border-[#DCE2DD]/60 pt-2.5">
            <span className="mb-1.5 block text-[11px] font-medium text-[#5B6E69]">
              Khung giờ phổ biến
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {quickTimes.map((presetTime) => {
                const active = value === presetTime;
                return (
                  <button
                    key={presetTime}
                    type="button"
                    onClick={() => {
                      onChange(presetTime);
                      onClose();
                    }}
                    className={`rounded-lg border py-1.5 text-center text-xs font-semibold transition ${
                      active
                        ? 'border-[#174B4A] bg-[#174B4A] text-white'
                        : 'border-[#DCE2DD] bg-[#F7F5EF]/60 text-[#1C2928] hover:border-[#174B4A]'
                    }`}
                  >
                    {presetTime}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {error && <p className="mt-1 text-xs text-[#E02D4D]">{error}</p>}
    </div>
  );
}
