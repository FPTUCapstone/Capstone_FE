'use client';

import { errorText } from '@/lib/vietnameseText';
import React, { useEffect, useRef, useState } from 'react';
import { focusValidationError } from '@/lib/focusValidationError';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { OperatorTourStatusBadge } from './OperatorTourStatusBadge';
import { OPERATOR_TOUR_ROUTES, withTourDemoMode } from '../routes';
import { getCancellationPolicyDisplay } from '../utils/cancellationPolicyLabels';
import {
  createTourPackage,
  formatTransportModeLabel,
  getFirstScheduledDepartureStartAtUtc,
  getSelectableTourPois,
  OperatorTourValidationError,
  validateCreateTourPackage,
  validateTourImage,
} from '../services/operatorTourService';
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
import { TourPreviewModal } from './TourPreviewModal';
import { useTourCatalogues } from './useTourCatalogues';
import { useTourItineraryWarnings } from './useTourItineraryWarnings';
import {
  OPERATOR_TOUR_MESSAGES,
  type CreateTourPackagePayload,
  type TourDepartureSchedule,
  type TourItineraryActivity,
  type TourItineraryDay,
  type TourItineraryLeg,
  type TourTransportMode,
  type TourValidationErrors,
} from '../types/tourLifecycle';
import {
  buildResolvedLegKey,
  computeLegTiming,
  findLegForStop,
  formatTimeRange,
  getLegTravelMinutes,
  parseMinutes,
  reflowDayActivities,
  suggestNextStartTime,
} from '../utils/itineraryTiming';
import { scrollToFirstError } from '@/lib/scrollUtils';

const TOUR_FIELD_MAP: Record<string, string> = {
  title: 'field-title',
  destination: 'field-destination',
  destinationIds: 'label-destination',
  description: 'field-description',
  inclusions: 'field-inclusions',
  exclusions: 'field-exclusions',
  highlights: 'field-highlights',
  travellerRequirements: 'field-requirements',
  depositPercent: 'field-deposit-percent',
  balanceDueDaysBeforeDeparture: 'field-balance-due-days',
  cancellationPolicy: 'field-cancellation',
  durationDays: 'field-duration',
  basePrice: 'field-basePrice',
  maxCapacity: 'field-capacity',
  itinerary: 'tour-itinerary',
  schedules: 'tour-schedules',
  media: 'media-upload',
};

interface CreateTourPackageViewProps {
  isDemo?: boolean;
}

let activitySeq = 1;
function nextActivityId(): string {
  activitySeq += 1;
  return `act-user-${activitySeq}`;
}

let scheduleSeq = 1;
function nextScheduleId(): string {
  scheduleSeq += 1;
  return `sch-user-${scheduleSeq}`;
}

const START_TIME_OPTIONS = Array.from({ length: 96 }, (_, index) => {
  const hours = Math.floor(index / 4).toString().padStart(2, '0');
  const minutes = ((index % 4) * 15).toString().padStart(2, '0');
  return `${hours}:${minutes}`;
});

function dayHeading(day: TourItineraryDay): string {
  const prefix = `Ngày ${day.dayNo}:`;
  const title = day.title?.trim();
  return !title ? prefix : title.startsWith(prefix) ? title : `${prefix} ${title}`;
}

function addDaysYmd(ymd: string, days: number): string {
  const base = Date.parse(`${ymd}T00:00:00Z`);
  if (!Number.isFinite(base)) return ymd;
  return new Date(base + days * 86_400_000).toISOString().slice(0, 10);
}

/** A default departure two weeks ahead in Vietnam time, so the form never starts with a past date. */
function defaultDepartureDate(daysAhead = 14): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  const today = `${pick('year')}-${pick('month')}-${pick('day')}`;
  return addDaysYmd(today, daysAhead);
}

