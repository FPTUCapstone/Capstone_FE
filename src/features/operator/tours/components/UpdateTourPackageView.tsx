'use client';

import { errorText } from '@/lib/vietnameseText';
import { formatDisplayDate } from '@/lib/displayDate';
import { scrollToFirstError } from '@/lib/scrollUtils';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AddDepartureModal } from './AddDepartureModal';
import { buildBookingListUrl } from '@/features/operator/bookings/routes';
import { isLivePublishedTour, OperatorTourStatusBadge } from './OperatorTourStatusBadge';
import {
  CancellationPolicySelect,
  CategorySelect,
  DestinationCheckboxes,
  PoiSelect,
  TourTransportModeSelect,
  TransportSelect,
} from './TourCataloguePickers';
import {
  DepartureTermsFields,
  getLegWarnings,
  getStopWarnings,
  TourDepositFields,
  TourLegConnector,
  TourLegWarningBanner,
  TourReadinessPanel,
  TourTermsFields,
} from './TourExtraFields';
import { TourMediaManager } from './TourMediaManager';
import { TourPreviewModal } from './TourPreviewModal';
import { ScheduleEmergencyActionModal } from '../emergency/components/ScheduleEmergencyActionModal';
import type { EmergencyTourActionResponse } from '../emergency/types';
import { useTourCatalogues } from './useTourCatalogues';
import { useTourItineraryWarnings } from './useTourItineraryWarnings';
import { resolveScheduleTiming } from '../utils/departureTiming';
import { getCancellationPolicyDisplay } from '../utils/cancellationPolicyLabels';
import { OPERATOR_TOUR_ROUTES, withTourDemoMode } from '../routes';
import {
  createOrResumeDraftVersion,
  discardDraftVersion,
  getOperatorTourById,
  getFirstScheduledDepartureStartAtUtc,
  getSelectableTourPois,
  OperatorTourValidationError,
  saveDraftVersion,
  submitDraftVersion,
  updateTourPackage,
  validateUpdateTourPackage,
} from '../services/operatorTourService';
import {
  OPERATOR_TOUR_MESSAGES,
  type TourDepartureSchedule,
  type TourItineraryActivity,
  type TourItineraryDay,
  type TourItineraryLeg,
  type TourLifecycleStatus,
  type TourMediaItem,
  type TourPackageDto,
  type TourTransportMode,
  type TourValidationErrors,
  type UpdateTourPackagePayload,
} from '../types/tourLifecycle';
import {
  buildResolvedLegKey,
  computeLegTiming,
  findLegForStop,
  getLegTravelMinutes,
  reflowDayActivities,
  suggestNextStartTime,
} from '../utils/itineraryTiming';

interface UpdateTourPackageViewProps {
  initialTour: TourPackageDto;
  isDemo?: boolean;
  initialOpenAddDeparture?: boolean;
}

const START_TIME_OPTIONS = Array.from({ length: 96 }, (_, index) => {
  const hours = Math.floor(index / 4).toString().padStart(2, '0');
  const minutes = ((index % 4) * 15).toString().padStart(2, '0');
  return `${hours}:${minutes}`;
});

function addDaysYmd(ymd: string, days: number): string {
  const base = Date.parse(`${ymd}T00:00:00Z`);
  if (!Number.isFinite(base)) return ymd;
  return new Date(base + days * 86_400_000).toISOString().slice(0, 10);
}

function defaultFutureYmd(daysAhead = 14): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return addDaysYmd(`${pick('year')}-${pick('month')}-${pick('day')}`, daysAhead);
}

function normalizeItineraryDays(days: TourItineraryDay[], durationDays: number): TourItineraryDay[] {
  if (days.length >= durationDays) return days.slice(0, durationDays);
  return [...days, ...Array.from({ length: durationDays - days.length }, (_, index) => {
    const dayNo = days.length + index + 1;
    return { dayNo, title: `Ngày ${dayNo}: Tiếp tục hành trình`, activities: [] };
  })];
}

function clearAddDepartureQuery(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (url.searchParams.get('action') === 'add-departure') {
    url.searchParams.delete('action');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }
}

function formatVersionTimestamp(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return formatDisplayDate(value.slice(0, 10));
  }
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

function formatTourStatusLabel(status: TourLifecycleStatus, publishedAtUtc?: string | null): string {
  switch (status) {
    case 'Draft':
      return 'Bản nháp';
    case 'Pending':
      return 'Chờ duyệt';
    case 'PendingReview':
      return 'Bản nháp chờ duyệt';
    case 'Approved':
      return isLivePublishedTour(status, publishedAtUtc) ? 'Đã công khai' : 'Đã duyệt';
    case 'Published':
      return 'Đã công khai';
    case 'Rejected':
      return 'Bị từ chối';
    case 'Inactive':
    default:
      return 'Ngừng hoạt động';
  }
}

function draftStatusDescription(status: TourLifecycleStatus): string {
  if (status === 'PendingReview') return 'Đang chờ nhân viên kiểm duyệt';
  if (status === 'Rejected') return 'Bản nháp bị từ chối — vui lòng chỉnh sửa và gửi lại';
  return 'Bản nháp đang chỉnh sửa';
}

function historicalScheduleStatusLabel(sch: TourDepartureSchedule, todayYmd: string): string {
  if (sch.isCompleted || sch.status === 'Completed') return 'Đã hoàn thành';
  if (sch.status === 'EmergencyStopped') return 'Đã dừng khẩn cấp';
  if (sch.status === 'Cancelled') return 'Đã hủy';
  if (sch.departureDate === todayYmd) return 'Khởi hành hôm nay';
  if (sch.returnDate >= todayYmd) return 'Đang diễn ra';
  return 'Đã qua ngày khởi hành';
}

interface TourFormSnapshotInput {
  title: string;
  destination: string;
  destinationIds: number[];
  category: string;
  durationDays: number;
  basePrice: number;
  childPrice: number | undefined;
  maxCapacity: number;
  description: string;
  inclusions: string;
  exclusions: string;
  highlights: string;
  travellerRequirements: string;
  transportMode: TourTransportMode | null;
  allowDeposit: boolean;
  depositPercent: number | null;
  balanceDueDaysBeforeDeparture: number | null;
  cancellationPolicy: string;
  itinerary: TourItineraryDay[];
  schedules: TourDepartureSchedule[];
}

function createFormSnapshot(input: TourFormSnapshotInput): string {
  return JSON.stringify(input);
}

