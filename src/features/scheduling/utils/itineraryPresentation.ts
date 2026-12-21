/**
 * Review 2 display rules for itinerary prices, legs and edits (spec D1, D5, D9, D11).
 * Pure functions: the components only render what these return.
 */

import { formatVnd } from '@/lib/priceLabel';

import { formatVietnamTime } from '../types/schedulingTypes';

import type {
  ItinerarySuggestionDto,
  SchedulingProvenanceDto,
  StopInfeasibleDetails,
  StopInfeasibleReason,
  ItineraryDetailItemDto,
  TransportMode,
} from '../types/schedulingTypes';

/** SRS MSG35: the CSP did not finish in time, so the plan comes from the fast heuristic. */
export const CSP_FALLBACK_NOTICE =
  'Lịch trình được tạo bằng chế độ heuristic nhanh do bài toán quá phức tạp để thuật toán CSP hoàn tất kịp thời.';

export type ProvenanceTone = 'optimal' | 'best' | 'fallback' | 'manual' | 'heuristic';

export interface ProvenancePresentation {
  /** Short badge text. */
  label: string;
  /** One line explaining the label. */
  detail: string;
  tone: ProvenanceTone;
  /** A notice the traveler must see (MSG35), or null. */
  notice: string | null;
}

/**
 * ADR-002 (G3): the only place that turns the backend provenance into UI text. "Optimal by CSP" is
 * claimed only when the CSP explored every option and its order was kept. Returns null for itineraries
 * saved before provenance existed, so nothing is claimed for them.
 */
export function describeProvenance(
  provenance: SchedulingProvenanceDto | null | undefined,
): ProvenancePresentation | null {
  if (!provenance) return null;
  if (provenance.solverOutcome === 'manual_order') {
    return {
      label: 'Thứ tự do bạn sắp xếp',
      detail: 'Lịch theo thứ tự bạn đã chỉnh',
      tone: 'manual',
      notice: null,
    };
  }
  if (provenance.solverKind === 'CspFallback') {
    return {
      label: 'Chế độ heuristic nhanh',
      detail: 'Thuật toán CSP không hoàn tất kịp thời',
      tone: 'fallback',
      notice: CSP_FALLBACK_NOTICE,
    };
  }
  if (provenance.solverKind === 'Csp') {
    if (provenance.searchCompleted !== true) {
      return {
        label: 'Lịch tốt nhất CSP tìm được',
        detail: 'Nhiều lựa chọn nên CSP dừng ở giới hạn tìm kiếm; chưa chứng minh là tối ưu',
        tone: 'best',
        notice: null,
      };
    }
    if (provenance.timeOfDayRefined) {
      return {
        label: 'Xếp bởi Thuật toán CSP',
        detail: 'Thứ tự đã được chỉnh theo giờ trong ngày',
        tone: 'best',
        notice: null,
      };
    }
    return {
      label: 'Tối ưu bởi Thuật toán CSP',
      detail: 'CSP đã xét hết các phương án',
      tone: 'optimal',
      notice: null,
    };
  }
  return {
    label: 'Xếp bởi thuật toán heuristic',
    detail: 'Lịch không do thuật toán CSP chọn',
    tone: 'heuristic',
    notice: null,
  };
}

/** Badge colours per provenance tone; only a proven optimum uses the brand "verified" teal. */
export const PROVENANCE_BADGE_CLASS: Record<ProvenanceTone, string> = {
  optimal: 'border-teal-200 bg-teal-50 text-[#103B39]',
  best: 'border-sky-200 bg-sky-50 text-sky-900',
  fallback: 'border-amber-300 bg-amber-50 text-amber-900',
  manual: 'border-slate-200 bg-slate-50 text-slate-700',
  heuristic: 'border-slate-200 bg-slate-50 text-slate-700',
};

/** Success message after creating an itinerary: MSG35 for a fallback, an optimum claim only when proven. */
export function creationSuccessMessage(provenance: SchedulingProvenanceDto | null | undefined): {
  messageCode: string;
  message: string;
} {
  const view = describeProvenance(provenance);
  if (view?.tone === 'fallback') {
    return { messageCode: 'MSG35', message: CSP_FALLBACK_NOTICE };
  }
  if (view?.tone === 'optimal') {
    return {
      messageCode: 'MSG30',
      message: 'Khởi tạo lịch trình thành công! Thuật toán CSP đã tìm ra phương án tối ưu.',
    };
  }
  if (view?.tone === 'best') {
    return {
      messageCode: 'MSG30',
      message: 'Khởi tạo lịch trình thành công! Thuật toán CSP đã chọn phương án tốt nhất tìm được.',
    };
  }
  return { messageCode: 'MSG30', message: 'Khởi tạo lịch trình thành công!' };
}