export function CreateTourPackageView({ isDemo = false }: CreateTourPackageViewProps) {
  const router = useRouter();

  // Form State
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [category, setCategory] = useState(isDemo ? 'Di sản & Thiên nhiên' : '');
  const [highlights, setHighlights] = useState('');
  const [travellerRequirements, setTravellerRequirements] = useState('');
  const [allowDeposit, setAllowDeposit] = useState(false);
  const [depositPercent, setDepositPercent] = useState<number | null>(null);
  const [balanceDueDaysBeforeDeparture, setBalanceDueDaysBeforeDeparture] = useState<number | null>(null);
  const [durationDays, setDurationDays] = useState<number>(1);
  const [basePrice, setBasePrice] = useState<number>(1000000);
  const [childPrice, setChildPrice] = useState<number | undefined>(undefined);
  const [maxCapacity, setMaxCapacity] = useState<number>(20);
  const [description, setDescription] = useState('');
  const [inclusions, setInclusions] = useState('');
  const [exclusions, setExclusions] = useState('');
  const [cancellationPolicy, setCancellationPolicy] = useState(
    isDemo ? 'Hoàn tiền 100% khi hủy trước ngày khởi hành ít nhất 24 giờ.' : ''
  );
  const [destinationIds, setDestinationIds] = useState<number[]>([]);
  const [transportMode, setTransportMode] = useState<TourTransportMode | null>(!isDemo ? 'Car' : null);
  const catalogues = useTourCatalogues(isDemo);
  const availablePois = catalogues.pois;
  // One idempotency key per unchanged payload: a retry after a lost response must not create a second draft.
  const createAttempt = useRef<{ signature: string; key: string } | null>(null);

  // Itinerary state
  const [itinerary, setItinerary] = useState<TourItineraryDay[]>([
    {
      dayNo: 1,
      title: 'Ngày 1: Khám phá điểm đến',
      activities: [
        {
          id: 'act-init-1',
          time: '08:00',
          poiName: isDemo ? 'Đón khách tại điểm hẹn' : '',
          stayDurationMinutes: 30,
          transport: isDemo ? 'Xe du lịch' : '',
          transportModeToNext: null,
          notes: '',
        },
      ],
    },
  ]);

  // Departure schedules state
  const [schedules, setSchedules] = useState<TourDepartureSchedule[]>([
    {
      id: 'sch-init-1',
      departureDate: defaultDepartureDate(),
      returnDate: defaultDepartureDate(),
      totalCapacity: 20,
      reservedCapacity: 0,
      meetingPoint: '',
      status: 'Scheduled',
    },
  ]);

  // Media state
  const MAX_TOUR_IMAGES = 10;
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [mediaPreviews, setMediaPreviews] = useState<string[]>([]);
  const [mediaCaptions, setMediaCaptions] = useState<string[]>([]);
  const [isDraggingMedia, setIsDraggingMedia] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Option 1 Itinerary UX state (Day tabs + collapsible timeline stops)
  const [activeDayIndex, setActiveDayIndex] = useState(0);
  const [showAllDays, setShowAllDays] = useState(false);
  const [expandedActivityId, setExpandedActivityId] = useState<string | null>('act-init-1');
  const [autoShiftSubsequentStops, setAutoShiftSubsequentStops] = useState(true);
  const autoAppliedLegKeysRef = useRef<Set<string>>(new Set());

  const effectiveCancellationPolicy =
    cancellationPolicy ||
    (!isDemo && catalogues.policies.length === 1 ? String(catalogues.policies[0].id) : '');

  const INCLUSION_CHIPS = [
    'Xe du lịch đời mới đưa đón',
    'Hướng dẫn viên suốt tuyến',
    'Vé tham quan theo lịch trình',
    'Nước suối & bảo hiểm du lịch',
    'Các bữa ăn theo chương trình',
  ];
  const EXCLUSION_CHIPS = [
    'Chi phí cá nhân & mua sắm',
    'Tiền tip HDV & tài xế',
    'Đồ uống trong các bữa ăn',
    'Thuế VAT (nếu xuất hóa đơn)',
  ];
  const DURATION_PRESETS = [30, 60, 90, 120] as const;

  const appendBulletLine = (current: string, chip: string) => {
    if (current.includes(chip)) return current;
    const trimmed = current.trimEnd();
    return `${trimmed ? `${trimmed}\n` : ''}- ${chip}`;
  };

  const formatVndHint = (amount?: number | null) => {
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return null;
    return `${amount.toLocaleString('vi-VN')} VNĐ`;
  };

  const buildInheritedSchedule = (
    source: TourDepartureSchedule | undefined,
    depDate: string,
    durDays: number,
    fallbackCapacity: number,
  ): TourDepartureSchedule => ({
    id: nextScheduleId(),
    departureDate: depDate,
    returnDate: addDaysYmd(depDate, Math.max(0, durDays - 1)),
    ...(source?.departureTime ? { departureTime: source.departureTime } : {}),
    ...(source?.returnTime ? { returnTime: source.returnTime } : {}),
    totalCapacity: source?.totalCapacity ?? fallbackCapacity,
    reservedCapacity: 0,
    meetingPoint: source?.meetingPoint ?? '',
    ...(source?.meetingLatitude !== undefined ? { meetingLatitude: source.meetingLatitude } : {}),
    ...(source?.meetingLongitude !== undefined ? { meetingLongitude: source.meetingLongitude } : {}),
    ...(source?.minimumCapacity !== undefined ? { minimumCapacity: source.minimumCapacity } : {}),
    ...(source?.adultPrice !== undefined ? { adultPrice: source.adultPrice } : {}),
    ...(source?.childPrice !== undefined ? { childPrice: source.childPrice } : {}),
    ...(source?.infantPrice !== undefined ? { infantPrice: source.infantPrice } : {}),
    status: 'Scheduled',
  });

  const stepStatuses = [
    Boolean(title.trim() && (isDemo ? destination.trim() : destinationIds.length > 0) && description.trim()),
    itinerary.length > 0 && itinerary.some((d) => d.activities.some((a) => a.poiName.trim() || a.poiId)),
    Boolean(inclusions.trim() && effectiveCancellationPolicy),
    basePrice > 0 && durationDays >= 1 && schedules.length > 0 && schedules.every((s) => s.departureDate && s.totalCapacity > 0),
    mediaFiles.length > 0,
  ];
  const completedStepsCount = stepStatuses.filter(Boolean).length;
  const totalStepsCount = stepStatuses.length;

  // Validation & UI state
  const [errors, setErrors] = useState<TourValidationErrors>({});
  const viewRef = useRef<HTMLDivElement>(null);
  const revealErrors = (nextErrors: TourValidationErrors) => {
    const targets: Record<string, string> = {
      title: '#field-title', destination: '#field-destination', category: '#field-category',
      description: '#field-description', inclusions: '#field-inclusions', exclusions: '#field-exclusions',
      highlights: '#field-highlights', travellerRequirements: '#field-requirements',
      depositPercent: '#field-deposit-percent', balanceDueDaysBeforeDeparture: '#field-balance-due-days',
      itinerary: '#tour-itinerary',
      cancellationPolicy: '#field-cancellation', basePrice: '#field-basePrice',
      childPrice: '#field-childPrice', maxCapacity: '#field-capacity', durationDays: '#field-duration',
      schedules: '#tour-schedules, #tour-schedules-section', media: '#media-upload',
    };
    focusValidationError(viewRef.current, Object.keys(nextErrors).map((key) => targets[key]).filter(Boolean));
  };
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [validationToast, setValidationToast] = useState<string | null>(null);
  const validationToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [initialSnapshot] = useState(() =>
    JSON.stringify({
      title: '',
      destination: '',
      destinationIds: [] as number[],
      category: isDemo ? 'Di sản & Thiên nhiên' : '',
      highlights: '',
      travellerRequirements: '',
      allowDeposit: false,
      depositPercent: null as number | null,
      balanceDueDaysBeforeDeparture: null as number | null,
      durationDays: 1,
      basePrice: 1000000,
      childPrice: undefined as number | undefined,
      maxCapacity: 20,
      description: '',
      inclusions: '',
      exclusions: '',
      cancellationPolicy: isDemo ? 'Hoàn tiền 100% khi hủy trước ngày khởi hành ít nhất 24 giờ.' : '',
      itinerary,
      schedules,
    }),
  );

  const currentSnapshot = JSON.stringify({
    title,
    destination,
    destinationIds,
    category,
    highlights,
    travellerRequirements,
    allowDeposit,
    depositPercent,
    balanceDueDaysBeforeDeparture,
    durationDays,
    basePrice,
    childPrice,
    maxCapacity,
    description,
    inclusions,
    exclusions,
    cancellationPolicy,
    itinerary,
    schedules,
  });

  const hasUnsavedChanges = currentSnapshot !== initialSnapshot || mediaFiles.length > 0;

  useEffect(() => {
    if (!hasUnsavedChanges || submitting || successMessage) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    const onLinkClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      ) {
        return;
      }
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      if (!link || link.target === '_blank' || link.hasAttribute('download') || link.getAttribute('href')?.startsWith('#')) {
        return;
      }
      if (!window.confirm('Thay đổi gói tour chưa được lưu. Bạn muốn rời trang?')) {
        event.preventDefault();
        event.stopPropagation();
        link.blur();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onLinkClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onLinkClick, true);
    };
  }, [hasUnsavedChanges, submitting, successMessage]);

  useEffect(() => () => {
    if (validationToastTimer.current) clearTimeout(validationToastTimer.current);
  }, []);

  const showValidationToast = (message: string) => {
    setValidationToast(message);
    if (validationToastTimer.current) clearTimeout(validationToastTimer.current);
    validationToastTimer.current = setTimeout(() => {
      setValidationToast(null);
      validationToastTimer.current = null;
    }, 4500);
  };

  // Handlers for Itinerary
  const handleDurationChange = (nextValue: number) => {
    const nextDuration = Math.max(1, nextValue || 1);
    setDurationDays(nextDuration);
    setItinerary((current) => {
      if (nextDuration < current.length) return current.slice(0, nextDuration);
      if (nextDuration === current.length) return current;
      return [...current, ...Array.from({ length: nextDuration - current.length }, (_, index) => {
        const dayNo = current.length + index + 1;
        return { dayNo, title: `Ngày ${dayNo}: Tiếp tục hành trình`, activities: [] };
      })];
    });
    setSchedules((current) =>
      current.map((sch) => {
        const minReturn = addDaysYmd(sch.departureDate, nextDuration - 1);
        return { ...sch, returnDate: minReturn };
      }),
    );
  };

  const handleResolvedLegs = React.useCallback((resolvedLegs: TourItineraryLeg[]) => {
    if (!autoShiftSubsequentStops) return;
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
  }, [autoShiftSubsequentStops]);

  const itineraryWarnings = useTourItineraryWarnings({
    enabled: !isDemo,
    itinerary,
    transportMode,
    timeZoneId: 'Asia/Ho_Chi_Minh',
    firstDepartureStartAtUtc: getFirstScheduledDepartureStartAtUtc(schedules),
    durationDays,
    onResolvedLegs: handleResolvedLegs,
  });

  const handleAddDay = () => {
    const nextDay = itinerary.length + 1;
    const firstActId = nextActivityId();
    const newDay: TourItineraryDay = {
      dayNo: nextDay,
      title: `Ngày ${nextDay}: Tiếp tục hành trình`,
      activities: [
        {
          id: firstActId,
          time: '08:00',
          poiName: isDemo ? 'Điểm tham quan mới' : '',
          stayDurationMinutes: 60,
          transport: isDemo ? 'Đi bộ' : '',
          transportModeToNext: null,
          notes: '',
        },
      ],
    };
    setItinerary([...itinerary, newDay]);
    setDurationDays(nextDay);
    setActiveDayIndex(nextDay - 1);
    setShowAllDays(false);
    setExpandedActivityId(firstActId);
    setSchedules((current) =>
      current.map((sch) => ({ ...sch, returnDate: addDaysYmd(sch.departureDate, nextDay - 1) })),
    );
  };

  const handleRemoveDay = (dayIndex: number) => {
    if (itinerary.length <= 1) return;
    const nextItinerary = itinerary
      .filter((_, idx) => idx !== dayIndex)
      .map((day, idx) => ({ ...day, dayNo: idx + 1 }));
    const nextDuration = Math.max(1, nextItinerary.length);
    setItinerary(nextItinerary);
    setDurationDays(nextDuration);
    setActiveDayIndex((prev) => Math.min(prev, nextItinerary.length - 1));
    setSchedules((current) =>
      current.map((sch) => ({ ...sch, returnDate: addDaysYmd(sch.departureDate, nextDuration - 1) })),
    );
  };

  const handleAddActivity = (dayIndex: number) => {
    const dayActivities = itinerary[dayIndex]?.activities ?? [];
    const newAct: TourItineraryActivity = {
      id: nextActivityId(),
      time: suggestNextStartTime(dayActivities),
      poiName: isDemo ? 'Điểm tham quan mới' : '',
      stayDurationMinutes: 60,
      transport: isDemo ? 'Đi bộ' : '',
      transportModeToNext: null,
      notes: '',
    };
    setItinerary((current) =>
      current.map((day, dIdx) =>
        dIdx === dayIndex ? { ...day, activities: [...day.activities, newAct] } : day,
      ),
    );
    setExpandedActivityId(newAct.id);
  };

  const handleRemoveActivity = (dayIndex: number, actIndex: number) => {
    setItinerary((current) =>
      current.map((day, dIdx) => {
        if (dIdx !== dayIndex) return day;
        const filtered = day.activities.filter((_, aIdx) => aIdx !== actIndex);
        return {
          ...day,
          activities: autoShiftSubsequentStops
            ? reflowDayActivities(filtered, {
                startIndex: Math.max(0, actIndex - 1),
                dayNo: day.dayNo,
                legs: itineraryWarnings.legs,
                mode: 'sync',
              }).activities
            : filtered,
        };
      }),
    );
  };

  const moveActivity = (dayIndex: number, fromIndex: number, toIndex: number) => {
    setItinerary((current) =>
      current.map((day, dIdx) => {
        if (dIdx !== dayIndex || toIndex < 0 || toIndex >= day.activities.length || fromIndex === toIndex) {
          return day;
        }
        const next = [...day.activities];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        return {
          ...day,
          activities: autoShiftSubsequentStops
            ? reflowDayActivities(next, {
                startIndex: 0,
                dayNo: day.dayNo,
                legs: itineraryWarnings.legs,
                mode: 'sync',
              }).activities
            : next,
        };
      }),
    );
  };

  const updateActivity = (dayIndex: number, actIndex: number, patch: Partial<TourItineraryActivity>) => {
    setItinerary((current) =>
      current.map((day, dIdx) => {
        if (dIdx !== dayIndex) return day;
        const updated = day.activities.map((act, aIdx) =>
          aIdx === actIndex ? { ...act, ...patch } : act,
        );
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

  const resolveDayOverlaps = (dayIndex: number, fromActIndex = 0) => {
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

  // Handlers for Schedules
  const handleAddSchedule = () => {
    const last = schedules[schedules.length - 1];
    const nextDep = last?.departureDate
      ? addDaysYmd(last.departureDate, 7)
      : defaultDepartureDate(21);
    const newSch = buildInheritedSchedule(last, nextDep, durationDays, maxCapacity);
    setSchedules([...schedules, newSch]);
  };

  const handleDuplicateSchedule = (index: number) => {
    const source = schedules[index];
    if (!source) return;
    const baseDate = source.departureDate || defaultDepartureDate(21);
    const nextDep = addDaysYmd(baseDate, 7);
    const duplicated = buildInheritedSchedule(source, nextDep, durationDays, maxCapacity);
    const next = [...schedules];
    next.splice(index + 1, 0, duplicated);
    setSchedules(next);
  };

  const handleRemoveSchedule = (index: number) => {
    if (schedules.length <= 1) return;
    const updated = [...schedules];
    updated.splice(index, 1);
    setSchedules(updated);
  };

  // Handlers for Media
  const processSelectedFiles = (filesArray: File[]) => {
    if (filesArray.length === 0) return;

    for (const file of filesArray) {
      const invalid = validateTourImage(file);
      if (invalid) {
        setErrors((prev) => ({ ...prev, media: invalid }));
        return;
      }
    }

    if (mediaFiles.length + filesArray.length > MAX_TOUR_IMAGES) {
      setErrors((prev) => ({
        ...prev,
        media: `Tối đa ${MAX_TOUR_IMAGES} hình ảnh cho mỗi gói tour.`,
      }));
      return;
    }

    setErrors((prev) => {
      if (!prev.media) return prev;
      const next = { ...prev };
      delete next.media;
      return next;
    });
    const newPreviews = filesArray.map((file) => URL.createObjectURL(file));
    setMediaFiles((current) => [...current, ...filesArray]);
    setMediaPreviews((current) => [...current, ...newPreviews]);
    setMediaCaptions((current) => [...current, ...filesArray.map(() => '')]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const filesArray = Array.from(e.target.files ?? []);
    e.target.value = '';
    processSelectedFiles(filesArray);
  };

  const handleMediaDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDraggingMedia(false);
    if (submitting) return;
    processSelectedFiles(Array.from(e.dataTransfer.files ?? []));
  };

  const setPrimaryQueuedImage = (index: number) => {
    if (index <= 0 || index >= mediaFiles.length) return;
    setMediaFiles((files) => [files[index], ...files.filter((_, i) => i !== index)]);
    setMediaPreviews((previews) => [previews[index], ...previews.filter((_, i) => i !== index)]);
    setMediaCaptions((captions) => [captions[index] ?? '', ...captions.filter((_, i) => i !== index)]);
  };

  const moveQueuedImage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= mediaFiles.length) return;
    const reorder = <T,>(items: T[]) => {
      const next = [...items];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    };
    setMediaFiles(reorder);
    setMediaPreviews(reorder);
    setMediaCaptions(reorder);
  };

  const removeQueuedImage = (index: number) => {
    const targetUrl = mediaPreviews[index];
    if (targetUrl && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(targetUrl);
    }
    setMediaFiles((files) => files.filter((_, candidate) => candidate !== index));
    setMediaPreviews((previews) => previews.filter((_, candidate) => candidate !== index));
    setMediaCaptions((captions) => captions.filter((_, candidate) => candidate !== index));
    setErrors((prev) => {
      if (!prev.media) return prev;
      const next = { ...prev };
      delete next.media;
      return next;
    });
  };

  // Submission handler
  const handleSave = async (andSubmitApproval = false) => {
    setErrorMessage(null);
    setPendingMessage(null);
    setSuccessMessage(null);

    const selectedDestinationNames = destinationIds
      .map((id) => catalogues.destinations.find((option) => option.destinationId === id)?.name)
      .filter((name): name is string => Boolean(name));
    const payload: CreateTourPackagePayload = {
      title,
      destination: isDemo ? destination : selectedDestinationNames.join(', '),
      destinationIds: isDemo ? undefined : destinationIds,
      category,
      durationDays,
      basePrice,
      childPrice,
      maxCapacity,
      description,
      inclusions,
      exclusions,
      highlights: isDemo ? undefined : highlights,
      travellerRequirements: isDemo ? undefined : travellerRequirements,
      timeZoneId: isDemo ? undefined : 'Asia/Ho_Chi_Minh',
      transportMode: isDemo ? undefined : transportMode,
      allowDeposit,
      depositPercent: allowDeposit ? depositPercent : null,
      balanceDueDaysBeforeDeparture: allowDeposit ? balanceDueDaysBeforeDeparture : null,
      cancellationPolicy: effectiveCancellationPolicy,
      itinerary,
      schedules,
      mediaFiles,
      mediaMetadata: mediaCaptions.map((caption) => ({ caption: caption.trim() || undefined })),
    };

    // Client-side pre-validation
    const validationErrors = validateCreateTourPackage(payload);
    if (!isDemo && itinerary.some((day) => day.activities.some((activity) => !Number.isSafeInteger(Number(activity.poiId)) || Number(activity.poiId) <= 0))) {
      validationErrors.itinerary = 'Vui lòng chọn điểm tham quan cho từng điểm dừng.';
    }
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      revealErrors(validationErrors);
      showValidationToast('Không thể lưu gói tour. Vui lòng kiểm tra các trường được đánh dấu.');
      scrollToFirstError(Object.keys(validationErrors), TOUR_FIELD_MAP);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const signature = JSON.stringify({ ...payload, mediaFiles: undefined });
      if (createAttempt.current?.signature !== signature) {
        createAttempt.current = { signature, key: crypto.randomUUID() };
      }
      const result = await createTourPackage(payload, {
        allowDemo: isDemo,
        idempotencyKey: createAttempt.current.key,
      });
      if (result.status === 'SUCCESS' && result.data) {
        createAttempt.current = null;
        setSuccessMessage(result.message || OPERATOR_TOUR_MESSAGES.CREATE_SUCCESS);
        const mediaUploadFailed =
          !isDemo &&
          mediaFiles.length > 0 &&
          Array.isArray(result.data.media) &&
          result.data.media.length === 0;
        if (andSubmitApproval && !mediaUploadFailed) {
          router.push(withTourDemoMode(OPERATOR_TOUR_ROUTES.submit(result.data.id), isDemo));
        } else if (isDemo) {
          router.push(withTourDemoMode(OPERATOR_TOUR_ROUTES.list, isDemo));
        } else {
          router.push(OPERATOR_TOUR_ROUTES.edit(result.data.id));
        }
      } else if (result.status === 'PENDING_BE_INTEGRATION') {
        setPendingMessage(result.message || OPERATOR_TOUR_MESSAGES.PENDING_BE_INTEGRATION);
      }
    } catch (err) {
      if (err instanceof OperatorTourValidationError) {
        setErrors(err.errors);
        revealErrors(err.errors);
        showValidationToast('Không thể lưu gói tour. Vui lòng kiểm tra các trường được đánh dấu.');
        scrollToFirstError(Object.keys(err.errors), TOUR_FIELD_MAP);
      } else {
        setErrorMessage(
          errorText(err, OPERATOR_TOUR_MESSAGES.SYSTEM_FAILURE)
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={viewRef} className="space-y-6 pb-20">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-extrabold text-[#1C2928] sm:text-2xl break-words">
              Tạo gói tour mới
            </h1>
            <OperatorTourStatusBadge status="Draft" />
          </div>
          <p className="mt-1 text-xs text-slate-500 break-words">
            Khởi tạo gói tour thương mại gồm lịch trình, các chuyến khởi hành, mức giá và chính sách hủy.
          </p>
        </div>

        <Link
          href={withTourDemoMode(OPERATOR_TOUR_ROUTES.list, isDemo)}
          className="w-full sm:w-auto text-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shrink-0"
        >
          Quay lại danh sách
        </Link>
      </div>

      {/* Demo Mode Banner */}
      {isDemo && (
        <div className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-amber-600" aria-hidden="true">
              preview
            </span>
            <span>
              <strong>Bản xem trước DEMO:</strong> Đang thao tác trên dữ liệu mô phỏng độc lập.
            </span>
          </div>
          <span className="rounded bg-amber-200 px-2 py-0.5 font-bold uppercase text-[10px] text-amber-800">
            CHỈ DÙNG THỬ
          </span>
        </div>
      )}

      {!isDemo && catalogues.error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800">
          {catalogues.error}
        </div>
      )}

      {/* Notifications */}
      {successMessage && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-bold text-emerald-900 shadow-xs"
        >
          {successMessage}
        </div>
      )}
      {pendingMessage && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-bold text-amber-900 shadow-xs"
        >
          {pendingMessage}
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-800 shadow-xs"
        >
          {errorMessage}
        </div>
      )}

      {/* 2-Column Responsive Layout (Report 3 Screen #41) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Left Column (2/3 width on desktop): Basic Info, Itinerary, Policies */}
        <div className="space-y-6 xl:col-span-2">
          {/* Quick-jump Section Progress Bar */}
          <nav
            aria-label="Tiến độ tạo tour"
            className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/90 bg-white/95 px-4 py-2.5 shadow-xs backdrop-blur-sm"
          >
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              {[
                { href: '#tour-basic', label: '1. Cơ bản', done: stepStatuses[0] },
                { href: '#tour-itinerary', label: '2. Lịch trình', done: stepStatuses[1] },
                { href: '#tour-policies', label: '3. Dịch vụ & Lưu ý', done: stepStatuses[2] },
                { href: '#tour-schedules-section', label: '4. Giá & Khởi hành', done: stepStatuses[3] },
                { href: '#media-upload', label: '5. Hình ảnh', done: stepStatuses[4] },
              ].map((step) => (
                <a
                  key={step.href}
                  href={step.href}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                    step.done
                      ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${step.done ? 'bg-emerald-500' : 'bg-slate-400'}`}
                    aria-hidden="true"
                  />
                  {step.label}
                </a>
              ))}
            </div>
            <span className="rounded-full bg-[#174B4A]/10 px-2.5 py-1 text-[11px] font-extrabold text-[#174B4A]">
              Hoàn thiện {completedStepsCount}/{totalStepsCount}
            </span>
          </nav>

          {/* Card 1: Basic Information */}
          <section id="tour-basic" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h3 className="text-base font-extrabold text-[#1C2928] border-b border-slate-100 pb-3">
              Thông tin cơ bản gói tour
            </h3>

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="field-title" className="block text-xs font-bold text-[#1C2928]">
                  Tên gói tour <span className="text-rose-500">*</span>
                </label>
                <input
                  id="field-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Tour trọn ngày Bà Nà Hills - Cầu Vàng"
                  className={`mt-1.5 w-full rounded-xl border p-3 text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20 ${
                    errors.title ? 'border-rose-400 focus:border-rose-500' : 'border-slate-300 focus:border-[#174B4A]'
                  }`}
                />
                {errors.title && (
                  <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                    {errors.title}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label id="label-destination" htmlFor="field-destination" className="block text-xs font-bold text-[#1C2928]">
                    Điểm đến chính <span className="text-rose-500">*</span>
                  </label>
                  {isDemo ? (
                    <input
                      id="field-destination"
                      type="text"
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      placeholder="Đà Nẵng"
                      className={`mt-1.5 w-full rounded-xl border p-3 text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20 ${
                        errors.destination ? 'border-rose-400 focus:border-rose-500' : 'border-slate-300 focus:border-[#174B4A]'
                      }`}
                    />
                  ) : (
                    <DestinationCheckboxes
                      options={catalogues.destinations}
                      selectedIds={destinationIds}
                      onChange={setDestinationIds}
                      labelId="label-destination"
                      hasError={Boolean(errors.destination)}
                    />
                  )}
                  {errors.destination && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                      {errors.destination}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="field-category" className="block text-xs font-bold text-[#1C2928]">
                    Danh mục tour
                  </label>
                  {isDemo ? (
                    <select
                      id="field-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-900 focus:border-[#174B4A] focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20"
                    >
                      <option value="Di sản & Thiên nhiên">Di sản & Thiên nhiên</option>
                      <option value="Văn hóa & Ẩm thực">Văn hóa & Ẩm thực</option>
                      <option value="Khám phá biển đảo">Khám phá biển đảo</option>
                      <option value="Nghỉ dưỡng & Sinh thái">Nghỉ dưỡng & Sinh thái</option>
                    </select>
                  ) : (
                    <CategorySelect options={catalogues.categories} value={category} onChange={setCategory} />
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="field-description" className="block text-xs font-bold text-[#1C2928]">
                  Mô tả chi tiết gói tour <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="field-description"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Giới thiệu điểm nổi bật, trải nghiệm du khách nhận được trong chuyến đi..."
                  className={`mt-1.5 w-full rounded-xl border p-3 text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20 ${
                    errors.description ? 'border-rose-400 focus:border-rose-500' : 'border-slate-300 focus:border-[#174B4A]'
                  }`}
                />
                {errors.description && (
                  <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                    {errors.description}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Card 2: Day-by-Day Itinerary Builder (Option 1: Day Tabs + Collapsible Timeline Stops) */}
          <section id="tour-itinerary" tabIndex={-1} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1C2928]">
                  Lịch trình chi tiết theo ngày <span className="text-rose-500" aria-hidden="true">*</span>
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Chọn từng ngày theo tab, đóng/mở từng điểm dừng và chọn nhanh thời lượng để sắp xếp lịch trình gọn gàng.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition">
                  <input
                    type="checkbox"
                    checked={autoShiftSubsequentStops}
                    onChange={(event) => setAutoShiftSubsequentStops(event.target.checked)}
                    className="h-3.5 w-3.5 accent-[#174B4A]"
                  />
                  <span>Tự động khớp giờ điểm sau (gồm di chuyển)</span>
                </label>
                {itinerary.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setShowAllDays((prev) => !prev)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
                  >
                    {showAllDays ? 'Xem theo tab ngày' : 'Xem tất cả ngày'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAddDay}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  Thêm ngày
                </button>
              </div>
            </div>

            {errors.itinerary && (
              <p role="alert" className="mt-3 text-xs font-semibold text-rose-600">
                {errors.itinerary}
              </p>
            )}

            {!isDemo && (
              <div className="mt-4 flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <label htmlFor="tour-transport-mode" className="block text-xs font-bold text-[#1C2928]">
                    Phương tiện di chuyển chính của tour
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Hệ thống dùng phương tiện này để kiểm tra thời gian di chuyển giữa các điểm cùng ngày (trừ khi chặng có chọn riêng).
                  </p>
                </div>
                <div className="sm:w-64">
                  <TourTransportModeSelect
                    id="tour-transport-mode"
                    ariaLabel="Phương tiện di chuyển chính của tour"
                    placeholderLabel="Chưa chọn phương tiện"
                    value={transportMode}
                    onChange={setTransportMode}
                  />
                </div>
              </div>
            )}

            <div className="mt-4">
              <TourReadinessPanel
                warnings={itineraryWarnings.warnings}
                checkingWarnings={itineraryWarnings.isChecking}
                warningCheckError={itineraryWarnings.checkError}
                onRetryCheck={itineraryWarnings.retryCheck}
              />
            </div>

            {/* Day Tabs Bar */}
            {!showAllDays && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3" role="tablist" aria-label="Chọn ngày trong lịch trình">
                {itinerary.map((day, dIdx) => {
                  const isActive = Math.min(activeDayIndex, Math.max(0, itinerary.length - 1)) === dIdx;
                  const hasDayWarning = day.activities.some(
                    (act, aIdx) => {
                      const leg = aIdx < day.activities.length - 1
                        ? findLegForStop(itineraryWarnings.legs, day.dayNo, aIdx + 1)
                        : undefined;
                      const timing = aIdx < day.activities.length - 1
                        ? computeLegTiming(act, day.activities[aIdx + 1], leg)
                        : null;
                      return (
                        getStopWarnings(itineraryWarnings.warnings, day.dayNo, aIdx + 1).length > 0 ||
                        getLegWarnings(itineraryWarnings.warnings, day.dayNo, aIdx + 1).length > 0 ||
                        Boolean(timing && (timing.overlapMinutes > 0 || timing.travelShortfallMinutes > 0))
                      );
                    },
                  );
                  return (
                    <button
                      key={day.dayNo}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveDayIndex(dIdx)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        isActive
                          ? 'bg-[#174B4A] text-white shadow-xs'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>Ngày {day.dayNo} ({day.activities.length} điểm)</span>
                      {hasDayWarning && (
                        <span
                          aria-label={`Ngày ${day.dayNo} có cảnh báo`}
                          className={`h-2 w-2 rounded-full ${isActive ? 'bg-amber-300' : 'bg-amber-500'}`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-4 space-y-6">
              {(showAllDays
                ? itinerary.map((day, dIdx) => ({ day, dIdx }))
                : (() => {
                    const safeIdx = Math.min(activeDayIndex, Math.max(0, itinerary.length - 1));
                    const target = itinerary[safeIdx];
                    return target ? [{ day: target, dIdx: safeIdx }] : [];
                  })()
              ).map(({ day, dIdx }) => {
                const dayOverlapCount = day.activities.reduce(
                  (count, act, idx) =>
                    idx < day.activities.length - 1 &&
                    computeLegTiming(act, day.activities[idx + 1], findLegForStop(itineraryWarnings.legs, day.dayNo, idx + 1)).overlapMinutes > 0
                      ? count + 1
                      : count,
                  0,
                );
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
                <div key={day.dayNo} className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-[#1C2928]">
                        {dayHeading(day)}
                      </span>
                      <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        {day.activities.length} điểm dừng
                      </span>
                      {dayOverlapCount > 0 && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          {dayOverlapCount} điểm trùng giờ
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {dayNeedsSync && (
                        <button
                          type="button"
                          onClick={() => resolveDayOverlaps(dIdx, 0)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                            dayOverlapCount > 0
                              ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                              : 'border-[#174B4A]/30 bg-white text-[#174B4A] hover:bg-[#174B4A]/5'
                          }`}
                        >
                          Khớp lại giờ ngày {day.dayNo}
                        </button>
                      )}
                      {itinerary.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveDay(dIdx)}
                          className="text-xs font-semibold text-rose-600 hover:underline"
                        >
                          Xóa ngày {day.dayNo}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleAddActivity(dIdx)}
                        className="flex items-center gap-1 text-xs font-bold text-[#174B4A] hover:underline"
                      >
                        <span className="material-symbols-outlined text-[16px]">add_circle</span>
                        Thêm điểm dừng
                      </button>
                    </div>
                  </div>

                  <div className="relative mt-4 space-y-3 border-l-2 border-[#C2D6CC] pl-4 sm:pl-5">
                    {day.activities.length === 0 && (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
                        Chưa có điểm dừng nào cho Ngày {day.dayNo}. Nhấn &quot;Thêm điểm dừng&quot; để bắt đầu.
                      </div>
                    )}
                    {day.activities.map((act, aIdx) => {
                      const stopWarnings = getStopWarnings(itineraryWarnings.warnings, day.dayNo, aIdx + 1);
                      const legWarnings = getLegWarnings(itineraryWarnings.warnings, day.dayNo, aIdx + 1);
                      const isLastInDay = aIdx === day.activities.length - 1;
                      const isExpanded = expandedActivityId === act.id;
                      const hasStopWarning = stopWarnings.length > 0;
                      const incomingLeg = aIdx > 0 ? findLegForStop(itineraryWarnings.legs, day.dayNo, aIdx) : undefined;
                      const outgoingLeg = !isLastInDay ? findLegForStop(itineraryWarnings.legs, day.dayNo, aIdx + 1) : undefined;
                      const incomingOverlapMinutes = aIdx > 0
                        ? computeLegTiming(day.activities[aIdx - 1], act, incomingLeg).overlapMinutes
                        : 0;
                      const rawTransport = isDemo ? act.transport : act.transportModeToNext;
                      const transportChip = rawTransport
                        ? (formatTransportModeLabel(rawTransport) ?? rawTransport)
                        : null;

                      return (
                        <React.Fragment key={act.id}>
                          <div
                            id={`stop-day-${day.dayNo}-seq-${aIdx + 1}`}
                            tabIndex={-1}
                            className={`relative rounded-xl border bg-white p-3 outline-none transition ${
                              incomingOverlapMinutes > 0
                                ? 'border-rose-300 shadow-xs'
                                : isExpanded
                                  ? 'border-[#174B4A]/45 shadow-xs'
                                  : 'border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`absolute -left-[23px] sm:-left-[27px] top-4 h-3 w-3 rounded-full border-2 ${
                                incomingOverlapMinutes > 0
                                  ? 'border-rose-500 bg-rose-100'
                                  : hasStopWarning
                                    ? 'border-amber-500 bg-amber-100'
                                    : isExpanded
                                      ? 'border-[#174B4A] bg-[#174B4A]'
                                      : 'border-[#174B4A] bg-white'
                              }`}
                            />

                            {/* Compact Timeline Header */}
                            <div className="flex items-start justify-between gap-2 sm:items-center">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() => setExpandedActivityId(isExpanded ? null : act.id)}
                                className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5 text-left sm:flex-nowrap"
                              >
                                <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#174B4A]/10 px-1.5 text-[11px] font-extrabold text-[#174B4A]">
                                  {aIdx + 1}
                                </span>
                                <span
                                  className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                                    incomingOverlapMinutes > 0
                                      ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {formatTimeRange(act.time, act.stayDurationMinutes)}
                                </span>
                                <span
                                  title={act.poiName || undefined}
                                  className={`min-w-0 truncate text-xs font-bold ${act.poiName ? 'text-[#1C2928]' : 'italic text-slate-400'}`}
                                >
                                  {act.poiName || 'Chưa chọn điểm tham quan'}
                                </span>
                                <span className="shrink-0 whitespace-nowrap rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                  {act.stayDurationMinutes || 60} phút
                                  {parseMinutes(act.time) + (act.stayDurationMinutes || 60) > 23 * 60 + 59 ? ' (kẹp đến 23:59)' : ''}
                                </span>
                                {transportChip && (
                                  <span className="shrink-0 whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                    {transportChip}
                                  </span>
                                )}
                                {incomingOverlapMinutes > 0 && (
                                  <span className="shrink-0 whitespace-nowrap rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                                    Trùng {incomingOverlapMinutes}p
                                  </span>
                                )}
                                {hasStopWarning && (
                                  <span className="shrink-0 whitespace-nowrap rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                    Có lưu ý
                                  </span>
                                )}
                              </button>

                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  disabled={aIdx === 0}
                                  aria-label={`Di chuyển điểm dừng ${aIdx + 1} lên`}
                                  onClick={() => moveActivity(dIdx, aIdx, aIdx - 1)}
                                  className="grid h-8 w-8 place-items-center rounded text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-25"
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  disabled={isLastInDay}
                                  aria-label={`Di chuyển điểm dừng ${aIdx + 1} xuống`}
                                  onClick={() => moveActivity(dIdx, aIdx, aIdx + 1)}
                                  className="grid h-8 w-8 place-items-center rounded text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-25"
                                >
                                  ↓
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setExpandedActivityId(isExpanded ? null : act.id)}
                                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                                >
                                  {isExpanded ? 'Thu gọn' : 'Chỉnh sửa'}
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Xóa điểm dừng ${aIdx + 1}`}
                                  onClick={() => handleRemoveActivity(dIdx, aIdx)}
                                  className="grid h-8 w-8 place-items-center rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                                  title="Xóa điểm dừng"
                                >
                                  <span className="material-symbols-outlined text-[18px]">delete</span>
                                </button>
                              </div>
                            </div>

                            {/* Expanded Editor */}
                            {isExpanded && (
                              <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-600">
                                    Điểm dừng <span className="text-rose-500" aria-hidden="true">*</span>
                                  </label>
                                  <div className="mt-1">
                                    {isDemo ? (
                                      <input
                                        type="text"
                                        value={act.poiName}
                                        onChange={(e) => updateActivity(dIdx, aIdx, { poiName: e.target.value })}
                                        placeholder="Nhập tên điểm tham quan..."
                                        className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs"
                                      />
                                    ) : (
                                      <PoiSelect
                                        options={availablePois}
                                        value={act.poiId}
                                        currentName={act.poiName}
                                        onSearch={!isDemo ? getSelectableTourPois : undefined}
                                        onChange={(poi) => updateActivity(dIdx, aIdx, { poiId: poi?.id, poiName: poi?.name ?? '' })}
                                      />
                                    )}
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-start">
                                  <div className="md:col-span-3">
                                    <label className="block text-[11px] font-semibold text-slate-600">
                                      Giờ bắt đầu <span className="text-rose-500" aria-hidden="true">*</span>
                                    </label>
                                    <select
                                      aria-label={`Giờ bắt đầu điểm dừng ${aIdx + 1}`}
                                      value={act.time}
                                      onChange={(e) => updateActivity(dIdx, aIdx, { time: e.target.value })}
                                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                                    >
                                      {!START_TIME_OPTIONS.includes(act.time) && <option value={act.time}>{act.time}</option>}
                                      {START_TIME_OPTIONS.map((time) => (
                                        <option key={time} value={time}>{time}</option>
                                      ))}
                                    </select>
                                  </div>

                                  <div className="md:col-span-4">
                                    <label className="block text-[11px] font-semibold text-slate-600">
                                      Lưu lại (phút) <span className="text-rose-500" aria-hidden="true">*</span>
                                    </label>
                                    <input
                                      aria-label={`Thời lượng điểm dừng ${aIdx + 1}`}
                                      type="number"
                                      min="10"
                                      step="10"
                                      value={act.stayDurationMinutes}
                                      onChange={(e) => updateActivity(dIdx, aIdx, { stayDurationMinutes: Number(e.target.value) })}
                                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                                    />
                                    <div className="mt-1.5 grid grid-cols-4 gap-1" role="group" aria-label={`Chọn nhanh thời lượng điểm dừng ${aIdx + 1}`}>
                                      {DURATION_PRESETS.map((mins) => (
                                        <button
                                          key={mins}
                                          type="button"
                                          onClick={() => updateActivity(dIdx, aIdx, { stayDurationMinutes: mins })}
                                          className={`rounded-lg border py-1 text-[11px] font-bold transition ${
                                            act.stayDurationMinutes === mins
                                              ? 'border-[#174B4A] bg-[#174B4A] text-white'
                                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                          }`}
                                        >
                                          {mins}p
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  <div className="md:col-span-5">
                                    {isDemo ? (
                                      <>
                                        <label className="block text-[11px] font-semibold text-slate-600">
                                          Phương tiện <span className="text-rose-500" aria-hidden="true">*</span>
                                        </label>
                                        <div className="mt-1">
                                          <TransportSelect value={act.transport} onChange={(value) => updateActivity(dIdx, aIdx, { transport: value })} />
                                        </div>
                                      </>
                                    ) : isLastInDay ? (
                                      <>
                                        <span className="block text-[11px] font-semibold text-slate-600">Chặng kế tiếp</span>
                                        <p className="mt-1 flex h-10 items-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-2.5 text-[11px] text-slate-500">
                                          Điểm dừng cuối trong ngày
                                        </p>
                                      </>
                                    ) : (
                                      <>
                                        <label className="block text-[11px] font-semibold text-slate-600">Phương tiện tới điểm sau</label>
                                        <div className="mt-1">
                                          <TourTransportModeSelect
                                            ariaLabel={`Phương tiện chặng tiếp theo điểm dừng ${aIdx + 1}`}
                                            placeholderLabel="Theo phương tiện chung của tour"
                                            value={act.transportModeToNext ?? null}
                                            onChange={(value) => updateActivity(dIdx, aIdx, { transportModeToNext: value })}
                                          />
                                        </div>
                                      </>
                                    )}
                                  </div>
                                </div>

                                <div>
                                  <input
                                    type="text"
                                    aria-label={`Ghi chú điểm dừng ${aIdx + 1}`}
                                    value={act.notes ?? ''}
                                    onChange={(e) => updateActivity(dIdx, aIdx, { notes: e.target.value })}
                                    placeholder="Mô tả hoạt động hoặc ghi chú thêm (tùy chọn)"
                                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 placeholder:text-slate-400"
                                  />
                                </div>
                              </div>
                            )}

                            {stopWarnings.length > 0 && (
                              <div className="mt-3">
                                <TourLegWarningBanner warnings={stopWarnings} />
                              </div>
                            )}
                          </div>
                          {!isLastInDay && (
                            <TourLegConnector
                              current={act}
                              next={day.activities[aIdx + 1]}
                              currentIndex={aIdx}
                              leg={outgoingLeg}
                              isChecking={itineraryWarnings.isChecking}
                              isDemo={isDemo}
                              onSyncFromHere={() => resolveDayOverlaps(dIdx, aIdx)}
                            />
                          )}
                          {legWarnings.length > 0 && (
                            <div className="pl-2 sm:pl-4">
                              <TourLegWarningBanner
                                anchorId={`leg-day-${day.dayNo}-seq-${aIdx + 1}`}
                                warnings={legWarnings}
                              />
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => handleAddActivity(dIdx)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#174B4A]/40 bg-white/80 py-2.5 text-xs font-bold text-[#174B4A] hover:bg-[#174B4A]/5 transition"
                    >
                      <span className="material-symbols-outlined text-[16px]">add_circle</span>
                      Thêm điểm dừng vào Ngày {day.dayNo}
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          </section>

          {/* Card 3: Inclusions, Exclusions & Policies */}
          <section id="tour-policies" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h3 className="text-base font-extrabold text-[#1C2928] border-b border-slate-100 pb-3">
              Dịch vụ bao gồm & Chính sách hủy
            </h3>

            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="field-inclusions" className="block text-xs font-bold text-[#1C2928]">
                    Bao gồm trong giá tour
                  </label>
                  <textarea
                    id="field-inclusions"
                    rows={3}
                    value={inclusions}
                    onChange={(e) => setInclusions(e.target.value)}
                    placeholder="Xe đưa đón, hướng dẫn viên, vé tham quan..."
                    className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-900 focus:border-[#174B4A] focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {INCLUSION_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setInclusions((prev) => appendBulletLine(prev, chip))}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#174B4A]/40 hover:bg-[#174B4A]/5"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                  {errors.inclusions && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">{errors.inclusions}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="field-exclusions" className="block text-xs font-bold text-[#1C2928]">
                    Không bao gồm
                  </label>
                  <textarea
                    id="field-exclusions"
                    rows={3}
                    value={exclusions}
                    onChange={(e) => setExclusions(e.target.value)}
                    placeholder="Chi phí cá nhân, tiền tip..."
                    className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-900 focus:border-[#174B4A] focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {EXCLUSION_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setExclusions((prev) => appendBulletLine(prev, chip))}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#174B4A]/40 hover:bg-[#174B4A]/5"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                  {errors.exclusions && (
                    <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">{errors.exclusions}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="field-cancellation" className="block text-xs font-bold text-[#1C2928]">
                  Chính sách hủy tour <span className="text-rose-500">*</span>
                </label>
                {isDemo ? (
                  <textarea
                    id="field-cancellation"
                    rows={2}
                    value={cancellationPolicy}
                    onChange={(e) => setCancellationPolicy(e.target.value)}
                    placeholder="Quy định hoàn hủy đối với du khách..."
                    className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-900"
                  />
                ) : (
                  <CancellationPolicySelect
                    options={catalogues.policies}
                    value={effectiveCancellationPolicy}
                    onChange={setCancellationPolicy}
                    hasError={Boolean(errors.cancellationPolicy)}
                  />
                )}
                {errors.cancellationPolicy && (
                  <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">
                    {errors.cancellationPolicy}
                  </p>
                )}
              </div>

              <TourDepositFields
                allowDeposit={allowDeposit}
                depositPercent={depositPercent}
                balanceDueDaysBeforeDeparture={balanceDueDaysBeforeDeparture}
                basePrice={basePrice}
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
        </div>

        {/* Right column: departure schedules, optional terms and media */}
        <div className="space-y-6">
          {/* Card: Departure Schedules */}
          <section id="tour-schedules-section" tabIndex={-1} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#1C2928]">Lịch khởi hành <span className="text-rose-500" aria-hidden="true">*</span></h3>
              <button
                type="button"
                onClick={handleAddSchedule}
                className="text-xs font-bold text-[#174B4A] hover:underline flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[16px]">add_circle</span>
                Thêm lịch
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label htmlFor="field-basePrice" className="block text-[11px] font-semibold text-slate-600">Giá người lớn (VNĐ) <span className="text-rose-500" aria-hidden="true">*</span></label><input id="field-basePrice" type="number" min="1" step="10000" value={basePrice} onChange={(e) => setBasePrice(Number(e.target.value))} className={`mt-1 h-10 w-full rounded-lg border px-2.5 text-xs font-mono text-slate-900 ${errors.basePrice ? 'border-rose-400' : 'border-slate-300'}`} />{formatVndHint(basePrice) && <p className="mt-1 text-[11px] font-semibold text-[#174B4A]">{formatVndHint(basePrice)}</p>}{errors.basePrice && <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">{errors.basePrice}</p>}</div>
              <div><label htmlFor="field-childPrice" className="block text-[11px] font-semibold text-slate-600">Giá trẻ em (VNĐ)</label><input id="field-childPrice" type="number" min="0" step="10000" value={childPrice ?? ''} onChange={(e) => setChildPrice(e.target.value ? Number(e.target.value) : undefined)} placeholder="Tùy chọn" className={`mt-1 h-10 w-full rounded-lg border px-2.5 text-xs font-mono text-slate-900 ${errors.childPrice ? 'border-rose-400' : 'border-slate-300'}`} />{formatVndHint(childPrice) && <p className="mt-1 text-[11px] font-semibold text-[#174B4A]">{formatVndHint(childPrice)}</p>}{errors.childPrice && <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">{errors.childPrice}</p>}</div>
              <div><label htmlFor="field-capacity" className="block text-[11px] font-semibold text-slate-600">Sức chứa tối đa <span className="text-rose-500" aria-hidden="true">*</span></label><input id="field-capacity" type="number" min="1" value={maxCapacity} onChange={(e) => setMaxCapacity(Number(e.target.value))} className={`mt-1 h-10 w-full rounded-lg border px-2.5 text-xs text-slate-900 ${errors.maxCapacity ? 'border-rose-400' : 'border-slate-300'}`} />{errors.maxCapacity && <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">{errors.maxCapacity}</p>}</div>
              <div><label htmlFor="field-duration" className="block text-[11px] font-semibold text-slate-600">Thời lượng (ngày) <span className="text-rose-500" aria-hidden="true">*</span></label><input id="field-duration" type="number" min="1" value={durationDays} onChange={(e) => handleDurationChange(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900" />{errors.durationDays && <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">{errors.durationDays}</p>}</div>
            </div>

            {errors.schedules && (
              <p id="tour-schedules" tabIndex={-1} role="alert" className="mt-3 text-xs font-semibold text-rose-600">
                {errors.schedules}
              </p>
            )}

            <div className="mt-3 space-y-3">
              {schedules.map((sch, sIdx) => (
                <div key={sch.id} className="rounded-xl border border-slate-200 p-3 bg-slate-50 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700">Khởi hành #{sIdx + 1}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDuplicateSchedule(sIdx)}
                        title="Nhân bản đợt này cộng thêm 7 ngày"
                        className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-bold text-[#174B4A] hover:bg-[#174B4A]/5"
                      >
                        +7 ngày
                      </button>
                      {schedules.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSchedule(sIdx)}
                          className="text-rose-500 hover:text-rose-700"
                        >
                          <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-slate-500">Ngày đi <span className="text-rose-500" aria-hidden="true">*</span></span>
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
                        className="w-full rounded-lg border border-slate-200 p-1 text-xs"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500">Ngày về <span className="text-rose-500" aria-hidden="true">*</span></span>
                      <input
                        type="date"
                        value={sch.returnDate}
                        onChange={(e) => {
                          const returnDate = e.target.value;
                          setSchedules((current) =>
                            current.map((item, idx) => (idx === sIdx ? { ...item, returnDate } : item)),
                          );
                        }}
                        className="w-full rounded-lg border border-slate-200 p-1 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500">Chỗ mở bán <span className="text-rose-500" aria-hidden="true">*</span></span>
                    <input
                      type="number"
                      min="1"
                      value={sch.totalCapacity}
                      onChange={(e) => {
                        const totalCapacity = Number(e.target.value);
                        setSchedules((current) =>
                          current.map((item, idx) => (idx === sIdx ? { ...item, totalCapacity } : item)),
                        );
                      }}
                      className="w-full rounded-lg border border-slate-200 p-1 text-xs"
                    />
                  </div>
                  {!isDemo && (
                    <DepartureTermsFields
                      showCoordinates
                      schedule={sch}
                      onChange={(patch) => {
                        setSchedules((current) =>
                          current.map((item, idx) => (idx === sIdx ? { ...item, ...patch } : item)),
                        );
                      }}
                    />
                  )}
                </div>
              ))}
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
                  highlightsError={errors.highlights}
                  travellerRequirementsError={errors.travellerRequirements}
                />
              </div>
            </section>
          )}

          {/* Card: Cover Photos / Media */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#1C2928]">
                Hình ảnh giới thiệu
              </h3>
              {mediaPreviews.length > 0 && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                  {mediaPreviews.length}/{MAX_TOUR_IMAGES} ảnh
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              Hỗ trợ JPG, PNG, WebP (tối đa 5MB/ảnh, tối đa {MAX_TOUR_IMAGES} ảnh). Kéo thả hoặc bấm để chọn; ảnh đầu tiên là ảnh đại diện.
            </p>

            <div className="mt-3">
              <label
                htmlFor="media-upload"
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!submitting) setIsDraggingMedia(true);
                }}
                onDragLeave={() => setIsDraggingMedia(false)}
                onDrop={handleMediaDrop}
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-4 text-center cursor-pointer transition ${
                  isDraggingMedia
                    ? 'border-[#174B4A] bg-emerald-50/40'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="material-symbols-outlined text-[28px] text-slate-400" aria-hidden="true">add_photo_alternate</span>
                <span className="mt-1 text-xs font-bold text-slate-700">Tải lên hình ảnh</span>
                <span className="text-[10px] text-slate-400">Kéo thả hoặc chọn nhiều ảnh từ thiết bị</span>
                <input
                  id="media-upload"
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  disabled={submitting}
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {errors.media && (
                <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">
                  {errors.media}
                </p>
              )}

              {mediaPreviews.length > 0 && (
                <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-2">
                  {mediaPreviews.map((src, pIdx) => (
                    <li key={src} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-1.5 shadow-xs">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`Ảnh tải lên ${pIdx + 1}`} className="aspect-[4/3] w-full rounded-lg object-cover" />
                      <input
                        type="text"
                        value={mediaCaptions[pIdx] ?? ''}
                        onChange={(e) => {
                          const value = e.target.value;
                          setMediaCaptions((current) => current.map((c, idx) => (idx === pIdx ? value : c)));
                        }}
                        placeholder="Chú thích ảnh (tùy chọn)"
                        aria-label={`Chú thích ảnh ${pIdx + 1}`}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 placeholder:text-slate-400 focus:border-[#174B4A] focus:outline-hidden"
                      />
                      <div className="flex min-h-9 flex-wrap items-center justify-between gap-1 px-1 pt-1.5 text-[11px]">
                        {pIdx === 0 ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                            Ảnh đại diện
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => setPrimaryQueuedImage(pIdx)}
                            className="font-bold text-[#174B4A] hover:underline disabled:opacity-50"
                          >
                            Đặt làm ảnh đại diện
                          </button>
                        )}
                        <div className="flex items-center gap-0.5">
                          {mediaPreviews.length > 1 && (
                            <>
                              <button
                                type="button"
                                disabled={submitting || pIdx === 0}
                                aria-label={`Di chuyển ảnh ${pIdx + 1} lên`}
                                onClick={() => moveQueuedImage(pIdx, -1)}
                                className="grid h-7 w-6 place-items-center rounded text-slate-600 hover:bg-slate-200/70 disabled:opacity-30"
                                title="Di chuyển lên"
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                disabled={submitting || pIdx === mediaPreviews.length - 1}
                                aria-label={`Di chuyển ảnh ${pIdx + 1} xuống`}
                                onClick={() => moveQueuedImage(pIdx, 1)}
                                className="grid h-7 w-6 place-items-center rounded text-slate-600 hover:bg-slate-200/70 disabled:opacity-30"
                                title="Di chuyển xuống"
                              >
                                ↓
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={submitting}
                            aria-label={`Xóa ảnh ${pIdx + 1}`}
                            onClick={() => removeQueuedImage(pIdx)}
                            className="grid h-7 w-7 place-items-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 focus-visible:bg-rose-50 focus-visible:text-rose-600 disabled:opacity-50"
                            title="Xóa ảnh"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">delete</span>
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Amber Alert Notice from Screen #41 */}
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 shadow-2xs">
            <div className="flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[20px] text-amber-600 shrink-0">
                warning
              </span>
              <p className="leading-relaxed">
                Gói tour mới được lưu ở trạng thái <strong>Bản nháp</strong>. Gói tour không thể mở bán cho du khách cho đến khi Nhân viên kiểm duyệt phê duyệt.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:pr-48 shadow-xs">
        <Link
          href={withTourDemoMode(OPERATOR_TOUR_ROUTES.list, isDemo)}
          className="w-full sm:w-auto text-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
        >
          Hủy
        </Link>
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          className="w-full sm:w-auto text-center rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
        >
          Xem trước
        </button>
        <button
          type="button"
          onClick={() => handleSave(false)}
          disabled={submitting}
          className="w-full sm:w-auto text-center rounded-xl border border-[#174B4A] bg-white px-5 py-2.5 text-xs font-bold text-[#174B4A] hover:bg-[#174B4A]/5 transition disabled:opacity-50"
        >
          {submitting ? 'Đang lưu bản nháp…' : 'Lưu bản nháp'}
        </button>
        <button
          type="button"
          onClick={() => handleSave(true)}
          disabled={submitting}
          className="w-full sm:w-auto text-center rounded-xl bg-[#174B4A] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#103B39] transition disabled:opacity-50"
        >
          {submitting ? 'Đang lưu…' : 'Lưu và gửi xét duyệt'}
        </button>
      </div>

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
                .join(', '),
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
          mediaUrls: mediaPreviews,
        }}
      />

      {validationToast && (
        <div role="alert" className="fixed bottom-20 right-5 z-[60] flex max-w-sm items-start gap-3 rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm text-rose-900 shadow-lg">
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