export function UpdateTourPackageView({
  initialTour,
  isDemo = false,
  initialOpenAddDeparture = false,
}: UpdateTourPackageViewProps) {
  const router = useRouter();
  const [renderNow] = useState(Date.now);
  const [tour, setTour] = useState<TourPackageDto>(initialTour);
  // A published/approved tour uses a draft version for in-place changes (TM-82 / UC-36),
  // while still supporting direct departure reopening and superseding v(N+1) creation.
  const isApproved = tour.status === 'Approved' || tour.status === 'Published';
  const isInactive = tour.status === 'Inactive';
  const [draft, setDraft] = useState<TourPackageDto | null>(null);
  const [loadingDraft, setLoadingDraft] = useState(isApproved);
  const [draftLoadError, setDraftLoadError] = useState<string | null>(null);
  const editTarget = isApproved ? (draft ?? tour) : tour;
  const isPending = editTarget.status === 'Pending' || editTarget.status === 'PendingReview';
  const isReadOnly = isPending || isInactive;
  const catalogues = useTourCatalogues(isDemo);
  const [destinationIds, setDestinationIds] = useState<number[]>(editTarget.destinationIds ?? []);
  const [highlights, setHighlights] = useState(editTarget.highlights ?? '');
  const [travellerRequirements, setTravellerRequirements] = useState(editTarget.travellerRequirements ?? '');
  const [allowDeposit, setAllowDeposit] = useState(Boolean(editTarget.allowDeposit));
  const [depositPercent, setDepositPercent] = useState<number | null>(editTarget.depositPercent ?? null);
  const [balanceDueDaysBeforeDeparture, setBalanceDueDaysBeforeDeparture] = useState<number | null>(
    editTarget.balanceDueDaysBeforeDeparture ?? null,
  );
  const [timeZoneId] = useState(editTarget.timeZoneId ?? 'Asia/Ho_Chi_Minh');
  const [transportMode, setTransportMode] = useState<TourTransportMode | null>(editTarget.transportMode ?? null);
  const [media, setMedia] = useState<TourMediaItem[]>(tour.media ?? []);

  // Form State initialized from editTarget
  const [title, setTitle] = useState(editTarget.title);
  const [destination, setDestination] = useState(editTarget.destination);
  const [category, setCategory] = useState(editTarget.category || (isDemo ? 'Di sản & Thiên nhiên' : ''));
  const [durationDays, setDurationDays] = useState(editTarget.durationDays);
  const [basePrice, setBasePrice] = useState(editTarget.basePrice);
  const [childPrice, setChildPrice] = useState(editTarget.childPrice);
  const [maxCapacity, setMaxCapacity] = useState(editTarget.maxCapacity);
  const [description, setDescription] = useState(editTarget.description);
  const [inclusions, setInclusions] = useState(editTarget.inclusions || '');
  const [exclusions, setExclusions] = useState(editTarget.exclusions || '');
  const [cancellationPolicy, setCancellationPolicy] = useState(editTarget.cancellationPolicy);

  // Itinerary & Schedules
  const [itinerary, setItinerary] = useState<TourItineraryDay[]>(() =>
    normalizeItineraryDays(JSON.parse(JSON.stringify(editTarget.itinerary || [])), editTarget.durationDays),
  );
  const [schedules, setSchedules] = useState<TourDepartureSchedule[]>(
    JSON.parse(JSON.stringify(editTarget.schedules || []))
  );
  const [addDepartureOpen, setAddDepartureOpen] = useState(Boolean(initialOpenAddDeparture && isApproved));
  const [previewOpen, setPreviewOpen] = useState(false);
  const [emergencySchedule, setEmergencySchedule] = useState<TourDepartureSchedule | null>(null);
  const [autoShiftSubsequentStops, setAutoShiftSubsequentStops] = useState(true);
  const hasUserEditedItineraryRef = useRef(false);
  const autoAppliedLegKeysRef = useRef<Set<string>>(new Set());

  const handleResolvedLegs = React.useCallback((resolvedLegs: TourItineraryLeg[]) => {
    if (isReadOnly || !autoShiftSubsequentStops || !hasUserEditedItineraryRef.current) return;
    const freshResolved = resolvedLegs.filter((leg) => {
      const mins = getLegTravelMinutes(leg);
      if (mins === null || mins <= 0) return false;
      return !autoAppliedLegKeysRef.current.has(buildResolvedLegKey(leg));
    });
    if (freshResolved.length === 0) return;
    for (const leg of freshResolved) {
      autoAppliedLegKeysRef.current.add(buildResolvedLegKey(leg));
    }
    setItinerary((current) => {
      let anyChanged = false;
      const nextDays = current.map((day) => {
        const dayLegs = resolvedLegs.filter((leg) => leg.dayNo === day.dayNo);
        if (dayLegs.length === 0) return day;
        const result = reflowDayActivities(day.activities, {
          startIndex: 0,
          dayNo: day.dayNo,
          legs: dayLegs,
          mode: 'pushOnly',
        });
        if (!result.changed) return day;
        anyChanged = true;
        return { ...day, activities: result.activities };
      });
      return anyChanged ? nextDays : current;
    });
  }, [isReadOnly, autoShiftSubsequentStops]);

  const itineraryWarnings = useTourItineraryWarnings({
    enabled: !isDemo && !isReadOnly,
    initialWarnings: editTarget.warnings ?? [],
    itinerary,
    transportMode,
    timeZoneId,
    firstDepartureStartAtUtc: getFirstScheduledDepartureStartAtUtc(schedules, timeZoneId),
    durationDays,
    onResolvedLegs: handleResolvedLegs,
  });

  // Total confirmed bookings calculation
  const totalSoldSlots = schedules.reduce((acc, s) => acc + (s.reservedCapacity || 0), 0);

  // UI & Validation states
  const [errors, setErrors] = useState<TourValidationErrors>({});
  const revealErrors = (nextErrors: TourValidationErrors) => scrollToFirstError(
    [
      ...Object.keys(nextErrors),
      ...(nextErrors.schedules ? ['tour-schedules-section'] : []),
    ],
    {
      title: 'field-title',
      destination: 'field-destination',
      description: 'field-description',
      inclusions: 'field-inclusions',
      exclusions: 'field-exclusions',
      highlights: 'field-highlights',
      travellerRequirements: 'field-requirements',
      depositPercent: 'field-deposit-percent',
      balanceDueDaysBeforeDeparture: 'field-balance-due-days',
      itinerary: 'tour-itinerary',
      schedules: 'schedule-validation',
      basePrice: 'field-basePrice',
      durationDays: 'field-duration',
      cancellationPolicy: isDemo ? 'field-policy' : 'field-cancellation',
    },
  );
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [draggedActivity, setDraggedActivity] = useState<{ dayIndex: number; activityIndex: number } | null>(null);
  const [validationToast, setValidationToast] = useState<string | null>(null);
  const validationToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activitySequence = useRef(0);
  const scheduleSequence = useRef(0);

  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    createFormSnapshot({
      title: initialTour.title,
      destination: initialTour.destination,
      destinationIds: initialTour.destinationIds ?? [],
      category: initialTour.category || (isDemo ? 'Di sản & Thiên nhiên' : ''),
      durationDays: initialTour.durationDays,
      basePrice: initialTour.basePrice,
      childPrice: initialTour.childPrice,
      maxCapacity: initialTour.maxCapacity,
      description: initialTour.description,
      inclusions: initialTour.inclusions || '',
      exclusions: initialTour.exclusions || '',
      highlights: initialTour.highlights ?? '',
      travellerRequirements: initialTour.travellerRequirements ?? '',
      transportMode: initialTour.transportMode ?? null,
      allowDeposit: Boolean(initialTour.allowDeposit),
      depositPercent: initialTour.depositPercent ?? null,
      balanceDueDaysBeforeDeparture: initialTour.balanceDueDaysBeforeDeparture ?? null,
      cancellationPolicy: initialTour.cancellationPolicy,
      itinerary: normalizeItineraryDays(
        JSON.parse(JSON.stringify(initialTour.itinerary || [])),
        initialTour.durationDays,
      ),
      schedules: initialTour.schedules || [],
    }),
  );

  const currentSnapshot = createFormSnapshot({
    title,
    destination,
    destinationIds,
    category,
    durationDays,
    basePrice,
    childPrice,
    maxCapacity,
    description,
    inclusions,
    exclusions,
    highlights,
    travellerRequirements,
    transportMode,
    allowDeposit,
    depositPercent,
    balanceDueDaysBeforeDeparture,
    cancellationPolicy,
    itinerary,
    schedules,
  });
  const isDirty = currentSnapshot !== savedSnapshot;

  const effectiveCancellationPolicy =
    cancellationPolicy ||
    (!isDemo && catalogues.policies.length === 1 ? String(catalogues.policies[0].id) : '');

  useEffect(() => {
    if (!isDirty || isReadOnly || submitting) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty, isReadOnly, submitting]);

  useEffect(() => () => {
    if (validationToastTimer.current) clearTimeout(validationToastTimer.current);
  }, []);

  // Create-or-resume the draft version on mount for an Approved/Published tour (spec TM-82 §5.1,
  // edge cases 1-2). Seeds every form field from the draft's proposed values once it resolves.
  // `loadingDraft`'s initial value already covers the first run; this effect only needs to flip
  // it back to true if `initialTour.id` ever changes while mounted (a re-fetch, not the mount).
  useEffect(() => {
    if (!isApproved) return;
    let cancelled = false;
    Promise.resolve(createOrResumeDraftVersion(tour.id, tour))
      .then((loaded) => {
        if (cancelled || !loaded) return;
        const loadedCategory = loaded.category || (isDemo ? 'Di sản & Thiên nhiên' : '');
        const loadedTransportMode = loaded.transportMode ?? null;
        const loadedItinerary = normalizeItineraryDays(
          JSON.parse(JSON.stringify(loaded.itinerary || [])),
          loaded.durationDays,
        );
        const loadedSchedules: TourDepartureSchedule[] = JSON.parse(JSON.stringify(loaded.schedules || []));
        setDraft(loaded);
        setDestinationIds(loaded.destinationIds ?? []);
        setHighlights(loaded.highlights ?? '');
        setTravellerRequirements(loaded.travellerRequirements ?? '');
        setAllowDeposit(Boolean(loaded.allowDeposit));
        setDepositPercent(loaded.depositPercent ?? null);
        setBalanceDueDaysBeforeDeparture(loaded.balanceDueDaysBeforeDeparture ?? null);
        setTransportMode(loadedTransportMode);
        setTitle(loaded.title);
        setDestination(loaded.destination);
        setCategory(loadedCategory);
        setDurationDays(loaded.durationDays);
        setBasePrice(loaded.basePrice);
        setChildPrice(loaded.childPrice);
        setMaxCapacity(loaded.maxCapacity);
        setDescription(loaded.description);
        setInclusions(loaded.inclusions || '');
        setExclusions(loaded.exclusions || '');
        setCancellationPolicy(loaded.cancellationPolicy);
        setItinerary(loadedItinerary);
        setSchedules(loadedSchedules);
        setSavedSnapshot(
          createFormSnapshot({
            title: loaded.title,
            destination: loaded.destination,
            destinationIds: loaded.destinationIds ?? [],
            category: loadedCategory,
            durationDays: loaded.durationDays,
            basePrice: loaded.basePrice,
            childPrice: loaded.childPrice,
            maxCapacity: loaded.maxCapacity,
            description: loaded.description,
            inclusions: loaded.inclusions || '',
            exclusions: loaded.exclusions || '',
            highlights: loaded.highlights ?? '',
            travellerRequirements: loaded.travellerRequirements ?? '',
            transportMode: loadedTransportMode,
            allowDeposit: Boolean(loaded.allowDeposit),
            depositPercent: loaded.depositPercent ?? null,
            balanceDueDaysBeforeDeparture: loaded.balanceDueDaysBeforeDeparture ?? null,
            cancellationPolicy: loaded.cancellationPolicy,
            itinerary: loadedItinerary,
            schedules: loadedSchedules,
          }),
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setDraftLoadError(errorText(err, OPERATOR_TOUR_MESSAGES.SYSTEM_FAILURE));
      })
      .finally(() => {
        if (!cancelled) setLoadingDraft(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tour.id identifies the tour; re-running on every identity change would re-fetch needlessly.
  }, [tour.id, isApproved]);

  const showValidationToast = (message: string) => {
    setValidationToast(message);
    if (validationToastTimer.current) clearTimeout(validationToastTimer.current);
    validationToastTimer.current = setTimeout(() => {
      setValidationToast(null);
      validationToastTimer.current = null;
    }, 4500);
  };

  const refreshTourFromServer = async () => {
    if (isDemo) return;
    try {
      const res = await getOperatorTourById(tour.id, { allowDemo: false });
      if (res.status === 'SUCCESS' && res.data) {
        setTour(res.data);
        setMedia(res.data.media ?? []);
      }
    } catch {
      // Readiness refresh is best-effort after media operations.
    }
  };

  // Handlers for Itinerary
  const handleAddActivity = (dayIndex: number) => {
    if (isReadOnly) return;
    hasUserEditedItineraryRef.current = true;
    const updated = itinerary.map((day) => ({ ...day, activities: [...day.activities] }));
    if (!updated[dayIndex]) {
      updated.push({ dayNo: 1, title: 'Ngày 1: Khám phá điểm đến', activities: [] });
      dayIndex = updated.length - 1;
    }
    const newAct: TourItineraryActivity = {
      id: `new-activity-${++activitySequence.current}`,
      time: suggestNextStartTime(updated[dayIndex].activities),
      poiName: isDemo ? 'Điểm tham quan mới' : '',
      stayDurationMinutes: 45,
      transport: isDemo ? 'Đi bộ' : '',
      transportModeToNext: null,
      notes: '',
    };
    updated[dayIndex].activities.push(newAct);
    setItinerary(updated);
  };

  const updateActivityField = (dayIndex: number, actIndex: number, patch: Partial<TourItineraryActivity>) => {
    hasUserEditedItineraryRef.current = true;
    setItinerary((current) =>
      current.map((day, dIdx) => {
        if (dIdx !== dayIndex) return day;
        const updated = day.activities.map((a, aIdx) => (aIdx === actIndex ? { ...a, ...patch } : a));
        const shouldCascade =
          autoShiftSubsequentStops && (patch.time !== undefined || patch.stayDurationMinutes !== undefined);
        return {
          ...day,
          activities: shouldCascade
            ? reflowDayActivities(updated, {
                startIndex: actIndex,
                dayNo: day.dayNo,
                legs: itineraryWarnings.legs,
                mode: 'sync',
              }).activities
            : updated,
        };
      }),
    );
  };

  const resolveDayTiming = (dayIndex: number, fromActIndex = 0) => {
    if (isReadOnly) return;
    hasUserEditedItineraryRef.current = true;
    setItinerary((current) =>
      current.map((day, dIdx) =>
        dIdx === dayIndex
          ? {
              ...day,
              activities: reflowDayActivities(day.activities, {
                startIndex: fromActIndex,
                dayNo: day.dayNo,
                legs: itineraryWarnings.legs,
                mode: 'sync',
              }).activities,
            }
          : day,
      ),
    );
  };

  const handleDurationChange = (nextValue: number) => {
    const nextDuration = Math.max(1, nextValue || 1);
    setDurationDays(nextDuration);
    setItinerary((current) => normalizeItineraryDays(current, nextDuration));
    if (!isApproved) {
      setSchedules((current) =>
        current.map((sch) => ({
          ...sch,
          returnDate: addDaysYmd(sch.departureDate, nextDuration - 1),
        })),
      );
    }
  };

  const handleRemoveActivity = (dayIndex: number, actIndex: number) => {
    if (isReadOnly) return;
    hasUserEditedItineraryRef.current = true;
    const updated = itinerary.map((day) => ({ ...day, activities: [...day.activities] }));
    if (!updated[dayIndex]?.activities[actIndex]) return;
    updated[dayIndex].activities.splice(actIndex, 1);
    if (autoShiftSubsequentStops) {
      updated[dayIndex].activities = reflowDayActivities(updated[dayIndex].activities, {
        startIndex: Math.max(0, actIndex - 1),
        dayNo: updated[dayIndex].dayNo,
        legs: itineraryWarnings.legs,
        mode: 'sync',
      }).activities;
    }
    setItinerary(updated);
  };

  const moveActivity = (fromDayIndex: number, fromIndex: number, toDayIndex: number, toIndex: number) => {
    if (isReadOnly || (fromDayIndex === toDayIndex && fromIndex === toIndex)) return;
    hasUserEditedItineraryRef.current = true;
    const updated = itinerary.map((day) => ({ ...day, activities: [...day.activities] }));
    if (!updated[fromDayIndex]?.activities[fromIndex] || !updated[toDayIndex]) return;
    const [activity] = updated[fromDayIndex].activities.splice(fromIndex, 1);
    if (toIndex < 0 || toIndex >= updated[toDayIndex].activities.length) {
      updated[toDayIndex].activities.push(activity);
    } else {
      updated[toDayIndex].activities.splice(toIndex, 0, activity);
    }
    if (autoShiftSubsequentStops) {
      updated[toDayIndex].activities = reflowDayActivities(updated[toDayIndex].activities, {
        startIndex: 0,
        dayNo: updated[toDayIndex].dayNo,
        legs: itineraryWarnings.legs,
        mode: 'sync',
      }).activities;
      if (fromDayIndex !== toDayIndex) {
        updated[fromDayIndex].activities = reflowDayActivities(updated[fromDayIndex].activities, {
          startIndex: 0,
          dayNo: updated[fromDayIndex].dayNo,
          legs: itineraryWarnings.legs,
          mode: 'sync',
        }).activities;
      }
    }
    setItinerary(updated);
  };

  const handleAddDraftSchedule = () => {
    if (isReadOnly || isApproved) return;
    const lastDep = schedules[schedules.length - 1]?.departureDate;
    const nextDep = lastDep ? addDaysYmd(lastDep, 7) : defaultFutureYmd(14);
    const nextSch: TourDepartureSchedule = {
      id: `new-schedule-${++scheduleSequence.current}`,
      departureDate: nextDep,
      returnDate: addDaysYmd(nextDep, Math.max(0, durationDays - 1)),
      totalCapacity: maxCapacity > 0 ? maxCapacity : 20,
      reservedCapacity: 0,
      minimumCapacity: 1,
      meetingPoint: '',
      status: 'Scheduled',
    };
    setSchedules((current) => [...current, nextSch]);
  };

  const handleRemoveDraftSchedule = (index: number) => {
    if (isReadOnly || isApproved || schedules.length <= 1) return;
    if (schedules[index]?.reservedCapacity > 0) return;
    setSchedules((current) => current.filter((_, idx) => idx !== index));
  };

  function buildPayload(schedulesForSave: TourDepartureSchedule[] = schedules): UpdateTourPackagePayload {
    const selectedDestinationNames = catalogues.destinations
      .filter((option) => destinationIds.includes(option.destinationId))
      .map((option) => option.name);
    return {
      id: tour.id,
      title,
      destination: isDemo ? destination : selectedDestinationNames.join(', ') || destination,
      destinationIds: isDemo ? undefined : destinationIds,
      category,
      durationDays,
      basePrice,
      childPrice,
      maxCapacity: schedulesForSave[0]?.totalCapacity || maxCapacity,
      description,
      inclusions,
      exclusions,
      highlights: isDemo ? undefined : highlights,
      travellerRequirements: isDemo ? undefined : travellerRequirements,
      timeZoneId: isDemo ? undefined : timeZoneId,
      transportMode: isDemo ? undefined : transportMode,
      allowDeposit,
      depositPercent: allowDeposit ? depositPercent : null,
      balanceDueDaysBeforeDeparture: allowDeposit ? balanceDueDaysBeforeDeparture : null,
      cancellationPolicy: effectiveCancellationPolicy,
      itinerary,
      schedules: schedulesForSave,
    };
  }

  /** UC-35 direct-edit save, for a Draft/Rejected tour. */
  const handleSaveDirectEdit = async (andSubmit = false) => {
    if (isReadOnly) return;
    setErrorMessage(null);
    setPendingMessage(null);
    setSuccessMessage(null);

    const payload = buildPayload(schedules);
    const validationErrors = validateUpdateTourPackage(payload, tour);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      revealErrors(validationErrors);
      showValidationToast('Không thể lưu thay đổi. Vui lòng kiểm tra các trường được đánh dấu.');
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const result = await updateTourPackage(payload, { allowDemo: isDemo, currentTour: tour });
      if (result.status === 'SUCCESS' && result.data) {
        setTour(result.data);
        itineraryWarnings.setServerWarnings(result.data.warnings);
        setSavedSnapshot(currentSnapshot);
        setSuccessMessage(result.message || OPERATOR_TOUR_MESSAGES.UPDATE_SUCCESS);
        router.push(
          withTourDemoMode(
            andSubmit ? OPERATOR_TOUR_ROUTES.submit(result.data.id) : OPERATOR_TOUR_ROUTES.list,
            isDemo,
          ),
        );
      } else if (result.status === 'PENDING_BE_INTEGRATION') {
        setPendingMessage(result.message || OPERATOR_TOUR_MESSAGES.PENDING_BE_INTEGRATION);
      } else if (result.status === 'ERROR') {
        setErrorMessage(result.message || OPERATOR_TOUR_MESSAGES.SYSTEM_FAILURE);
      }
    } catch (err) {
      if (err instanceof OperatorTourValidationError) {
        setErrors(err.errors);
        revealErrors(err.errors);
        showValidationToast('Không thể lưu thay đổi. Vui lòng kiểm tra các trường được đánh dấu.');
      } else {
        setErrorMessage(errorText(err, OPERATOR_TOUR_MESSAGES.SYSTEM_FAILURE));
      }
    } finally {
      setSubmitting(false);
    }
  };

  /** BR-103: creates a superseding draft version (v+1) from an Approved/Published tour. */
  const handleCreateNewVersion = async () => {
    if (isReadOnly || !isApproved) return;
    setErrorMessage(null);
    setPendingMessage(null);
    setSuccessMessage(null);

    if (!schedules.some((schedule) =>
      !schedule.isCompleted && schedule.status === 'Scheduled' &&
      schedule.departureDate >= defaultFutureYmd(1))) {
      const departureDate = defaultFutureYmd();
      const template = schedules[0];
      setSchedules((current) => [...current, {
        id: `new-version-schedule-${++scheduleSequence.current}`,
        departureDate,
        returnDate: addDaysYmd(departureDate, Math.max(0, durationDays - 1)),
        totalCapacity: Math.max(1, template?.totalCapacity ?? 20),
        reservedCapacity: 0,
        minimumCapacity: template?.minimumCapacity ?? 1,
        adultPrice: template?.adultPrice ?? basePrice,
        childPrice: template?.childPrice ?? null,
        infantPrice: template?.infantPrice ?? null,
        meetingPoint: template?.meetingPoint ?? '',
        status: 'Scheduled',
      }]);
      setPendingMessage('Lịch khởi hành cũ đã kết thúc. Hệ thống vừa thêm ngày đi mới để bạn kiểm tra; hãy chỉnh lịch rồi bấm lưu lần nữa.');
      scrollToFirstError(['schedules'], { schedules: 'tour-schedules-section' });
      return;
    }

    const activeFutureSchedules = schedules.filter(
      (s) => !s.isCompleted && s.status === 'Scheduled' && s.departureDate >= defaultFutureYmd(1),
    );
    const payload = buildPayload(activeFutureSchedules);
    const validationErrors = validateUpdateTourPackage(payload, tour);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      revealErrors(validationErrors);
      showValidationToast('Không thể lưu thay đổi. Vui lòng kiểm tra các trường được đánh dấu.');
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const result = await updateTourPackage(payload, {
        allowDemo: isDemo,
        currentTour: tour,
        createNewVersion: true,
      });
      if (result.status === 'SUCCESS' && result.data) {
        setTour(result.data);
        itineraryWarnings.setServerWarnings(result.data.warnings);
        setSavedSnapshot(currentSnapshot);
        setSuccessMessage(result.message || OPERATOR_TOUR_MESSAGES.UPDATE_SUCCESS);
        router.push(withTourDemoMode(OPERATOR_TOUR_ROUTES.edit(result.data.id), isDemo));
      } else if (result.status === 'ERROR') {
        setErrorMessage(result.message || OPERATOR_TOUR_MESSAGES.SYSTEM_FAILURE);
      }
    } catch (err) {
      if (err instanceof OperatorTourValidationError) {
        setErrors(err.errors);
        revealErrors(err.errors);
        showValidationToast('Không thể lưu thay đổi. Vui lòng kiểm tra các trường được đánh dấu.');
      } else {
        setErrorMessage(errorText(err, OPERATOR_TOUR_MESSAGES.SYSTEM_FAILURE));
      }
    } finally {
      setSubmitting(false);
    }
  };

  /** TM-82 / UC-36: saves the draft version of an Approved/Published tour (spec §5.1/§5.3). */
  const draftActionInFlight = useRef(false);

  /** Persists the current form into the draft version. Resolves true only when the save succeeded. */
  const persistDraft = async (): Promise<boolean> => {
    if (!draft) return false;
    setErrorMessage(null);
    setPendingMessage(null);
    setSuccessMessage(null);
    const payload = buildPayload(schedules);
    setErrors({});
    try {
      const result = await saveDraftVersion(tour.id, draft.id, payload, tour);
      if (result.status === 'SUCCESS' && result.data) {
        setDraft(result.data);
        itineraryWarnings.setServerWarnings(result.data.warnings);
        setSavedSnapshot(currentSnapshot);
        setSuccessMessage(result.message || OPERATOR_TOUR_MESSAGES.UPDATE_SUCCESS);
        return true;
      }
      if (result.status === 'ERROR') {
        setErrorMessage(result.message || OPERATOR_TOUR_MESSAGES.SYSTEM_FAILURE);
      }
      return false;
    } catch (err) {
      if (err instanceof OperatorTourValidationError) {
        setErrors(err.errors);
        revealErrors(err.errors);
        showValidationToast('Không thể lưu thay đổi. Vui lòng kiểm tra các trường được đánh dấu.');
      } else {
        setErrorMessage(errorText(err, OPERATOR_TOUR_MESSAGES.SYSTEM_FAILURE));
      }
      return false;
    }
  };

  /** TM-82 / UC-36: saves the draft version of an Approved/Published tour (spec §5.1/§5.3). */
  const handleSaveDraft = async () => {
    if (!draft || draftActionInFlight.current) return;
    draftActionInFlight.current = true;
    setSubmitting(true);
    try {
      await persistDraft();
    } finally {
      draftActionInFlight.current = false;
      setSubmitting(false);
    }
  };

  const handleSave = () => (isApproved ? void handleSaveDraft() : void handleSaveDirectEdit(false));

  /**
   * TM-82 / UC-36: submits the draft version directly — never the UC-37 first-time submit page.
   * Unsaved edits are saved into the draft first (TM-82 amendment 1); if that save fails nothing is submitted.
   */
  const handleSubmitDraft = async () => {
    if (!draft || draftActionInFlight.current) return;
    draftActionInFlight.current = true;
    setSubmitting(true);
    try {
      if (isDirty && !(await persistDraft())) return;
      setErrorMessage(null);
      setSuccessMessage(null);
      const result = await submitDraftVersion(tour.id, draft.id, tour);
      if (result.status === 'SUCCESS' && result.data) {
        setDraft(result.data);
        setSuccessMessage(result.message || OPERATOR_TOUR_MESSAGES.SUBMIT_SUCCESS);
      } else if (result.status === 'ERROR') {
        setErrorMessage(result.message || OPERATOR_TOUR_MESSAGES.SYSTEM_FAILURE);
      }
    } catch (err) {
      setErrorMessage(errorText(err, OPERATOR_TOUR_MESSAGES.SYSTEM_FAILURE));
    } finally {
      draftActionInFlight.current = false;
      setSubmitting(false);
    }
  };

  /** TM-82 / UC-36 edge case 4: discards the draft, then creates a fresh one on next open. */
  const handleDiscardDraft = async () => {
    if (!draft) return;
    setSubmitting(true);
    try {
      await discardDraftVersion(tour.id, draft.id);
      router.push(withTourDemoMode(OPERATOR_TOUR_ROUTES.list, isDemo));
    } catch (err) {
      setErrorMessage(errorText(err, OPERATOR_TOUR_MESSAGES.SYSTEM_FAILURE));
      setSubmitting(false);
    }
  };

  const todayYmd = defaultFutureYmd(0);
  const tomorrowYmd = defaultFutureYmd(1);
  const numericTourId = Number(tour.id);
  const canCancelPersistedSchedule = (sch: TourDepartureSchedule) =>
    isApproved &&
    !isDemo &&
    Number.isSafeInteger(numericTourId) &&
    numericTourId > 0 &&
    /^\d+$/.test(sch.id) &&
    sch.status === 'Scheduled' &&
    !sch.isCompleted;
  const upcomingSchedules = schedules.filter((s) => !s.isCompleted && s.status === 'Scheduled' && s.departureDate >= tomorrowYmd);
  const historicalSchedules = schedules.filter((s) => s.isCompleted || s.status !== 'Scheduled' || s.departureDate < tomorrowYmd);

  return (
    <div className="space-y-6 pb-20">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <h1 className="text-xl font-extrabold text-[#1C2928] sm:text-2xl break-words">
              {tour.title}
            </h1>
            <span className="rounded-md bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-700 shrink-0">
              {tour.tourCode}
            </span>
            <OperatorTourStatusBadge status={tour.status} publishedAtUtc={tour.publishedAtUtc} />
            {isApproved && (
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-700 shrink-0">
                Phiên bản {tour.version}
              </span>
            )}
            {isApproved && draft && (
              <OperatorTourStatusBadge status={draft.status} className="border border-dashed" />
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 break-words">
            {isApproved ? 'Chỉnh sửa bản nháp đề xuất cho gói tour đã duyệt.' : 'Chỉnh sửa thông tin gói tour.'}
          </p>
        </div>

        <Link
          href={withTourDemoMode(OPERATOR_TOUR_ROUTES.list, isDemo)}
          className="w-full sm:w-auto text-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shrink-0"
        >
          Quay lại danh sách
        </Link>
      </div>

      {/* Demo Mode Indicator */}
      {isDemo && (
        <div className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-amber-600" aria-hidden="true">
              preview
            </span>
            <span>
              <strong>Bản xem trước DEMO:</strong> Đang xem và chỉnh sửa gói tour mẫu ({tour.tourCode}).
            </span>
          </div>
          <span className="rounded bg-amber-200 px-2 py-0.5 font-bold uppercase text-[10px] text-amber-800">
            CHỈ DÙNG THỬ
          </span>
        </div>
      )}

      {isPending && (
        <div
          role="status"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-bold text-amber-900 shadow-xs"
        >
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-[24px] text-amber-600">lock_clock</span>
            <div>
              <p className="font-extrabold text-sm">{OPERATOR_TOUR_MESSAGES.PENDING_READ_ONLY}</p>
              <p className="mt-0.5 font-normal text-amber-800">
                Gói tour đã được gửi tới Nhân viên kiểm duyệt để xét duyệt. Tất cả các trường thông tin đang ở chế độ chỉ đọc.
              </p>
            </div>
          </div>
        </div>
      )}

      {isInactive && (
        <div
          role="status"
          className="rounded-2xl border border-slate-300 bg-slate-100 p-4 text-xs font-bold text-slate-800 shadow-xs"
        >
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-[24px] text-slate-600">pause_circle</span>
            <div>
              <p className="font-extrabold text-sm">Gói tour đang ở trạng thái Ngừng hoạt động.</p>
              <p className="mt-0.5 font-normal text-slate-600">
                Gói tour này không hiển thị cho du khách và đang ở chế độ chỉ đọc.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Live Bookings Impact Alert for Approved Tours (Screen #42) */}
      {isApproved && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[24px] text-amber-600 shrink-0">
                warning
              </span>
              <div className="leading-relaxed">
                <strong>Gói tour này đang hoạt động và có {totalSoldSlots} chỗ đã xác nhận đặt chỗ.</strong>{' '}
                Gói tour đã duyệt không được sửa trực tiếp. Để mở bán thêm ngày đi mới mà giữ nguyên dữ liệu cũ, hãy dùng nút <strong>Mở bán đợt mới</strong>. Mọi thay đổi được lưu vào <strong>bản nháp riêng</strong> hoặc nhân bản thành <strong>phiên bản nháp mới (v{tour.version + 1})</strong> trước khi xét duyệt lại.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href={buildBookingListUrl({ tourId: tour.id, isDemo })}
                className="rounded-xl border border-teal-300 bg-white px-4 py-2 text-xs font-bold text-[#174B4A] shadow-2xs hover:bg-teal-50 transition"
              >
                Xem khách đăng ký
              </Link>
              <button
                type="button"
                onClick={() => setAddDepartureOpen(true)}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 transition"
              >
                Mở bán đợt mới
              </button>
            </div>
          </div>
        </div>
      )}

      {loadingDraft && (
        <div role="status" className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-600 shadow-xs">
          <span className="material-symbols-outlined animate-spin text-[18px] text-[#174B4A]">progress_activity</span>
          <span>Đang tải bản nháp của gói tour...</span>
        </div>
      )}

      {draftLoadError && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
          <p className="font-bold">Không thể tải bản nháp: {draftLoadError}</p>
        </div>
      )}

      {/* Rejection Notice: for Draft/Rejected tours, from the live tour itself (UC-35);
          for Approved/Published, from the draft version's own rejection (TM-82 §5.3 edge case 7). */}
      {editTarget.status === 'Rejected' && editTarget.rejectionReason && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-900 shadow-xs">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-[24px] text-rose-600 shrink-0">
              error
            </span>
            <div>
              <p className="font-bold">Lý do từ chối từ Nhân viên kiểm duyệt:</p>
              <p className="mt-1 text-rose-800 leading-relaxed">{editTarget.rejectionReason}</p>
              <p className="mt-2 text-[11px] text-rose-700">
                Vui lòng chỉnh sửa các thông tin chưa đạt yêu cầu và gửi lại để được xét duyệt.
              </p>
            </div>
          </div>
        </div>
      )}

      {!isDemo && catalogues.error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800">
          {catalogues.error}
        </div>
      )}

      {!isDemo && (
        <TourReadinessPanel
          blockers={tour.reviewBlockers}
          warnings={itineraryWarnings.warnings}
          checkingWarnings={itineraryWarnings.isChecking}
          warningCheckError={itineraryWarnings.checkError}
          onRetryCheck={itineraryWarnings.retryCheck}
        />
      )}

      {/* Success / Error alerts */}
      {successMessage && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-bold text-emerald-900 shadow-xs">
          {successMessage}
        </div>
      )}
      {pendingMessage && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-bold text-amber-900 shadow-xs">
          {pendingMessage}
        </div>
      )}
      {errorMessage && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-800 shadow-xs">
          {errorMessage}
        </div>
      )}

      {/* 2-Column Responsive Layout (Screen #42) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Main Column (2/3) */}
        <div className="space-y-6 xl:col-span-2">
          {/* Card 1: Editable Fields with Diff Indicator */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#1C2928]">Thông tin có thể chỉnh sửa</h3>
              {isApproved && (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                  Lưu vào bản nháp / v{tour.version + 1}
                </span>
              )}
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="field-title" className="block text-xs font-bold text-[#1C2928]">
                  Tên gói tour <span className="text-rose-500" aria-hidden="true">*</span>
                </label>
                <input
                  id="field-title"
                  type="text"
                  disabled={isReadOnly}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-900 focus:border-[#174B4A] focus:outline-hidden disabled:bg-slate-50 disabled:text-slate-500"
                />
                {errors.title && <p className="mt-1 text-xs text-rose-600 font-semibold">{errors.title}</p>}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label id="label-destination" htmlFor="field-destination" className="block text-xs font-bold text-[#1C2928]">
                    Điểm đến chính <span className="text-rose-500" aria-hidden="true">*</span>
                  </label>
                  {isDemo ? (
                    <input
                      id="field-destination"
                      type="text"
                      disabled={isReadOnly}
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-900 focus:border-[#174B4A] focus:outline-hidden disabled:bg-slate-50"
                    />
                  ) : (
                    <DestinationCheckboxes
                      options={catalogues.destinations}
                      selectedIds={destinationIds}
                      onChange={setDestinationIds}
                      labelId="label-destination"
                      disabled={isReadOnly}
                      hasError={Boolean(errors.destination)}
                    />
                  )}
                  {errors.destination && <p className="mt-1 text-xs text-rose-600 font-semibold">{errors.destination}</p>}
                </div>

                <div>
                  <label htmlFor="field-category" className="block text-xs font-bold text-[#1C2928]">
                    Danh mục tour
                  </label>
                  {isDemo ? (
                    <select
                      id="field-category"
                      disabled={isReadOnly}
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-900 focus:border-[#174B4A] focus:outline-hidden disabled:bg-slate-50"
                    >
                      <option value="Di sản & Thiên nhiên">Di sản & Thiên nhiên</option>
                      <option value="Văn hóa & Ẩm thực">Văn hóa & Ẩm thực</option>
                      <option value="Khám phá biển đảo">Khám phá biển đảo</option>
                      <option value="Nghỉ dưỡng & Sinh thái">Nghỉ dưỡng & Sinh thái</option>
                    </select>
                  ) : (
                    <CategorySelect
                      options={catalogues.categories}
                      value={category}
                      onChange={setCategory}
                      disabled={isReadOnly}
                    />
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="field-description" className="block text-xs font-bold text-[#1C2928]">
                  Mô tả gói tour <span className="text-rose-500" aria-hidden="true">*</span>
                </label>
                <textarea
                  id="field-description"
                  rows={4}
                  disabled={isReadOnly}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-900 focus:border-[#174B4A] focus:outline-hidden disabled:bg-slate-50"
                />
                {errors.description && <p className="mt-1 text-xs text-rose-600 font-semibold">{errors.description}</p>}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="field-inclusions" className="block text-xs font-bold text-[#1C2928]">
                    Dịch vụ bao gồm
                  </label>
                  <textarea
                    id="field-inclusions"
                    rows={3}
                    disabled={isReadOnly}
                    value={inclusions}
                    onChange={(e) => setInclusions(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-900 focus:border-[#174B4A] focus:outline-hidden disabled:bg-slate-50"
                  />
                  {errors.inclusions && <p className="mt-1 text-xs text-rose-600 font-semibold">{errors.inclusions}</p>}
                </div>

                <div>
                  <label htmlFor="field-exclusions" className="block text-xs font-bold text-[#1C2928]">
                    Dịch vụ không bao gồm
                  </label>
                  <textarea
                    id="field-exclusions"
                    rows={3}
                    disabled={isReadOnly}
                    value={exclusions}
                    onChange={(e) => setExclusions(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-900 focus:border-[#174B4A] focus:outline-hidden disabled:bg-slate-50"
                  />
                  {errors.exclusions && <p className="mt-1 text-xs text-rose-600 font-semibold">{errors.exclusions}</p>}
                </div>
              </div>

              <div>
                <label htmlFor={isDemo ? 'field-policy' : 'field-cancellation'} className="block text-xs font-bold text-[#1C2928]">
                  Chính sách hủy tour <span className="text-rose-500" aria-hidden="true">*</span>
                </label>
                {isDemo ? (
                  <input
                    id="field-policy"
                    type="text"
                    disabled={isReadOnly}
                    value={cancellationPolicy}
                    onChange={(e) => setCancellationPolicy(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-900 focus:border-[#174B4A] focus:outline-hidden disabled:bg-slate-50"
                  />
                ) : (
                  <CancellationPolicySelect
                    options={catalogues.policies}
                    value={effectiveCancellationPolicy}
                    onChange={setCancellationPolicy}
                    disabled={isReadOnly}
                    hasError={Boolean(errors.cancellationPolicy)}
                  />
                )}
                {errors.cancellationPolicy && (
                  <p className="mt-1 text-xs text-rose-600 font-semibold">{errors.cancellationPolicy}</p>
                )}
              </div>

              <TourDepositFields
                allowDeposit={allowDeposit}
                depositPercent={depositPercent}
                balanceDueDaysBeforeDeparture={balanceDueDaysBeforeDeparture}
                basePrice={basePrice}
                disabled={isReadOnly || isApproved}
                disabledNotice={
                  isApproved
                    ? 'Cài đặt đặt cọc giữ nguyên từ phiên bản đang hoạt động và không thể chỉnh sửa trong bản nháp đề xuất. Nếu cần thay đổi, hãy tạo phiên bản mới (Lưu thành bản nháp mới).'
                    : undefined
                }
                depositPercentError={errors.depositPercent}
                balanceDueDaysError={errors.balanceDueDaysBeforeDeparture}
                onChange={(patch) => {
                  if (patch.allowDeposit !== undefined) setAllowDeposit(patch.allowDeposit);
                  if (patch.depositPercent !== undefined) setDepositPercent(patch.depositPercent);
                  if (patch.balanceDueDaysBeforeDeparture !== undefined) {
                    setBalanceDueDaysBeforeDeparture(patch.balanceDueDaysBeforeDeparture);
                  }
                }}
              />
            </div>
          </section>

          {/* Card 2: Itinerary Changes comparison table (Screen #42) */}
          <section id="tour-itinerary" tabIndex={-1} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1C2928]">Lịch trình & Điểm dừng <span className="text-rose-500" aria-hidden="true">*</span></h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Xem và điều chỉnh các điểm dừng trong chương trình tour.
                </p>
              </div>
              {!isReadOnly && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition">
                  <input
                    type="checkbox"
                    checked={autoShiftSubsequentStops}
                    onChange={(event) => setAutoShiftSubsequentStops(event.target.checked)}
                    className="h-3.5 w-3.5 accent-[#174B4A]"
                  />
                  <span>Tự động khớp giờ điểm sau (gồm di chuyển)</span>
                </label>
              )}
            </div>

            {!isDemo && (
              <div className="mt-4 flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <label htmlFor="update-tour-transport-mode" className="block text-xs font-bold text-[#1C2928]">
                    Phương tiện di chuyển chính của tour
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Hệ thống dùng phương tiện này để kiểm tra thời gian di chuyển giữa các điểm cùng ngày (trừ khi chặng có chọn riêng).
                  </p>
                </div>
                <div className="sm:w-64">
                  <TourTransportModeSelect
                    id="update-tour-transport-mode"
                    ariaLabel="Phương tiện di chuyển chính của tour"
                    placeholderLabel="Chưa chọn phương tiện"
                    value={transportMode}
                    disabled={isReadOnly}
                    onChange={(nextMode) => {
                      hasUserEditedItineraryRef.current = true;
                      setTransportMode(nextMode);
                    }}
                  />
                </div>
              </div>
            )}

            <div className="mt-4 space-y-4">
              {errors.itinerary && (
                <div id="itinerary-validation" tabIndex={-1} role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 outline-none">
                  {errors.itinerary}
                </div>
              )}
              {itinerary.map((day, dIdx) => {
                const dayNeedsSync = day.activities.some((act, idx) => {
                  if (idx >= day.activities.length - 1) return false;
                  const timing = computeLegTiming(
                    act,
                    day.activities[idx + 1],
                    findLegForStop(itineraryWarnings.legs, day.dayNo, idx + 1),
                  );
                  return timing.overlapMinutes > 0 || timing.travelShortfallMinutes > 0 || timing.idleGapMinutes > 0;
                });
                return (
                <div
                  key={day.dayNo}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => {
                    if (draggedActivity) moveActivity(draggedActivity.dayIndex, draggedActivity.activityIndex, dIdx, -1);
                    setDraggedActivity(null);
                  }}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-bold text-slate-800">Ngày {day.dayNo}</p>
                    <div className="flex flex-wrap items-center gap-3">
                      {!isReadOnly && dayNeedsSync && (
                        <button
                          type="button"
                          onClick={() => resolveDayTiming(dIdx, 0)}
                          className="rounded-lg border border-[#174B4A]/30 bg-white px-2.5 py-1 text-[11px] font-bold text-[#174B4A] hover:bg-[#174B4A]/5 transition"
                        >
                          Khớp lại giờ ngày {day.dayNo}
                        </button>
                      )}
                      {!isReadOnly && <button type="button" onClick={() => handleAddActivity(dIdx)} className="inline-flex items-center gap-1 text-xs font-bold text-[#174B4A] hover:underline"><span className="material-symbols-outlined text-[17px]" aria-hidden="true">add_circle</span>Thêm điểm dừng</button>}
                    </div>
                  </div>
                  <div className="mt-3 space-y-3">
                    {day.activities.map((act, aIdx) => {
                      const stopWarnings = getStopWarnings(itineraryWarnings.warnings, day.dayNo, aIdx + 1);
                      const legWarnings = getLegWarnings(itineraryWarnings.warnings, day.dayNo, aIdx + 1);
                      const isLastInDay = aIdx === day.activities.length - 1;
                      const outgoingLeg = !isLastInDay ? findLegForStop(itineraryWarnings.legs, day.dayNo, aIdx + 1) : undefined;
                      return (
                        <React.Fragment key={act.id}>
                          <div id={`stop-day-${day.dayNo}-seq-${aIdx + 1}`} tabIndex={-1} draggable={!isReadOnly} onDragStart={() => setDraggedActivity({ dayIndex: dIdx, activityIndex: aIdx })} onDragEnd={() => setDraggedActivity(null)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
                            event.stopPropagation();
                            if (draggedActivity) moveActivity(draggedActivity.dayIndex, draggedActivity.activityIndex, dIdx, aIdx);
                            setDraggedActivity(null);
                          }} className={`rounded-xl border border-slate-200 bg-white p-3 outline-none transition ${draggedActivity?.dayIndex === dIdx && draggedActivity.activityIndex === aIdx ? 'opacity-40' : ''}`}>
                            <div className="mb-3 flex items-center justify-between">
                              <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                                {!isReadOnly && <span className="material-symbols-outlined cursor-grab text-[19px] text-slate-400" title="Kéo để đổi thứ tự">drag_indicator</span>}
                                <span>Điểm dừng {aIdx + 1}</span>
                                {!isReadOnly && <span className="inline-flex gap-1">
                                  <button type="button" disabled={aIdx === 0} aria-label="Di chuyển lên" onClick={() => moveActivity(dIdx, aIdx, dIdx, aIdx - 1)} className="grid h-11 w-11 place-items-center rounded text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-25">↑</button>
                                  <button type="button" disabled={isLastInDay} aria-label="Di chuyển xuống" onClick={() => moveActivity(dIdx, aIdx, dIdx, aIdx + 1)} className="grid h-11 w-11 place-items-center rounded text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-25">↓</button>
                                </span>}
                              </div>
                              {!isReadOnly && <button type="button" aria-label={`Xóa điểm dừng ${aIdx + 1}`} onClick={() => handleRemoveActivity(dIdx, aIdx)} className="grid h-8 w-8 place-items-center rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700"><span className="material-symbols-outlined text-[19px]">delete</span></button>}
                            </div>
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                              <div className="md:col-span-5"><label className="block text-[11px] font-semibold text-slate-600">Điểm dừng <span className="text-rose-500" aria-hidden="true">*</span></label><div className="mt-1">{isReadOnly ? <p className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-700">{act.poiName}</p> : isDemo ? <input type="text" value={act.poiName} onChange={(e) => updateActivityField(dIdx, aIdx, { poiName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs" /> : <PoiSelect options={catalogues.pois} value={act.poiId} currentName={act.poiName} onSearch={!isDemo ? getSelectableTourPois : undefined} onChange={(poi) => updateActivityField(dIdx, aIdx, { poiId: poi?.id, poiName: poi?.name ?? '' })} />}</div></div>
                              <div className="md:col-span-2"><label className="block text-[11px] font-semibold text-slate-600">Giờ bắt đầu <span className="text-rose-500" aria-hidden="true">*</span></label>{isReadOnly ? <p className="mt-1 flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700">{act.time}</p> : <select aria-label={`Giờ bắt đầu điểm dừng ${aIdx + 1}`} value={act.time} onChange={(event) => updateActivityField(dIdx, aIdx, { time: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-2.5 text-xs">{!START_TIME_OPTIONS.includes(act.time) && <option value={act.time}>{act.time}</option>}{START_TIME_OPTIONS.map((time) => <option key={time} value={time}>{time}</option>)}</select>}</div>
                              <div className="md:col-span-2"><label className="block text-[11px] font-semibold text-slate-600">Lưu lại (phút) <span className="text-rose-500" aria-hidden="true">*</span></label>{isReadOnly ? <p className="mt-1 flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700">{act.stayDurationMinutes} phút</p> : <input aria-label={`Thời lượng điểm dừng ${aIdx + 1}`} type="number" min="1" value={act.stayDurationMinutes} onChange={(event) => updateActivityField(dIdx, aIdx, { stayDurationMinutes: Number(event.target.value) })} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-2.5 text-xs" />}</div>
                              <div className="md:col-span-3">
                                {isDemo ? (
                                  <>
                                    <label className="block text-[11px] font-semibold text-slate-600">Phương tiện <span className="text-rose-500" aria-hidden="true">*</span></label>
                                    <div className="mt-1">{isReadOnly ? <p className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-700">{act.transport}</p> : <TransportSelect value={act.transport} onChange={(value) => updateActivityField(dIdx, aIdx, { transport: value })} />}</div>
                                  </>
                                ) : isLastInDay ? (
                                  <>
                                    <span className="block text-[11px] font-semibold text-slate-600">Chặng kế tiếp</span>
                                    <p className="mt-1 flex h-10 items-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-2.5 text-[11px] text-slate-500">Điểm dừng cuối trong ngày</p>
                                  </>
                                ) : (
                                  <>
                                    <label className="block text-[11px] font-semibold text-slate-600">Phương tiện tới điểm sau</label>
                                    <div className="mt-1">
                                      <TourTransportModeSelect
                                        ariaLabel={`Phương tiện chặng tiếp theo điểm dừng ${aIdx + 1}`}
                                        placeholderLabel="Theo phương tiện chung của tour"
                                        disabled={isReadOnly}
                                        value={act.transportModeToNext ?? null}
                                        onChange={(value) => updateActivityField(dIdx, aIdx, { transportModeToNext: value })}
                                      />
                                    </div>
                                  </>
                                )}
                              </div>
                              {!isReadOnly && (
                                <div className="md:col-span-12">
                                  <input
                                    type="text"
                                    aria-label={`Ghi chú điểm dừng ${aIdx + 1}`}
                                    value={act.notes ?? ''}
                                    onChange={(e) => updateActivityField(dIdx, aIdx, { notes: e.target.value })}
                                    placeholder="Mô tả hoạt động hoặc ghi chú thêm (tùy chọn)"
                                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 placeholder:text-slate-400"
                                  />
                                </div>
                              )}
                            </div>
                            {stopWarnings.length > 0 && (
                              <div className="mt-3">
                                <TourLegWarningBanner warnings={stopWarnings} />
                              </div>
                            )}
                          </div>
                          {!isLastInDay && (
                            <div className="pl-3 sm:pl-6">
                              <TourLegConnector
                                current={act}
                                next={day.activities[aIdx + 1]}
                                currentIndex={aIdx}
                                leg={outgoingLeg}
                                isChecking={itineraryWarnings.isChecking}
                                isDemo={isDemo}
                                readOnly={isReadOnly}
                                onSyncFromHere={() => resolveDayTiming(dIdx, aIdx)}
                              />
                            </div>
                          )}
                          {legWarnings.length > 0 && (
                            <div className="pl-3 sm:pl-6">
                              <TourLegWarningBanner
                                anchorId={`leg-day-${day.dayNo}-seq-${aIdx + 1}`}
                                warnings={legWarnings}
                              />
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Sidebar Column (1/3) */}
        <div className="space-y-6">
          {/* Card: Departure Schedules with Sold Slots (BR-61) */}
          <section id="tour-schedules-section" tabIndex={-1} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#1C2928]">
                Lịch khởi hành & Chỗ đã bán <span className="text-rose-500" aria-hidden="true">*</span>
              </h3>
              {isApproved ? (
                <button
                  type="button"
                  onClick={() => setAddDepartureOpen(true)}
                  className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800 transition"
                >
                  + Mở bán đợt mới
                </button>
              ) : !isReadOnly ? (
                <button
                  type="button"
                  onClick={handleAddDraftSchedule}
                  className="text-xs font-bold text-[#174B4A] hover:underline"
                >
                  + Thêm ngày đi
                </button>
              ) : null}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Sức chứa không được giảm xuống dưới số chỗ đã bán.
            </p>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label htmlFor="field-basePrice" className="block text-[11px] font-semibold text-slate-600">Giá người lớn (VNĐ) <span className="text-rose-500" aria-hidden="true">*</span></label><input id="field-basePrice" type="number" disabled={isReadOnly} value={basePrice} onChange={(e) => setBasePrice(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-2.5 text-xs font-mono text-slate-900 disabled:bg-slate-50" />{errors.basePrice && <p className="mt-1 text-xs font-semibold text-rose-600">{errors.basePrice}</p>}</div>
              <p className="text-xs text-slate-600 sm:col-span-2">Giá trẻ em và sức chứa được lưu riêng cho từng lịch khởi hành. Hãy chỉnh trong từng lịch ở bên dưới.</p>
              <div><label htmlFor="field-duration" className="block text-[11px] font-semibold text-slate-600">Thời lượng (ngày) <span className="text-rose-500" aria-hidden="true">*</span></label><input id="field-duration" type="number" min="1" disabled={isReadOnly} value={durationDays} onChange={(e) => handleDurationChange(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900 disabled:bg-slate-50" />{errors.durationDays && <p className="mt-1 text-xs font-semibold text-rose-600">{errors.durationDays}</p>}</div>
            </div>

            {errors.schedules && (
              <p id="schedule-validation" tabIndex={-1} role="alert" className="mt-2 text-xs font-semibold text-rose-600 outline-none">
                {errors.schedules}
              </p>
            )}

            <div className="mt-3 space-y-3">
              {(isApproved ? upcomingSchedules : schedules).length === 0 && isApproved && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
                  Hiện chưa có đợt khởi hành sắp tới. Hãy nhấn <strong>+ Mở bán đợt mới</strong> để tiếp tục bán tour này.
                </p>
              )}
              {(isApproved ? upcomingSchedules : schedules).map((sch) => {
                const sIdx = schedules.findIndex((item) => item.id === sch.id);
                const liveSchedule = isLivePublishedTour(tour.status, tour.publishedAtUtc)
                  ? tour.schedules.find((item) => item.id === sch.id)
                  : undefined;
                const deadline = liveSchedule ? resolveScheduleTiming(liveSchedule, timeZoneId).effectiveDeadlineAtUtc : null;
                const registrationStatus = !liveSchedule ? null
                  : !deadline ? 'Chưa có thông tin hạn đăng ký'
                  : Date.parse(deadline) <= renderNow ? 'Đã đóng đăng ký'
                  : liveSchedule.reservedCapacity >= liveSchedule.totalCapacity ? 'Hết chỗ'
                  : 'Còn chỗ · Chưa đến hạn đóng đăng ký';
                return (
                  <div key={sch.id} className="rounded-xl border border-slate-200 p-3 bg-slate-50 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">Khởi hành {formatDisplayDate(sch.departureDate)}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          Đã bán: {sch.reservedCapacity}
                        </span>
                        {(sch.minimumCapacity ?? 1) > 1 && sch.reservedCapacity < (sch.minimumCapacity ?? 1) && (
                          <span
                            data-testid="schedule-below-minimum"
                            title="Lịch chưa đủ số khách tối thiểu. Nếu không tổ chức được, hãy hủy chuyến với lý do không đủ khách để du khách được hoàn 100%."
                            className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                          >
                            Chưa đủ tối thiểu {sch.reservedCapacity}/{sch.minimumCapacity}
                          </span>
                        )}
                        {(isApproved || sch.reservedCapacity > 0) && (
                          <Link
                            href={buildBookingListUrl({ tourId: tour.id, scheduleId: sch.id, isDemo })}
                            aria-label={`Xem khách đăng ký đợt ${sch.departureDate}`}
                            className="rounded-md border border-teal-200 bg-white px-2 py-0.5 text-[10px] font-bold text-[#174B4A] hover:bg-teal-50 transition"
                          >
                            Xem khách
                          </Link>
                        )}
                        {canCancelPersistedSchedule(sch) && (
                          <button
                            type="button"
                            onClick={() => setEmergencySchedule(sch)}
                            aria-label={`Hủy chuyến khởi hành ${sch.departureDate}`}
                            className="rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-50 transition"
                          >
                            Hủy chuyến
                          </button>
                        )}
                        {!isApproved && !isReadOnly && schedules.length > 1 && sch.reservedCapacity === 0 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveDraftSchedule(sIdx)}
                            className="text-rose-500 hover:text-rose-700"
                            title="Xóa đợt khởi hành"
                          >
                            <span className="material-symbols-outlined text-[16px]">close</span>
                          </button>
                        )}
                      </div>
                    </div>
                    {registrationStatus && (
                      <p className="font-semibold text-slate-700">{registrationStatus}</p>
                    )}
                    {isApproved && sch.reservedCapacity > 0 && !sch.id.startsWith('new-version-schedule-') && (
                      <p className="rounded-lg bg-white p-2 text-[10px] text-slate-600">
                        Đợt này đã có khách đặt nên không đổi được ngày giờ khởi hành. Muốn dời lịch, hãy
                        hủy chuyến (khách được hoàn 100%) rồi mở bán đợt mới. Đổi điểm hẹn vẫn được phép và
                        khách sẽ nhận thông báo khi bản cập nhật được duyệt.
                      </p>
                    )}
                    {(!isApproved || sch.id.startsWith('new-version-schedule-')) && !isReadOnly && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="text-[10px] text-slate-500">Ngày đi *</span>
                          <input
                            type="date"
                            value={sch.departureDate}
                            onChange={(e) => {
                              const dep = e.target.value;
                              const minRet = addDaysYmd(dep, Math.max(0, durationDays - 1));
                              setSchedules((current) =>
                                current.map((item, idx) =>
                                  idx === sIdx
                                    ? { ...item, departureDate: dep, returnDate: item.returnDate < minRet ? minRet : item.returnDate }
                                    : item,
                                ),
                              );
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white p-1 text-xs"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500">Ngày về *</span>
                          <input
                            type="date"
                            value={sch.returnDate}
                            onChange={(e) => {
                              const ret = e.target.value;
                              setSchedules((current) =>
                                current.map((item, idx) => (idx === sIdx ? { ...item, returnDate: ret } : item)),
                              );
                            }}
                            className="w-full rounded-lg border border-slate-300 bg-white p-1 text-xs"
                          />
                        </div>
                      </div>
                    )}
                    <div>
                      <label htmlFor={`sch-cap-${sch.id}`} className="text-[11px] text-slate-600 font-semibold">
                        Sức chứa tổng cộng (Tối thiểu {sch.reservedCapacity}) <span className="text-rose-500" aria-hidden="true">*</span>
                      </label>
                      <input
                        id={`sch-cap-${sch.id}`}
                        type="number"
                        disabled={isReadOnly || (isApproved && !sch.id.startsWith('new-version-schedule-'))}
                        min={sch.reservedCapacity}
                        value={sch.totalCapacity}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setSchedules((current) =>
                            current.map((item, idx) => (idx === sIdx ? { ...item, totalCapacity: val } : item)),
                          );
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-300 p-1.5 text-xs text-slate-900"
                      />
                    </div>
                    {!isDemo && (
                      <DepartureTermsFields
                        showCoordinates
                        schedule={sch}
                        disabled={isReadOnly || (isApproved && !sch.id.startsWith('new-version-schedule-'))}
                        onChange={(patch) => {
                          setSchedules((current) =>
                            current.map((item, idx) => (idx === sIdx ? { ...item, ...patch } : item)),
                          );
                        }}
                      />
                    )}
                  </div>
                );
              })}

              {isApproved && historicalSchedules.length > 0 && (
                <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <summary className="cursor-pointer font-bold text-slate-700">
                    Các đợt hôm nay / đã hoàn thành / đã dừng ({historicalSchedules.length})
                  </summary>
                  <ul className="mt-2 space-y-2">
                    {historicalSchedules.map((sch) => {
                      const badgeLabel = historicalScheduleStatusLabel(sch, todayYmd);
                      const badgeClass =
                        sch.status === 'Cancelled' || sch.status === 'EmergencyStopped'
                          ? 'bg-rose-50 text-rose-700'
                          : !sch.isCompleted && sch.status === 'Scheduled' && sch.returnDate >= todayYmd
                            ? 'bg-teal-50 text-teal-800'
                            : 'bg-slate-100 text-slate-700';
                      return (
                        <li key={sch.id} className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] text-slate-600">
                          <div className="flex items-center justify-between font-bold text-slate-800">
                            <span>{sch.departureDate} → {sch.returnDate}</span>
                            <span className={`rounded px-2 py-0.5 text-[10px] ${badgeClass}`}>
                              {badgeLabel}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <p>Đã bán: {sch.reservedCapacity}/{sch.totalCapacity} chỗ</p>
                            <div className="flex items-center gap-2">
                              <Link
                                href={buildBookingListUrl({ tourId: tour.id, scheduleId: sch.id, isDemo })}
                                aria-label={`Xem khách đăng ký đợt ${sch.departureDate}`}
                                className="font-bold text-[#174B4A] hover:underline"
                              >
                                Xem khách
                              </Link>
                              {canCancelPersistedSchedule(sch) && sch.returnDate >= todayYmd && (
                                <button
                                  type="button"
                                  onClick={() => setEmergencySchedule(sch)}
                                  aria-label={`Hủy hoặc dừng chuyến ${sch.departureDate}`}
                                  className="rounded border border-rose-200 bg-white px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-50 transition"
                                >
                                  Hủy / Dừng chuyến
                                </button>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              )}
            </div>
          </section>

          {!isDemo && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <h3 className="border-b border-slate-100 pb-3 text-base font-extrabold text-[#1C2928]">Thông tin bổ sung</h3>
              <div className="mt-3">
                <TourTermsFields
                  highlights={highlights}
                  travellerRequirements={travellerRequirements}
                  onHighlights={setHighlights}
                  onTravellerRequirements={setTravellerRequirements}
                  disabled={isReadOnly}
                  highlightsError={errors.highlights}
                  travellerRequirementsError={errors.travellerRequirements}
                />
              </div>
            </section>
          )}

          {!isDemo && (
            <TourMediaManager
              tourId={tour.id}
              tourTitle={tour.title}
              media={media}
              onChange={setMedia}
              onReadinessChange={() => void refreshTourFromServer()}
              confirmOnDelete
              disabled={isReadOnly || isApproved}
            />
          )}

          {/* Card: Live Tour vs. Draft Status & Version History (Screen #42) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h3 className="text-base font-extrabold text-[#1C2928] border-b border-slate-100 pb-3">
              {isApproved ? 'Trạng thái & Lịch sử phiên bản' : 'Lịch sử phiên bản'}
            </h3>
            <div className="mt-3 space-y-2.5 text-xs">
              {isApproved && (
                <div className="flex items-center justify-between rounded-xl bg-slate-50 p-2.5 border border-slate-200">
                  <div>
                    <p className="font-bold text-slate-900">{formatTourStatusLabel(tour.status, tour.publishedAtUtc)}</p>
                    <p className="text-[10px] text-slate-500">Gói tour đang hoạt động, không đổi cho tới khi bản nháp được duyệt</p>
                  </div>
                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                    Đang chạy
                  </span>
                </div>
              )}
              {isApproved && draft && (
                <div className="flex items-center justify-between rounded-xl p-2.5 border border-dashed border-blue-200 bg-blue-50/50 text-blue-900">
                  <div>
                    <p className="font-medium">{formatTourStatusLabel(draft.status)}</p>
                    <p className="text-[10px] text-blue-700">{draftStatusDescription(draft.status)}</p>
                  </div>
                </div>
              )}
              {(tour.versions && tour.versions.length > 0
                ? tour.versions
                : [
                    {
                      tourId: tour.id,
                      versionNo: tour.version,
                      status: tour.status,
                      createdAtUtc: tour.createdAt || null,
                      publishedAtUtc: tour.publishedAtUtc ?? null,
                      rejectionReason: tour.rejectionReason ?? null,
                    },
                  ]
              ).map((item) => {
                const isCurrent = item.tourId === tour.id;
                const statusLabel =
                  item.status === 'Draft'
                    ? 'Bản nháp'
                    : item.status === 'Pending'
                      ? 'Chờ duyệt'
                      : item.status === 'Approved'
                        ? 'Đã duyệt'
                        : item.status === 'Published'
                          ? 'Đã công khai'
                          : item.status === 'Rejected'
                            ? 'Bị từ chối'
                            : 'Đã lưu trữ';
                const timestamp = item.publishedAtUtc ?? item.createdAtUtc;
                return (
                  <div
                    key={item.tourId}
                    className={`flex items-center justify-between gap-2 rounded-xl p-2.5 border ${
                      isCurrent
                        ? 'bg-slate-50 border-slate-200'
                        : 'border-slate-100 text-slate-600'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={isCurrent ? 'font-bold text-slate-900' : 'font-medium text-slate-800'}>
                        v{item.versionNo} · {statusLabel}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {isCurrent
                          ? 'Phiên bản đang mở'
                          : timestamp
                            ? formatVersionTimestamp(timestamp)
                            : 'Phiên bản trước'}
                      </p>
                      {!isCurrent && item.status === 'Rejected' && item.rejectionReason && (
                        <p className="mt-0.5 truncate text-[10px] text-rose-600" title={item.rejectionReason}>
                          Lý do: {item.rejectionReason}
                        </p>
                      )}
                    </div>
                    {isCurrent ? (
                      <span className="shrink-0 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                        Hiện tại
                      </span>
                    ) : (
                      <Link
                        href={withTourDemoMode(OPERATOR_TOUR_ROUTES.edit(item.tourId), isDemo)}
                        className="shrink-0 text-[11px] font-bold text-[#174B4A] hover:underline"
                      >
                        {item.status === 'Draft' || item.status === 'Rejected' ? 'Mở sửa' : 'Xem lại'}
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:pr-48 shadow-xs">
        <Link
          href={withTourDemoMode(OPERATOR_TOUR_ROUTES.list, isDemo)}
          className="w-full sm:w-auto text-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
        >
          Quay lại
        </Link>
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          className="w-full sm:w-auto text-center rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
        >
          Xem trước
        </button>
        {!isReadOnly && (
          <>
            {isApproved && draft && (draft.status === 'Draft' || draft.status === 'Rejected') && (
              <button
                type="button"
                onClick={handleDiscardDraft}
                disabled={submitting}
                className="w-full sm:w-auto text-center rounded-xl border border-rose-200 bg-white px-5 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-50 transition disabled:opacity-50"
              >
                Bỏ bản nháp
              </button>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={submitting || (isApproved && (loadingDraft || !draft))}
              className="w-full sm:w-auto text-center rounded-xl border border-[#174B4A] bg-white px-5 py-2.5 text-xs font-bold text-[#174B4A] hover:bg-[#174B4A]/5 transition disabled:opacity-50"
            >
              {submitting ? 'Đang lưu…' : isApproved ? 'Lưu bản nháp' : 'Lưu thay đổi'}
            </button>
            {isApproved && (
              <button
                type="button"
                onClick={() => void handleCreateNewVersion()}
                disabled={submitting}
                className="w-full sm:w-auto text-center rounded-xl border border-blue-700 bg-white px-5 py-2.5 text-xs font-bold text-blue-800 hover:bg-blue-50 transition disabled:opacity-50"
              >
                {submitting ? 'Đang tạo…' : 'Lưu thành bản nháp mới'}
              </button>
            )}
            {(editTarget.status === 'Draft' || editTarget.status === 'Rejected') && (
              <button
                type="button"
                onClick={() => {
                  if (isApproved) {
                    void handleSubmitDraft();
                  } else if (isDirty) {
                    void handleSaveDirectEdit(true);
                  } else {
                    router.push(withTourDemoMode(OPERATOR_TOUR_ROUTES.submit(tour.id), isDemo));
                  }
                }}
                disabled={submitting || (isApproved && (loadingDraft || !draft))}
                className="w-full sm:w-auto text-center rounded-xl bg-[#174B4A] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#103B39] transition disabled:opacity-50"
              >
                Gửi xét duyệt
              </button>
            )}
          </>
        )}
      </div>

      <AddDepartureModal
        open={addDepartureOpen}
        tour={{ ...tour, schedules }}
        isDemo={isDemo}
        onClose={() => {
          setAddDepartureOpen(false);
          clearAddDepartureQuery();
        }}
        onSuccess={(updatedTour, msg) => {
          setTour(updatedTour);
          setSchedules(JSON.parse(JSON.stringify(updatedTour.schedules || [])));
          setSuccessMessage(msg);
          setErrorMessage(null);
          clearAddDepartureQuery();
        }}
      />

      <TourPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        preview={{
          title,
          destination: isDemo
            ? destination
            : destinationIds
                .map((id) => catalogues.destinations.find((d) => d.destinationId === id)?.name)
                .filter((name): name is string => Boolean(name))
                .join(', ') || destination,
          category: isDemo
            ? category
            : catalogues.categories.find((c) => String(c.categoryId) === category)?.name,
          durationDays,
          basePrice,
          childPrice,
          description,
          highlights,
          travellerRequirements,
          inclusions,
          exclusions,
          allowDeposit,
          depositPercent,
          balanceDueDaysBeforeDeparture,
          cancellationPolicy: isDemo
            ? effectiveCancellationPolicy
            : (() => {
                const found = catalogues.policies.find((p) => String(p.id) === effectiveCancellationPolicy);
                return found ? getCancellationPolicyDisplay(found).name : effectiveCancellationPolicy;
              })(),
          itinerary,
          schedules,
          mediaUrls: media.map((m) => m.url),
        }}
      />

      {emergencySchedule && Number.isSafeInteger(numericTourId) && /^\d+$/.test(emergencySchedule.id) && (
        <ScheduleEmergencyActionModal
          tourId={numericTourId}
          tourTitle={tour.title}
          scheduleId={Number(emergencySchedule.id)}
          departureDate={emergencySchedule.departureDate}
          onClose={() => setEmergencySchedule(null)}
          onCompleted={(result: EmergencyTourActionResponse) => {
            const nextStatus: TourDepartureSchedule['status'] =
              result.scheduleStatus === 'EmergencyStopped' ? 'EmergencyStopped' : 'Cancelled';
            setSchedules((current) =>
              current.map((item) =>
                item.id === emergencySchedule.id ? { ...item, status: nextStatus } : item,
              ),
            );
            setSuccessMessage(
              result.action === 'CancelBeforeDeparture'
                ? 'Đã hủy lịch khởi hành và chuyển các đơn đặt chỗ liên quan sang trạng thái Đã hủy.'
                : 'Đã dừng khẩn cấp chuyến khởi hành đang diễn ra.',
            );
            void refreshTourFromServer();
          }}
        />
      )}

      {validationToast && (
        <div role="alert" className="fixed bottom-24 right-5 z-[60] flex max-w-sm items-start gap-3 rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm text-rose-900 shadow-lg">
          <span className="material-symbols-outlined shrink-0 text-[20px] text-rose-600" aria-hidden="true">error</span>
          <p className="flex-1 font-medium leading-5">{validationToast}</p>
          <button type="button" aria-label="Đóng thông báo" onClick={() => setValidationToast(null)} className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
          </button>
        </div>
      )}
    </div>
  );
}