/** The reason the backend gives a planned lunch break (Capstone_BE docs/UC-10-1a-api-contract.md, "Lunch break"). */
export const LUNCH_BREAK_LABEL = 'Nghỉ ăn trưa';

/** UC-10 phase 1a: the lunch break is a rest stop without a place, told apart from free rest by its reason. */
export function isLunchBreak(
  item: Partial<Pick<ItineraryDetailItemDto, 'poiId' | 'recommendationReason'>>,
): boolean {
  return item.poiId === null && item.recommendationReason?.trim() === LUNCH_BREAK_LABEL;
}

/** The one way a stop is named in the UI: its place name, the lunch break, or its position for an unnamed stop. */
export function stopDisplayName(
  item: Pick<ItineraryDetailItemDto, 'poiName' | 'sequenceNo'> &
    Partial<Pick<ItineraryDetailItemDto, 'poiId' | 'recommendationReason'>>,
): string {
  return item.poiName ?? (isLunchBreak(item) ? LUNCH_BREAK_LABEL : `điểm dừng ${item.sequenceNo}`);
}

/**
 * The time planned between two stops on top of the drive (QA 2026-12-18, BUG-02): the buffer, and any wait until
 * the next place opens. 0 when a time is missing or the plan has no spare minutes there.
 */
export function legBufferMinutes(
  leavesAt: string | null | undefined,
  arrivesAt: string | null | undefined,
  travelMinutes: number,
): number {
  if (!leavesAt || !arrivesAt) return 0;
  const minutes = Math.round((Date.parse(arrivesAt) - Date.parse(leavesAt)) / 60_000) - travelMinutes;
  return Number.isFinite(minutes) && minutes > 0 ? minutes : 0;
}

/** The largest buffer the plan adds to one leg by default; anything longer also holds a wait. */
const USUAL_LEG_BUFFER_MINUTES = 15;

export function legBufferLabel(minutes: number): string | null {
  if (minutes <= 0) return null;
  return `${formatMinutes(minutes)} dự phòng${minutes > USUAL_LEG_BUFFER_MINUTES ? ' và chờ' : ''}`;
}

type CountableItem = { kind?: string; itemKind?: string };

const kindOf = (item: CountableItem) => item.kind ?? item.itemKind;

/** Places the traveler visits. Rests, the start and the end are never counted as places (BUG-20). */
export function countVisits(items: readonly CountableItem[]): number {
  return items.filter((item) => kindOf(item) === 'Visit').length;
}

/** "3 điểm tham quan · 1 chặng nghỉ", the one way the number of stops is written. */
export function stopCountLabel(items: readonly CountableItem[]): string {
  const rests = items.filter((item) => kindOf(item) === 'Rest').length;
  return `${countVisits(items)} điểm tham quan${rests > 0 ? ` · ${rests} chặng nghỉ` : ''}`;
}

// Lives in `@/lib/address` so other features can use it; kept here for the scheduling imports.
export { withoutPostcode } from '@/lib/address';

/** 17:00 to 05:59 in Vietnam: the trip starts without sun, so it needs no sunscreen advice (BUG-12, QA-01). */
export function startsOutsideDaylight(startIso: string | null | undefined): boolean {
  if (!startIso) return false;
  const hour = Number(formatVietnamTime(startIso).slice(0, 2));
  return hour >= 17 || hour < 6;
}

export const MIN_STAY_MINUTES = 15;
export const MAX_STAY_MINUTES = 600;
const STAY_MINUTES_MESSAGE = `Thời gian dừng mỗi điểm phải từ ${MIN_STAY_MINUTES} đến ${MAX_STAY_MINUTES} phút.`;

/** What is wrong with the stay minutes the traveler typed for a stop, or null when they can be sent (QA-16). */
export function stayMinutesError(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return STAY_MINUTES_MESSAGE;
  const minutes = Number(trimmed);
  return minutes < MIN_STAY_MINUTES || minutes > MAX_STAY_MINUTES ? STAY_MINUTES_MESSAGE : null;
}

/** UV index from which the weather tips ask for sunscreen. */
export const SUNSCREEN_UV_INDEX = 3;

/**
 * Whether the notes should tell the traveler to bring sunscreen: never for a night or pre-dawn start, never when the
 * forecast peaks below UV 3 (QA-01), and by default when the forecast is not known.
 */
export function advisesSunscreen(startIso: string | null | undefined, maxUvIndex: number | null): boolean {
  if (startsOutsideDaylight(startIso)) return false;
  return maxUvIndex === null || maxUvIndex >= SUNSCREEN_UV_INDEX;
}

export interface ItineraryCostSplit {
  tickets: number;
  food: number;
  total: number;
  /** Visit stops whose price is not known yet. */
  unknownCount: number;
}

/** D11-7: split visit costs into tickets and food (client-side by costKind). */
export function splitItineraryCosts(
  items: Array<Pick<ItineraryDetailItemDto, 'kind' | 'poiId' | 'estimatedCost' | 'costKind'>>,
): ItineraryCostSplit {
  let tickets = 0;
  let food = 0;
  let unknownCount = 0;
  for (const item of items) {
    if (item.kind !== 'Visit' || item.poiId === null) continue;
    if (item.estimatedCost === null || item.estimatedCost === undefined) {
      unknownCount += 1;
      continue;
    }
    if (item.costKind === 'AverageSpend') food += item.estimatedCost;
    else tickets += item.estimatedCost;
  }
  return { tickets, food, total: tickets + food, unknownCount };
}

/** "850 m" under one kilometre, otherwise "9,4 km"; null when the distance is unknown. */
export function formatLegDistance(meters: number | null | undefined): string | null {
  if (meters === null || meters === undefined || !Number.isFinite(meters)) return null;
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = Math.round(meters / 100) / 10;
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(km)} km`;
}

export function formatMinutes(minutes: number): string {
  const total = Math.round(Math.abs(minutes));
  if (total < 60) return `${total} phút`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`;
}

export function formatLegDuration(minutes: number): string {
  return `khoảng ${formatMinutes(minutes)}`;
}

/** Average walking pace used for the "you could walk" hint (≈ 4.8 km/h). */
const WALKING_METERS_PER_MINUTE = 80;

/** D5: a leg under 1 km that is not walked suggests walking instead. */
export function walkHint(
  meters: number | null | undefined,
  mode: TransportMode | null | undefined,
): string | null {
  if (meters === null || meters === undefined || meters >= 1000 || mode === 'Walking') return null;
  const minutes = Math.max(1, Math.ceil(meters / WALKING_METERS_PER_MINUTE));
  return `Gần, có thể đi bộ ~${minutes} phút`;
}

export const LEG_MODE_LABELS: Record<TransportMode, string> = {
  Walking: '🚶 Đi bộ',
  Motorbike: '🛵 Xe máy',
  Car: '🚗 Ô tô/taxi',
  PublicTransit: '🚌 Xe buýt',
};

export const MOTORBIKE_ESTIMATE_NOTE = 'ⓘ Thời gian xe máy là ước tính theo đường ô tô';

export const RADIUS_WARNING_THRESHOLD_KM = 30;

/** D9 fallback: a wide radius makes long rides likely. */
export function radiusWarning(radiusKm: number): string | null {
  if (radiusKm <= RADIUS_WARNING_THRESHOLD_KM) return null;
  return `Bán kính ${radiusKm} km khá rộng: lịch trình có thể gồm những chặng đi xa và mất nhiều thời gian di chuyển.`;
}

function arrivalMinutes(iso: string): number | null {
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? null : Math.round(time / 60000);
}

/** D11-3: arrival shift (minutes, + later / - earlier) of each POI kept between two versions. */
export function diffArrivalMinutes(
  before: ItineraryDetailItemDto[],
  after: ItineraryDetailItemDto[],
): Map<number, number> {
  const previous = new Map<number, number>();
  for (const item of before) {
    if (item.poiId === null || item.kind !== 'Visit') continue;
    const minutes = arrivalMinutes(item.plannedArrival);
    if (minutes !== null) previous.set(item.poiId, minutes);
  }
  const shifts = new Map<number, number>();
  for (const item of after) {
    if (item.poiId === null || item.kind !== 'Visit') continue;
    const old = previous.get(item.poiId);
    const now = arrivalMinutes(item.plannedArrival);
    if (old === undefined || now === null || now === old) continue;
    shifts.set(item.poiId, now - old);
  }
  return shifts;
}

export function arrivalShiftLabel(deltaMinutes: number): string {
  return deltaMinutes > 0
    ? `⟲ lùi ${formatMinutes(deltaMinutes)}`
    : `⟲ sớm hơn ${formatMinutes(deltaMinutes)}`;
}

/** "HH:mm" of an ISO instant in Vietnam time, or null. */
function vietnamClock(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export type PoiNameLookup = (poiId: number | null) => string | null;

interface ReasonContext {
  plannedArrival?: string | null;
  closesAt: string | null;
  overflowMinutes: number | null;
  overflowVnd: number | null;
}

/**
 * Why a stop does not fit, as a lower-case predicate about that stop. The single source of these texts
 * for both the save error (§3.4) and the greyed suggestions (§3.5).
 */
const REASON_TEXT: Record<StopInfeasibleReason, (context: ReasonContext) => string> = {
  ClosedAtArrival: ({ plannedArrival, closesAt }) => {
    const arrival = vietnamClock(plannedArrival ?? null);
    if (closesAt && arrival) return `đóng cửa lúc ${closesAt}, dự kiến đến lúc ${arrival}`;
    return closesAt ? `đã đóng cửa khi đến (đóng lúc ${closesAt})` : 'đã đóng cửa khi đến';
  },
  ExceedsEndTime: ({ overflowMinutes }) =>
    overflowMinutes ? `vượt giờ kết thúc ${formatMinutes(overflowMinutes)}` : 'vượt giờ kết thúc',
  ExceedsBudget: ({ overflowVnd }) =>
    overflowVnd ? `vượt ngân sách ${formatVnd(overflowVnd)}` : 'vượt ngân sách',
  OutsideRadius: () => 'nằm ngoài bán kính khám phá',
  Inactive: () => 'không còn hoạt động',
  NoOpeningHours: () => 'chưa có giờ mở cửa',
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** D4: Vietnamese explanation of a 422 `itinerary.stop_infeasible`, naming the failing stop. */
export function describeStopInfeasible(
  details: StopInfeasibleDetails,
  nameOf: PoiNameLookup,
): string {
  const prefix = 'Không thể lưu thay đổi: ';
  if (!details.reason) return `${prefix}lịch trình mới không còn khả thi.`;
  const resolvedName = nameOf(details.poiId);
  if (!resolvedName && details.reason === 'ExceedsEndTime') {
    return `${prefix}lịch trình ${REASON_TEXT[details.reason](details)}.`;
  }
  const name = resolvedName ?? 'địa điểm này';
  return `${prefix}"${name}" ${REASON_TEXT[details.reason](details)}.`;
}

/** UC-10 multi-day: Vietnamese message for 422 `trip.place_used_on_another_day`. */
export function describePlaceUsedOnAnotherDay(
  details: { poiId: number | null; dayNo: number | null },
  nameOf?: PoiNameLookup,
): string {
  const resolvedName = details.poiId !== null ? nameOf?.(details.poiId) ?? null : null;
  if (details.dayNo !== null && details.dayNo > 0) {
    if (resolvedName) {
      return `Không thể thêm "${resolvedName}" vì địa điểm này đã nằm trong Ngày ${details.dayNo} của chuyến đi.`;
    }
    return `Địa điểm này đã nằm trong Ngày ${details.dayNo} của chuyến đi. Mỗi địa điểm chỉ có thể xuất hiện ở một ngày.`;
  }
  if (resolvedName) {
    return `Không thể thêm "${resolvedName}" vì địa điểm này đã có ở một ngày khác trong chuyến đi.`;
  }
  return 'Địa điểm này đã có ở một ngày khác trong chuyến đi. Mỗi địa điểm chỉ có thể xuất hiện ở một ngày.';
}

/** D11-2: short reason shown on a suggestion. */
export function unfitReasonLabel(
  suggestion: Pick<
    ItinerarySuggestionDto,
    'poiId' | 'unfitReason' | 'unfitPoiId' | 'overflowMinutes' | 'overflowVnd' | 'closesAt'
  >,
  nameOf: PoiNameLookup,
): string {
  if (!suggestion.unfitReason) return 'Không vừa lịch trình hiện tại';
  if (suggestion.unfitReason === 'ExceedsEndTime') {
    return suggestion.overflowMinutes
      ? `Vượt giờ kết thúc ${formatMinutes(suggestion.overflowMinutes)}`
      : 'Vượt giờ kết thúc';
  }
  const text = REASON_TEXT[suggestion.unfitReason](suggestion);

  // A later stop it pushes past closing time is named; otherwise the reason is about this place.
  const otherStop =
    suggestion.unfitPoiId !== null && suggestion.unfitPoiId !== suggestion.poiId
      ? nameOf(suggestion.unfitPoiId)
      : null;
  return otherStop ? `Làm "${otherStop}" ${text}` : capitalize(text);
}


function vietnamDay(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

const time = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : Number.NaN);

/**
 * D11-1: index of the item after which the "🍜 Bữa trưa?" card goes — the leg closest to 12:00 — when
 * the trip covers 11:00–13:30 (Vietnam time) and has no food stop yet; otherwise null.
 */
export function lunchCardAfterIndex(
  items: ItineraryDetailItemDto[],
  validFrom: string | null | undefined,
  validTo: string | null | undefined,
): number | null {
  if (items.length === 0) return null;
  if (items.some((item) => item.kind === 'Visit' && item.costKind === 'AverageSpend')) return null;

  const start = Number.isNaN(time(validFrom)) ? time(items[0].plannedArrival) : time(validFrom);
  const end = Number.isNaN(time(validTo))
    ? time(items[items.length - 1].plannedDeparture)
    : time(validTo);
  if (Number.isNaN(start) || Number.isNaN(end)) return null;

  const days = [...new Set(items.map((item) => vietnamDay(item.plannedArrival)).filter(Boolean))];
  const lunchDay = days.find((day) =>
    start <= time(`${day}T11:00:00+07:00`) && end >= time(`${day}T13:30:00+07:00`));
  if (!lunchDay) return null;

  const noon = time(`${lunchDay}T12:00:00+07:00`);
  const lastLeg = Math.max(items.length - 2, 0);
  let best: number | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let index = 0; index <= lastLeg; index += 1) {
    const leave = time(items[index].plannedDeparture);
    const arrive = items[index + 1] ? time(items[index + 1].plannedArrival) : leave;
    if (Number.isNaN(leave) || Number.isNaN(arrive)) continue;
    const distance = Math.abs((leave + arrive) / 2 - noon);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return best;
}

/**
 * UC-10: the sentence a stop shows. The AI sentence (`friendlyExplanation`) when it has text, else the
 * recommendation reason; never both. Whitespace-only text counts as empty, so a blank AI sentence cannot hide
 * the reason.
 */
export function stopExplanation(
  item: { friendlyExplanation?: string | null; recommendationReason?: string | null },
): string | null {
  const friendly = item.friendlyExplanation?.trim();
  if (friendly) return friendly;
  const reason = item.recommendationReason?.trim();
  return reason ? reason : null;
}

const POI_CATEGORY_VI_MAP: Record<string, string> = {
  nature: 'Thiên nhiên',
  'natural attraction': 'Thiên nhiên',
  beach: 'Bãi biển',
  culture: 'Văn hóa',
  heritage: 'Di sản',
  'culture & museum': 'Bảo tàng & Văn hóa',
  'culture & heritage': 'Văn hóa & Di sản',
  museum: 'Bảo tàng',
  shopping: 'Mua sắm',
  entertainment: 'Giải trí',
  viewpoint: 'Điểm ngắm cảnh',
  relaxation: 'Thư giãn',
  architecture: 'Kiến trúc',
  'food & drink': 'Ẩm thực',
  restaurant: 'Ẩm thực',
  cafe: 'Cà phê',
  'theme park': 'Công viên giải trí',
  'water park': 'Công viên nước',
  park: 'Công viên',
  religious: 'Tâm linh',
  landmark: 'Danh thắng',
  nightlife: 'Giải trí đêm',
};

/** Maps common English POI category names to Vietnamese; preserves already-localized strings. */
export function formatPoiCategoryVi(category?: string | null): string | null {
  const trimmed = category?.trim();
  if (!trimmed) return null;
  return POI_CATEGORY_VI_MAP[trimmed.toLowerCase()] ?? trimmed;
}
