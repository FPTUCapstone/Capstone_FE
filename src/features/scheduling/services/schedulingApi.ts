/**
 * TripMate UC-10 — Create Scheduling Request API Client
 * Connects to ASP.NET Core 8 backend endpoint POST /api/v1/scheduling-requests
 * with Idempotency-Key header and Bearer token.
 */

import { vietnameseText } from '@/lib/vietnameseText';
import { AuthStorage } from '@/features/auth/session/authSession';
import { getApiBase } from '@/lib/apiBase';
import { bodyRecord, messageForStatus, requestJson } from '@/lib/jsonRequest';
import {
  CreateSchedulingRequestPayload,
  CreateTripPayload,
  SchedulingResponseDto,
  SchedulingItemDto,
  TripResponseDto,
  isValidSchedulingResponseDto,
  isValidTripResponseDto,
  ItineraryDetailDto,
  isValidItineraryDetailDto,
  isValidItineraryId,
  isValidItinerarySuggestionsDto,
  parseWeatherTipsResponse,
  parsePreTripCheckResponse,
  parsePlanFeasibilityResponse,
  PreTripCheckDto,
  PlanFeasibilityDto,
  WeatherTipsDto,
  isStopInfeasibleReason,
  ItineraryStopInput,
  ItinerarySuggestionsDto,
  RemovedStopInput,
  StopInfeasibleDetails,
  SuggestionQuery,
  TransportMode,
} from '../types/schedulingTypes';
import type { SchedulingRequestInputDto } from '../utils/planInput';
import {
  creationSuccessMessage,
  describePlaceUsedOnAnotherDay,
} from '../utils/itineraryPresentation';

export class ItineraryHttpError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'ItineraryHttpError';
    this.status = status;
    this.code = code;
  }
}

export function isDemoAllowedInCurrentEnv(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.NEXT_PUBLIC_ENABLE_DEMO_FIXTURES === 'true'
  );
}

export interface CreateSchedulingResult {
  success: boolean;
  messageCode: string;
  message: string;
  data: SchedulingResponseDto;
}

export interface SchedulingApiError {
  code?: string;
  message: string;
  status?: number;
  errors?: Record<string, string>;
  dayNo?: number;
  retryAfterSeconds?: number;
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Demo / test fixture helper for generating an itinerary structure.
 * Note: Marked for testing/preview purposes; NOT invoked during production request failures.
 */
export function generateDemoItineraryFixture(payload: CreateSchedulingRequestPayload): SchedulingResponseDto {
  const startDateTime = new Date(payload.startAt);
  const items: SchedulingItemDto[] = [];

  const pois = [
    {
      id: 1,
      name: 'Bảo tàng Điêu khắc Chăm Đà Nẵng',
      stayMin: 60,
      cost: 60000,
      travelMin: 15,
      reason: 'Phù hợp với sở thích Văn hóa & Di sản',
    },
    {
      id: 2,
      name: 'Cầu Rồng & Bờ sông Hàn',
      stayMin: 45,
      cost: 0,
      travelMin: 20,
      reason: 'Biểu tượng Đà Nẵng, nằm trên tuyến di chuyển tối ưu',
    },
    {
      id: 3,
      name: 'Bữa trưa đặc sản Mì Quảng Bà Mua',
      stayMin: 50,
      cost: 65000,
      travelMin: 25,
      kind: 'Rest' as const,
      reason: 'Điểm dừng nghỉ trưa nạp năng lượng & thưởng thức ẩm thực miền Trung',
    },
    {
      id: 4,
      name: 'Chùa Linh Ứng - Bán đảo Sơn Trà',
      stayMin: 75,
      cost: 0,
      travelMin: 30,
      reason: 'Cảnh quan biển ngoạn mục, tượng Phật Bà Quan Âm cao 67m',
    },
    {
      id: 5,
      name: 'Bãi biển Mỹ Khê',
      stayMin: 60,
      cost: 30000,
      travelMin: 20,
      reason: 'Top bãi biển quyến rũ nhất hành tinh, thích hợp dạo biển chiều',
    },
    {
      id: 6,
      name: 'Chợ Đêm Helio & Ẩm thực đêm',
      stayMin: 60,
      cost: 150000,
      travelMin: null,
      reason: 'Thiên đường ẩm thực đêm, giải trí và mua sắm quà lưu niệm',
    },
  ];

  let currentMinutes = 0;
  let currentCost = 0;
  const targetMinutes = Math.min(payload.availableMinutes, 720);

  for (let i = 0; i < pois.length; i++) {
    const poi = pois[i];
    const itemTotal = poi.stayMin + (poi.travelMin ?? 0);
    if (currentMinutes + itemTotal > targetMinutes && items.length >= 2) {
      break;
    }

    const arrival = new Date(startDateTime.getTime() + currentMinutes * 60000);
    const departure = new Date(arrival.getTime() + poi.stayMin * 60000);

    items.push({
      sequenceNo: items.length + 1,
      poiId: poi.id,
      poiName: poi.name,
      itemKind: (poi.kind ?? 'Visit') as 'Visit' | 'Rest',
      plannedArrival: arrival.toISOString(),
      plannedDeparture: departure.toISOString(),
      stayDurationMinutes: poi.stayMin,
      travelDurationToNextMinutes: poi.travelMin,
      estimatedCost: poi.cost,
      isMandatory: i === 0,
      recommendationReason: poi.reason,
    });

    currentMinutes += itemTotal;
    currentCost += poi.cost;
  }

  const generatedItineraryId = Math.floor(Date.now() % 1000000) + 100;
  const requestId = Math.floor(Math.random() * 9000) + 1000;

  return {
    schedulingRequestId: requestId,
    itineraryId: generatedItineraryId,
    title: `Lịch trình khám phá Đà Nẵng (${Math.round(currentMinutes / 60)} giờ)`,
    status: 'OptimalGenerated',
    totalEstimatedCost: currentCost,
    totalDurationMinutes: currentMinutes,
    items,
  };
}

/**
 * Submit a new scheduling request (UC-10).
 * Calls real ASP.NET Core 8 backend endpoint POST /api/v1/scheduling-requests with Idempotency-Key.
 *
 * In accordance with TripMate integration policy:
 * - If backend responds 201 Created: runtime-validates response contract (isValidSchedulingResponseDto) and returns success.
 * - UC-11 retrieves persisted itinerary detail authoritatively via the server GET flow. No sessionStorage itinerary cache exists.
 * - If backend responds with error or network fails: throws real ProblemDetails / SchedulingApiError.
 * - Silent fake fallback is strictly prohibited.
 */
export async function createSchedulingRequest(
  payload: CreateSchedulingRequestPayload,
  options?: {
    accessToken?: string;
    idempotencyKey?: string;
  },
): Promise<CreateSchedulingResult> {
  const context = AuthStorage.getContext();
  const token = options?.accessToken ?? context?.accessToken;
  const idempotencyKey = options?.idempotencyKey ?? generateIdempotencyKey();
  const API_BASE = getApiBase();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Idempotency-Key': idempotencyKey,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/scheduling-requests`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
    });
  } catch {
    throw {
      code: 'network.unavailable',
      message:
        'Không thể kết nối đến máy chủ TripMate. Vui lòng kiểm tra kết nối mạng và thử lại sau.',
      status: 503,
    } satisfies SchedulingApiError;
  }

  if (res.status === 201) {
    let body: unknown;

    try {
      body = await res.json();
    } catch {
      throw {
        code: 'server.malformed_response',
        message: 'Dữ liệu phản hồi từ máy chủ không hợp lệ.',
        status: 502,
      } satisfies SchedulingApiError;
    }

    if (!isValidSchedulingResponseDto(body)) {
      throw {
        code: 'server.invalid_contract',
        message: 'Cấu trúc dữ liệu lịch trình không khớp hợp đồng TripMate.',
        status: 502,
      } satisfies SchedulingApiError;
    }

    return {
      success: true,
      ...creationSuccessMessage(body.provenance),
      data: body,
    };
  }

  // Handle BE errors (400, 401, 403, 409, 422, 5xx)
  let body: Record<string, unknown> = {};
  try {
    body = bodyRecord(await res.json());
  } catch {
    // non-JSON
  }

  const detail =
    vietnameseText(body.detail) ?? vietnameseText(body.message) ?? vietnameseText(body.title);
  const errorCode = (body.errorCode as string) ?? (body.code as string) ?? undefined;
  const rawErrors = body.errors as Record<string, string | string[]> | undefined;
  let fieldErrors: Record<string, string> | undefined;

  if (rawErrors && typeof rawErrors === 'object') {
    fieldErrors = Object.fromEntries(
      Object.entries(rawErrors).map(([k, v]) => [k, vietnameseText(Array.isArray(v) ? v[0] : v) ?? 'Giá trị không hợp lệ.']),
    );
  }

  if (res.status === 401) {
    throw {
      code: errorCode || 'auth.unauthorized',
      message:
        'Phiên đăng nhập đã hết hạn hoặc bạn chưa đăng nhập. Vui lòng đăng nhập tài khoản Du khách để tạo lịch trình.',
      status: 401,
      errors: fieldErrors,
    } satisfies SchedulingApiError;
  }

  if (res.status === 403) {
    throw {
      code: errorCode || 'auth.forbidden',
      message: 'Tài khoản hiện tại không có quyền tạo lịch trình du lịch.',
      status: 403,
      errors: fieldErrors,
    } satisfies SchedulingApiError;
  }

  if (res.status === 409) {
    throw {
      code: errorCode || 'planning.conflict',
      message:
        detail || 'Yêu cầu tạo lịch trình bị trùng lặp hoặc đang được xử lý. Vui lòng kiểm tra lại.',
      status: 409,
      errors: fieldErrors,
    } satisfies SchedulingApiError;
  }

  if (res.status === 422) {
    throw {
      code: errorCode || 'planning.constraints_infeasible',
      message:
        detail ||
        'Ràng buộc thời gian hoặc khu vực không khả thi để tạo lịch trình. Vui lòng mở rộng bán kính hoặc thời lượng.',
      status: 422,
      errors: fieldErrors,
    } satisfies SchedulingApiError;
  }

  if (res.status === 429) throw generationRateLimitError(res, body, errorCode, fieldErrors);

  if (errorCode === GENERATION_TIMEOUT_CODE) {
    throw {
      code: GENERATION_TIMEOUT_CODE,
      message: GENERATION_TIMEOUT_MESSAGE,
      status: res.status,
      errors: fieldErrors,
    } satisfies SchedulingApiError;
  }

  throw {
    code: errorCode || 'scheduling.failed',
    message:
      detail ||
      'Yêu cầu tạo lịch trình không thành công. Vui lòng kiểm tra lại thông tin và thử lại.',
    status: res.status,
    errors: fieldErrors,
  } satisfies SchedulingApiError;
}

/** The input of an earlier plan, so that "plan again" starts from that trip and not from the last form typed. */
export async function getSchedulingRequestInput(schedulingRequestId: number): Promise<SchedulingRequestInputDto> {
  const token = AuthStorage.getContext()?.accessToken;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${getApiBase()}/scheduling-requests/${schedulingRequestId}`, {
    credentials: 'include',
    headers,
  });
  if (!res.ok) throw new Error(`planning input ${res.status}`);
  const body = (await res.json()) as SchedulingRequestInputDto;
  if (!body?.start || !body.exploration || !Array.isArray(body.mandatoryPois)) {
    throw new Error('planning input shape');
  }
  return body;
}

export async function previewSchedulingRequest(
  payload: CreateSchedulingRequestPayload,
  options?: { accessToken?: string },
): Promise<PlanFeasibilityDto | null> {
  const context = AuthStorage.getContext();
  const token = options?.accessToken ?? context?.accessToken;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  try {
    const res = await fetch(`${getApiBase()}/scheduling-requests/preview`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const body = await res.json();
    return parsePlanFeasibilityResponse(body);
  } catch {
    return null;
  }
}

/**
 * Explicit DEMO_ONLY fixture for visual development and automated testing.
 * Strictly labeled so that it is never presented as authentic user data.
 * The caller is responsible for enforcing the environment and explicit-intent gate.
 */
function getDemoItineraryFixture(
  itineraryId: number | string = 'DEMO_ONLY',
): ItineraryDetailDto {
  const numericId = typeof itineraryId === 'number' ? itineraryId : 999999;
  const now = Date.now();
  const startTime = new Date(now + 86400000);

  return {
    itineraryId: numericId,
    schedulingRequestId: 1001,
    title: '[DEMO_ONLY] Lịch trình khám phá Đà Nẵng',
    version: 1,
    status: 'DEMO_FIXTURE',
    validFrom: startTime.toISOString(),
    validTo: new Date(startTime.getTime() + 480 * 60000).toISOString(),
    canManage: true,
    totalEstimatedCost: 305000,
    totalDurationMinutes: 480,
    isDemoFixture: true,
    items: [
      {
        itemId: 1,
        sequenceNo: 1,
        poiId: 1,
        poiName: 'Bảo tàng Điêu khắc Chăm Đà Nẵng',
        category: 'Văn hóa & Di sản',
        kind: 'Visit',
        plannedArrival: startTime.toISOString(),
        plannedDeparture: new Date(startTime.getTime() + 60 * 60000).toISOString(),
        travelDurationFromPreviousMinutes: null,
        stayDurationMinutes: 60,
        estimatedCost: 60000,
        isMandatory: true,
        recommendationReason: 'Phù hợp với sở thích Văn hóa & Di sản',
        isUnavailable: false,
      },
      {
        itemId: 2,
        sequenceNo: 2,
        poiId: 2,
        poiName: 'Cầu Rồng & Bờ sông Hàn',
        category: 'Kiến trúc & Cảnh quan',
        kind: 'Visit',
        plannedArrival: new Date(startTime.getTime() + 75 * 60000).toISOString(),
        plannedDeparture: new Date(startTime.getTime() + 120 * 60000).toISOString(),
        travelDurationFromPreviousMinutes: 15,
        stayDurationMinutes: 45,
        estimatedCost: 0,
        isMandatory: false,
        recommendationReason: 'Biểu tượng Đà Nẵng, nằm trên tuyến di chuyển tối ưu',
        isUnavailable: false,
      },
      {
        itemId: 3,
        sequenceNo: 3,
        poiId: 3,
        poiName: 'Bữa trưa đặc sản Mì Quảng Bà Mua',
        category: 'Ẩm thực',
        kind: 'Rest',
        plannedArrival: new Date(startTime.getTime() + 140 * 60000).toISOString(),
        plannedDeparture: new Date(startTime.getTime() + 190 * 60000).toISOString(),
        travelDurationFromPreviousMinutes: 20,
        stayDurationMinutes: 50,
        estimatedCost: 65000,
        isMandatory: false,
        recommendationReason: 'Điểm dừng nghỉ trưa nạp năng lượng & thưởng thức ẩm thực miền Trung',
        isUnavailable: false,
      },
      {
        itemId: 4,
        sequenceNo: 4,
        poiId: 4,
        poiName: 'Chùa Linh Ứng - Bán đảo Sơn Trà',
        category: 'Tâm linh & Cảnh quan',
        kind: 'Visit',
        plannedArrival: new Date(startTime.getTime() + 215 * 60000).toISOString(),
        plannedDeparture: new Date(startTime.getTime() + 290 * 60000).toISOString(),
        travelDurationFromPreviousMinutes: 25,
        stayDurationMinutes: 75,
        estimatedCost: 0,
        isMandatory: false,
        recommendationReason: 'Cảnh quan biển ngoạn mục, tượng Phật Bà Quan Âm cao 67m',
        isUnavailable: false,
      },
      {
        itemId: 5,
        sequenceNo: 5,
        poiId: 5,
        poiName: 'Bãi biển Mỹ Khê',
        category: 'Biển & Nghỉ dưỡng',
        kind: 'Visit',
        plannedArrival: new Date(startTime.getTime() + 320 * 60000).toISOString(),
        plannedDeparture: new Date(startTime.getTime() + 380 * 60000).toISOString(),
        travelDurationFromPreviousMinutes: 30,
        stayDurationMinutes: 60,
        estimatedCost: 30000,
        isMandatory: false,
        recommendationReason: 'Top bãi biển quyến rũ nhất hành tinh, thích hợp dạo biển chiều',
        isUnavailable: false,
      },
      {
        itemId: 6,
        sequenceNo: 6,
        poiId: 6,
        poiName: 'Chợ Đêm Helio & Ẩm thực đêm',
        category: 'Mua sắm & Ẩm thực',
        kind: 'Visit',
        plannedArrival: new Date(startTime.getTime() + 400 * 60000).toISOString(),
        plannedDeparture: new Date(startTime.getTime() + 460 * 60000).toISOString(),
        travelDurationFromPreviousMinutes: 20,
        stayDurationMinutes: 60,
        estimatedCost: 150000,
        isMandatory: false,
        recommendationReason: 'Thiên đường ẩm thực đêm, giải trí và mua sắm quà lưu niệm',
        isUnavailable: false,
      },
    ],
  };
}

/**
 * Retrieve an itinerary by its ID (UC-11).
 *
 * Authoritative Server Architecture:
 * 1. Validates itineraryId format before dispatching network request.
 * 2. A non-production environment flag and explicit demo intent are both required for fixtures.
 * 3. In production, demo fixtures are completely locked down regardless of the public flag.
 * 4. Calls real ASP.NET Core 8 backend endpoint GET /api/v1/itineraries/{itineraryId} with Traveler Bearer token.
 * 5. On 200 OK: executes runtime validation (isValidItineraryDetailDto).
 * 6. On 401/403/404/5xx or network error: throws typed ItineraryHttpError.
 */
export async function getItineraryById(
  itineraryId: number | string,
  options?: {
    accessToken?: string;
    allowDemoFixture?: boolean;
  },
): Promise<ItineraryDetailDto> {
  const isDemoExplicitlyRequested =
    options?.allowDemoFixture === true ||
    String(itineraryId).toLowerCase() === 'demo' ||
    String(itineraryId).toUpperCase() === 'DEMO_ONLY';

  if (isDemoAllowedInCurrentEnv() && isDemoExplicitlyRequested) {
    return getDemoItineraryFixture(itineraryId);
  }

  // Route ID Validation
  if (!isValidItineraryId(itineraryId)) {
    throw new ItineraryHttpError(
      404,
      `Không tìm thấy lịch trình. Mã lịch trình "${itineraryId}" không hợp lệ.`,
      'itinerary.invalid_id',
    );
  }

  const numericId = typeof itineraryId === 'number' ? itineraryId : parseInt(itineraryId, 10);
  const context = AuthStorage.getContext();
  const token = options?.accessToken ?? context?.accessToken;
  const API_BASE = getApiBase();

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/itineraries/${numericId}`, {
      method: 'GET',
      credentials: 'include',
      headers,
    });
  } catch {
    throw new ItineraryHttpError(
      503,
      'Không thể kết nối đến máy chủ TripMate. Vui lòng kiểm tra kết nối mạng và thử lại sau.',
      'network.unavailable',
    );
  }

  if (res.status === 200) {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw new ItineraryHttpError(
        502,
        'Dữ liệu phản hồi từ máy chủ không hợp lệ.',
        'server.malformed_response',
      );
    }

    if (!isValidItineraryDetailDto(body)) {
      throw new ItineraryHttpError(
        502,
        'Cấu trúc dữ liệu chi tiết lịch trình không khớp hợp đồng TripMate.',
        'server.invalid_contract',
      );
    }

    return body;
  }

  if (res.status === 401) {
    throw new ItineraryHttpError(
      401,
      'Phiên đăng nhập đã hết hạn hoặc bạn chưa đăng nhập. Vui lòng đăng nhập tài khoản Du khách để xem lịch trình.',
      'auth.unauthorized',
    );
  }

  if (res.status === 403) {
    throw new ItineraryHttpError(
      403,
      'Bạn không có quyền xem lịch trình này.',
      'auth.forbidden',
    );
  }

  if (res.status === 404) {
    throw new ItineraryHttpError(
      404,
      'Không tìm thấy lịch trình.',
      'itinerary.not_found',
    );
  }

  throw new ItineraryHttpError(
    res.status,
    'Không thể tải lịch trình từ máy chủ. Vui lòng thử lại sau.',
    'server.error',
  );
}

type ItineraryMutationOptions = {
  accessToken?: string;
  idempotencyKey?: string;
};

const networkUnavailable = () =>
  new ItineraryHttpError(
    503,
    'Không thể kết nối đến máy chủ TripMate. Vui lòng thử lại sau.',
    'network.unavailable',
  );

async function mutateItinerary(
  itineraryId: number,
  path: string,
  method: 'POST' | 'PUT',
  options?: ItineraryMutationOptions,
  body?: unknown,
): Promise<ItineraryDetailDto> {
  if (!isValidItineraryId(itineraryId)) {
    throw new ItineraryHttpError(404, 'Không tìm thấy lịch trình.', 'itinerary.invalid_id');
  }

  const response = await requestJson(`${getApiBase()}/itineraries/${itineraryId}${path}`, {
    method,
    accessToken: options?.accessToken ?? AuthStorage.getContext()?.accessToken,
    headers: options?.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : undefined,
    jsonBody: body,
    networkError: networkUnavailable,
  });

  if (response.status >= 200 && response.status < 300) {
    if (response.body === null) {
      throw new ItineraryHttpError(502, 'Dữ liệu phản hồi từ máy chủ không hợp lệ.', 'server.malformed_response');
    }
    if (!isValidItineraryDetailDto(response.body)) {
      throw new ItineraryHttpError(502, 'Cấu trúc dữ liệu lịch trình không khớp hợp đồng TripMate.', 'server.invalid_contract');
    }
    return response.body;
  }

  const payload = bodyRecord(response.body);
  // The API puts the human-readable reason in `title` (ProblemDetails) and sometimes `detail`.
  const detail = vietnameseText(payload.detail) ?? vietnameseText(payload.title);
  const code = typeof payload.errorCode === 'string'
    ? payload.errorCode
    : typeof payload.code === 'string'
      ? payload.code
      : 'itinerary.mutation_failed';
  if (code === NAVIGATION_IN_PROGRESS_CODE) {
    throw new ItineraryHttpError(response.status, NAVIGATION_IN_PROGRESS_MESSAGE, code);
  }
  if (code === STOP_INFEASIBLE_CODE) {
    throw new StopInfeasibleError(response.status, parseStopInfeasibleDetails(payload));
  }
  if (code === TRIP_PLACE_USED_ON_ANOTHER_DAY_CODE) {
    throw new TripPlaceUsedOnAnotherDayError(response.status, parsePlaceUsedOnAnotherDay(payload));
  }
  if (code === ITINERARY_INVALID_STATE_CODE) {
    throw new ItineraryHttpError(response.status, ITINERARY_INVALID_STATE_MESSAGE, code);
  }
  if (code === NO_ALTERNATIVE_CODE) {
    throw new ItineraryHttpError(response.status, NO_ALTERNATIVE_MESSAGE, code);
  }
  if (code === REGENERATION_INFEASIBLE_CODE) {
    throw new ItineraryHttpError(response.status, detail ?? REGENERATION_INFEASIBLE_MESSAGE, code);
  }
  if (code === REGENERATION_TIMEOUT_CODE) {
    throw new ItineraryHttpError(response.status, GENERATION_TIMEOUT_MESSAGE, code);
  }
  throw new ItineraryHttpError(
    response.status,
    detail ?? 'Không thể cập nhật lịch trình. Vui lòng thử lại sau.',
    code,
  );
}

export const NAVIGATION_IN_PROGRESS_CODE = 'itinerary.navigation_in_progress';
export const NAVIGATION_IN_PROGRESS_MESSAGE =
  'Chuyến đi đang được điều hướng trên ứng dụng TripMate. Hãy kết thúc chuyến trên app trước khi thay đổi lịch trình.';

/**
 * ADR-002 (G2): the CSP reached its time limit and the heuristic found no plan. The request itself is
 * valid, so this is a retry message, not "change your request".
 */
export const GENERATION_TIMEOUT_CODE = 'planning.generation_timeout';
export const REGENERATION_TIMEOUT_CODE = 'itinerary.generation_timeout';
export const GENERATION_TIMEOUT_MESSAGE =
  'Hệ thống chưa kịp xếp xong lịch trình trong thời gian cho phép. Yêu cầu của bạn vẫn hợp lệ, vui lòng thử lại sau ít phút.';

/** Regenerating found nothing different: the API keeps the current version. */
export const NO_ALTERNATIVE_CODE = 'itinerary.no_alternative';
export const NO_ALTERNATIVE_MESSAGE =
  'Không có địa điểm nào khác phù hợp với thời gian, khu vực và ngân sách của chuyến này. Lịch trình hiện tại đã là phương án tốt nhất.';

/** Regenerating cannot hold the chosen places at all, not even late; the API says which one is in the way. */
export const REGENERATION_INFEASIBLE_CODE = 'itinerary.constraints_infeasible';
export const REGENERATION_INFEASIBLE_MESSAGE =
  'Không tạo lại được vì các địa điểm đã chọn không vừa với thời gian, giờ mở cửa và ngân sách của chuyến. Hãy bỏ bớt điểm rồi thử lại. Lịch trình hiện tại vẫn được giữ nguyên.';

export function acceptItinerary(
  itineraryId: number,
  options?: Pick<ItineraryMutationOptions, 'accessToken'>,
): Promise<ItineraryDetailDto> {
  return mutateItinerary(itineraryId, '/accept', 'POST', options);
}

export function regenerateItinerary(
  itineraryId: number,
  options?: ItineraryMutationOptions,
): Promise<ItineraryDetailDto> {
  return mutateItinerary(itineraryId, '/regenerate', 'POST', {
    ...options,
    idempotencyKey: options?.idempotencyKey ?? generateIdempotencyKey(),
  });
}

/**
 * UC-10 fill prompt: the traveler answered the spare-time prompt ("Thêm" or "Không"). The server keeps the answer,
 * so no tab or device asks again for this draft until an edit frees time or the draft is regenerated.
 */
export async function closeFillPrompt(
  itineraryId: number,
  options?: { accessToken?: string },
): Promise<void> {
  if (!isValidItineraryId(itineraryId)) {
    throw new ItineraryHttpError(404, 'Không tìm thấy lịch trình.', 'itinerary.invalid_id');
  }

  const response = await requestJson(`${getApiBase()}/itineraries/${itineraryId}/fill-prompt/close`, {
    method: 'POST',
    accessToken: options?.accessToken ?? AuthStorage.getContext()?.accessToken,
    networkError: networkUnavailable,
  });
  if (response.status >= 200 && response.status < 300) return;

  const errorCode = bodyRecord(response.body).errorCode;
  throw new ItineraryHttpError(
    response.status,
    'Không thể lưu lựa chọn gợi ý điểm. Vui lòng thử lại sau.',
    typeof errorCode === 'string' ? errorCode : 'itinerary.fill_prompt_close_failed',
  );
}

/** DN-04: the owner deletes a draft with every version of it. 422 when it is past the draft stage or linked. */
export async function deleteDraftItinerary(
  itineraryId: number,
  options?: { accessToken?: string },
): Promise<void> {
  if (!isValidItineraryId(itineraryId)) {
    throw new ItineraryHttpError(404, 'Không tìm thấy lịch trình.', 'itinerary.invalid_id');
  }

  const response = await requestJson(`${getApiBase()}/itineraries/${itineraryId}`, {
    method: 'DELETE',
    accessToken: options?.accessToken ?? AuthStorage.getContext()?.accessToken,
    networkError: networkUnavailable,
  });
  if (response.status >= 200 && response.status < 300) return;

  const errorCode = bodyRecord(response.body).errorCode;
  throw new ItineraryHttpError(
    response.status,
    response.status === 422
      ? 'Chỉ xóa được bản nháp chưa gắn với chuyến đi, đặt chỗ, nhóm hay chuyến nhiều ngày.'
      : response.status === 404
        ? 'Bản nháp không còn tồn tại.'
        : 'Không thể xóa bản nháp. Vui lòng thử lại sau.',
    typeof errorCode === 'string' ? errorCode : 'itinerary.delete_failed',
  );
}

export function adjustItineraryItems(
  itineraryId: number,
  orderedVisitPoiIds: number[],
  options?: ItineraryMutationOptions,
): Promise<ItineraryDetailDto> {
  return mutateItinerary(
    itineraryId,
    '/items',
    'PUT',
    { ...options, idempotencyKey: options?.idempotencyKey ?? generateIdempotencyKey() },
    { orderedVisitPoiIds },
  );
}

/** Review 2 (§3.4): the edit would break the schedule; nothing was saved. */
export const STOP_INFEASIBLE_CODE = 'itinerary.stop_infeasible';

/** UC-10 multi-day: adding a POI that another day of the same trip already holds. */
export const TRIP_PLACE_USED_ON_ANOTHER_DAY_CODE = 'trip.place_used_on_another_day';

/** UC-10: editing, regenerating or accepting a completed/cancelled itinerary. */
export const ITINERARY_INVALID_STATE_CODE = 'itinerary.invalid_state';
export const ITINERARY_INVALID_STATE_MESSAGE =
  'Lịch trình này đã hoàn tất hoặc đã hủy nên không thể thay đổi.';

export class TripPlaceUsedOnAnotherDayError extends ItineraryHttpError {
  readonly poiId: number | null;
  readonly dayNo: number | null;

  constructor(status: number, details: { poiId: number | null; dayNo: number | null }) {
    super(
      status,
      describePlaceUsedOnAnotherDay(details),
      TRIP_PLACE_USED_ON_ANOTHER_DAY_CODE,
    );
    this.name = 'TripPlaceUsedOnAnotherDayError';
    this.poiId = details.poiId;
    this.dayNo = details.dayNo;
  }
}

function parsePlaceUsedOnAnotherDay(payload: Record<string, unknown>): {
  poiId: number | null;
  dayNo: number | null;
} {
  const positiveInt = (value: unknown) =>
    typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;
  return {
    poiId: positiveInt(payload.poiId),
    dayNo: positiveInt(payload.dayNo),
  };
}

export class StopInfeasibleError extends ItineraryHttpError {
  readonly details: StopInfeasibleDetails;

  constructor(status: number, details: StopInfeasibleDetails) {
    super(status, 'Thay đổi này làm lịch trình không còn khả thi nên chưa được lưu.', STOP_INFEASIBLE_CODE);
    this.name = 'StopInfeasibleError';
    this.details = details;
  }
}

function parseStopInfeasibleDetails(payload: Record<string, unknown>): StopInfeasibleDetails {
  const numberOrNull = (value: unknown) => (typeof value === 'number' ? value : null);
  const stringOrNull = (value: unknown) => (typeof value === 'string' ? value : null);
  return {
    poiId: numberOrNull(payload.poiId),
    reason: isStopInfeasibleReason(payload.reason) ? payload.reason : null,
    plannedArrival: stringOrNull(payload.plannedArrival),
    closesAt: stringOrNull(payload.closesAt),
    overflowMinutes: numberOrNull(payload.overflowMinutes),
    overflowVnd: numberOrNull(payload.overflowVnd),
  };
}

/**
 * Review 2 (§3.4): one mutation for add / replace / remove / reorder / per-leg transport. Sends the full
 * ordered list of visit stops; returns the new version. A removal also says why (UC-10 feedback, §3.1):
 * `removedStops` is left out of the body when not given.
 */
export function updateItineraryStops(
  itineraryId: number,
  stops: ItineraryStopInput[],
  options?: ItineraryMutationOptions & { removedStops?: RemovedStopInput[]; requireCurrentVersion?: boolean },
): Promise<ItineraryDetailDto> {
  return mutateItinerary(
    itineraryId,
    '/items',
    'PUT',
    { ...options, idempotencyKey: options?.idempotencyKey ?? generateIdempotencyKey() },
    { stops, removedStops: options?.removedStops, requireCurrentVersion: options?.requireCurrentVersion },
  );
}

/** Review 2 (§3.5): restaurants to add after an item, or same-category places to swap in. */
export async function getItinerarySuggestions(
  itineraryId: number,
  query: SuggestionQuery,
  options?: { accessToken?: string; signal?: AbortSignal },
): Promise<ItinerarySuggestionsDto> {
  if (!isValidItineraryId(itineraryId)) {
    throw new ItineraryHttpError(404, 'Không tìm thấy lịch trình.', 'itinerary.invalid_id');
  }
  const search =
    query.kind === 'Food'
      ? `kind=Food&afterItemId=${query.afterItemId}`
      : query.kind === 'Fill'
        ? 'kind=Fill'
        : `kind=Replace&replaceItemId=${query.replaceItemId}${query.indoorOnly ? '&indoorOnly=true' : ''}`;

  const response = await requestJson(`${getApiBase()}/itineraries/${itineraryId}/suggestions?${search}`, {
    accessToken: options?.accessToken ?? AuthStorage.getContext()?.accessToken,
    signal: options?.signal,
    networkError: networkUnavailable,
  });

  if (response.status === 200) {
    if (!isValidItinerarySuggestionsDto(response.body)) {
      throw new ItineraryHttpError(502, 'Dữ liệu gợi ý địa điểm không khớp hợp đồng TripMate.', 'server.invalid_contract');
    }
    return response.body;
  }

  const errorCode = bodyRecord(response.body).errorCode;
  throw new ItineraryHttpError(
    response.status,
    messageForStatus(
      response.status,
      {
        401: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        403: 'Chỉ chủ lịch trình mới có thể thay đổi các điểm dừng.',
        404: 'Không tìm thấy lịch trình.',
      },
      'Không tải được gợi ý địa điểm lúc này. Vui lòng thử lại sau.',
    ),
    typeof errorCode === 'string' ? errorCode : 'itinerary.suggestions_failed',
  );
}

/**
 * UC-10: the weather tips of an itinerary day (specs/UC-10-weather-packing-tips-web-spec.md). Never throws for HTTP,
 * network or contract problems: every one of them is `null`, which hides the card. Only an aborted request rejects,
 * so the caller can tell it apart.
 */
export async function getItineraryWeatherTips(
  itineraryId: number,
  options?: { accessToken?: string; signal?: AbortSignal },
): Promise<WeatherTipsDto | null> {
  if (!isValidItineraryId(itineraryId)) return null;

  let response: Awaited<ReturnType<typeof requestJson>>;
  try {
    response = await requestJson(`${getApiBase()}/itineraries/${itineraryId}/weather-tips`, {
      accessToken: options?.accessToken ?? AuthStorage.getContext()?.accessToken,
      signal: options?.signal,
      networkError: networkUnavailable,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return null;
  }
  return response.status === 200 ? parseWeatherTipsResponse(response.body) : null;
}

/**
 * TM-234: weather and closure risks of the current version, computed by the backend on demand. Like the weather tips,
 * every HTTP, network or contract problem is `null` (nothing is shown); only an aborted request rejects.
 */
export async function getItineraryPreTripCheck(
  itineraryId: number,
  options?: { accessToken?: string; signal?: AbortSignal },
): Promise<PreTripCheckDto | null> {
  if (!isValidItineraryId(itineraryId)) return null;

  let response: Awaited<ReturnType<typeof requestJson>>;
  try {
    response = await requestJson(`${getApiBase()}/itineraries/${itineraryId}/pre-trip-check`, {
      accessToken: options?.accessToken ?? AuthStorage.getContext()?.accessToken,
      signal: options?.signal,
      networkError: networkUnavailable,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    return null;
  }
  return response.status === 200 ? parsePreTripCheckResponse(response.body) : null;
}

export type ItineraryListSort = 'priority' | 'newest';

export interface ItinerarySummaryDto {
  itineraryId: number;
  schedulingRequestId: number | null;
  title: string | null;
  version: number;
  status: string;
  validFrom: string | null;
  validTo: string | null;
  canManage: boolean;
  stopCount: number;
  openNavigationSessionId: number | null;
  createdAt?: string | null;
  transportMode?: TransportMode | null;
  previewStopNames?: string[] | null;
  tripId?: number | null;
  dayNo?: number | null;
  dayCount?: number | null;
  /** Cost per person; the whole trip on a grouped row. Absent on an older API. */
  totalEstimatedCost?: number | null;
  /** Minutes past the time the traveler asked for; the latest day on a grouped row. */
  lateMinutes?: number | null;
}

export interface ItinerarySummaryPageDto {
  items: ItinerarySummaryDto[];
  page: number;
  pageSize: number;
  totalCount: number;
}

/**
 * The Traveler's trips (GET /api/v1/itineraries): itineraries they own or share through a
 * travel group, the trip in progress first by default or newest-created first when sort='newest'.
 * Pass `groupTrips: true` to receive one grouped row per multi-day trip.
 */
export async function listMyItineraries(
  page = 1,
  pageSize = 20,
  options?: { accessToken?: string; sort?: ItineraryListSort; groupTrips?: boolean },
): Promise<ItinerarySummaryPageDto> {
  const token = options?.accessToken ?? AuthStorage.getContext()?.accessToken;
  const sortSuffix = options?.sort === 'newest' ? '&sort=newest' : '';
  const groupSuffix = options?.groupTrips === true ? '&groupTrips=true' : '';
  let response: Response;
  try {
    response = await fetch(
      `${getApiBase()}/itineraries?page=${page}&pageSize=${pageSize}${sortSuffix}${groupSuffix}`,
      {
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
    );
  } catch {
    throw new ItineraryHttpError(
      503,
      'Không thể kết nối đến máy chủ TripMate. Vui lòng thử lại sau.',
      'network.unavailable',
    );
  }
  if (response.status === 401) {
    throw new ItineraryHttpError(
      401,
      'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
      'auth.unauthorized',
    );
  }
  if (!response.ok) {
    throw new ItineraryHttpError(
      response.status,
      'Không thể tải danh sách chuyến đi. Vui lòng thử lại sau.',
      'server.error',
    );
  }
  const body = bodyRecord(await response.json()) as Partial<ItinerarySummaryPageDto>;
  if (!Array.isArray(body.items) || typeof body.totalCount !== 'number') {
    throw new ItineraryHttpError(
      502,
      'Dữ liệu danh sách chuyến đi không hợp lệ.',
      'server.invalid_contract',
    );
  }
  return {
    items: body.items,
    page: body.page ?? page,
    pageSize: body.pageSize ?? pageSize,
    totalCount: body.totalCount,
  };
}

function parseRetryAfterSeconds(
  headers: Headers | undefined,
  body: Record<string, unknown>,
): number | undefined {
  const rawHeader = headers?.get?.('Retry-After')?.trim();
  if (rawHeader && /^\d+$/.test(rawHeader)) {
    const parsed = Number(rawHeader);
    if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
  }
  if (
    typeof body.retryAfterSeconds === 'number' &&
    Number.isSafeInteger(body.retryAfterSeconds) &&
    body.retryAfterSeconds > 0
  ) {
    return body.retryAfterSeconds;
  }
  return undefined;
}

/** Creating again too soon, for a day and for a trip alike (QA 2026-12-18, BUG-06). */
function generationRateLimitError(
  res: Response,
  body: Record<string, unknown>,
  errorCode: string | undefined,
  errors: Record<string, string> | undefined,
): SchedulingApiError {
  const retryAfterSeconds = parseRetryAfterSeconds(res.headers, body);
  return {
    code: errorCode || 'planning.generation_rate_limited',
    message: retryAfterSeconds
      ? `Bạn vừa tạo lịch trình liên tiếp. Vui lòng chờ ${retryAfterSeconds} giây rồi thử lại.`
      : 'Bạn thao tác quá nhanh. Vui lòng chờ giây lát rồi thử lại.',
    status: 429,
    retryAfterSeconds,
    errors,
  };
}

/**
 * UC-10 multi-day trips: creates a 2–4 day trip (`POST /api/v1/trips`) with `Idempotency-Key`.
 * Error messages are authored in Vietnamese by `errorCode` because BE ProblemDetails titles are English.
 */
export async function createTrip(
  payload: CreateTripPayload,
  options?: { accessToken?: string; idempotencyKey?: string },
): Promise<TripResponseDto> {
  const context = AuthStorage.getContext();
  const token = options?.accessToken ?? context?.accessToken;
  const idempotencyKey = options?.idempotencyKey ?? generateIdempotencyKey();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Idempotency-Key': idempotencyKey,
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${getApiBase()}/trips`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
    });
  } catch {
    throw {
      code: 'network.unavailable',
      message: 'Hệ thống tạm thời quá tải hoặc không thể kết nối. Vui lòng bấm thử lại sau giây lát.',
      status: 503,
    } satisfies SchedulingApiError;
  }

  if (res.status === 201) {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw {
        code: 'server.malformed_response',
        message: 'Dữ liệu phản hồi từ máy chủ không hợp lệ.',
        status: 502,
      } satisfies SchedulingApiError;
    }

    if (!isValidTripResponseDto(body)) {
      throw {
        code: 'server.invalid_contract',
        message: 'Cấu trúc dữ liệu chuyến đi không khớp hợp đồng TripMate.',
        status: 502,
      } satisfies SchedulingApiError;
    }

    return body;
  }

  let body: Record<string, unknown> = {};
  try {
    body = bodyRecord(await res.json());
  } catch {
    // non-JSON error body
  }

  const errorCode =
    typeof body.errorCode === 'string'
      ? body.errorCode
      : typeof body.code === 'string'
        ? body.code
        : undefined;
  const vietnameseDetail =
    vietnameseText(body.detail) ?? vietnameseText(body.message) ?? vietnameseText(body.title);

  const rawErrors = body.errors as Record<string, string | string[]> | undefined;
  let fieldErrors: Record<string, string> | undefined;
  if (rawErrors && typeof rawErrors === 'object') {
    fieldErrors = Object.fromEntries(
      Object.entries(rawErrors).map(([k, v]) => [
        k,
        vietnameseText(Array.isArray(v) ? v[0] : v) ?? 'Giá trị không hợp lệ.',
      ]),
    );
  }

  if (res.status === 401) {
    throw {
      code: errorCode || 'auth.unauthorized',
      message:
        'Phiên đăng nhập đã hết hạn hoặc bạn chưa đăng nhập. Vui lòng đăng nhập tài khoản Du khách để tạo chuyến đi.',
      status: 401,
      errors: fieldErrors,
    } satisfies SchedulingApiError;
  }

  if (res.status === 403) {
    throw {
      code: errorCode || 'auth.forbidden',
      message: 'Tài khoản hiện tại không có quyền tạo chuyến đi.',
      status: 403,
      errors: fieldErrors,
    } satisfies SchedulingApiError;
  }

  if (res.status === 404) {
    throw {
      code: errorCode || 'trip.disabled',
      message: 'Tính năng lập chuyến nhiều ngày hiện chưa được mở.',
      status: 404,
      errors: fieldErrors,
    } satisfies SchedulingApiError;
  }

  if (res.status === 409) {
    if (errorCode === 'planning.idempotency_key_payload_mismatch') {
      throw {
        code: errorCode,
        message: 'Nội dung yêu cầu không khớp với lần gửi trước. Vui lòng bấm gửi lại.',
        status: 409,
        errors: fieldErrors,
      } satisfies SchedulingApiError;
    }
    if (errorCode === 'planning.generation_contended') {
      throw {
        code: errorCode,
        message: 'Hệ thống đang bận xử lý yêu cầu trước đó. Vui lòng thử lại sau giây lát.',
        status: 409,
        errors: fieldErrors,
      } satisfies SchedulingApiError;
    }
    throw {
      code: errorCode || 'planning.conflict',
      message: 'Yêu cầu tạo chuyến đi bị xung đột. Vui lòng thử lại sau giây lát.',
      status: 409,
      errors: fieldErrors,
    } satisfies SchedulingApiError;
  }

  if (res.status === 422) {
    if (errorCode === 'trip.lodging_unavailable') {
      throw {
        code: errorCode,
        message:
          'Cơ sở lưu trú đã chọn hiện không khả dụng hoặc trùng với địa điểm tham quan. Vui lòng chọn nơi ở khác.',
        status: 422,
        errors: fieldErrors,
      } satisfies SchedulingApiError;
    }
    const dayNo =
      typeof body.dayNo === 'number' && Number.isSafeInteger(body.dayNo) && body.dayNo > 0
        ? body.dayNo
        : undefined;
    const baseInfeasible = dayNo
      ? `Ngày ${dayNo} không thể xếp lịch với các ràng buộc hiện tại. Hãy thử giảm số ngày, mở rộng bán kính, tăng ngân sách hoặc điều chỉnh điểm muốn ghé.`
      : 'Không thể xếp lịch cho chuyến đi với các ràng buộc hiện tại. Hãy thử giảm số ngày, mở rộng bán kính, tăng ngân sách hoặc điều chỉnh điểm muốn ghé.';
    const message = vietnameseDetail ? `${vietnameseDetail} ${baseInfeasible}` : baseInfeasible;
    throw {
      code: errorCode || 'planning.constraints_infeasible',
      message,
      status: 422,
      dayNo,
      errors: fieldErrors,
    } satisfies SchedulingApiError;
  }

  if (res.status === 429) throw generationRateLimitError(res, body, errorCode, fieldErrors);

  if (res.status === 503) {
    if (errorCode === 'planning.routing_provider_unavailable') {
      throw {
        code: errorCode,
        message: 'Dịch vụ tính quãng đường tạm thời gián đoạn. Vui lòng bấm thử lại sau giây lát.',
        status: 503,
        errors: fieldErrors,
      } satisfies SchedulingApiError;
    }
    if (errorCode === GENERATION_TIMEOUT_CODE) {
      throw {
        code: errorCode,
        message:
          'Hệ thống chưa kịp xếp xong chuyến đi trong thời gian cho phép. Yêu cầu của bạn vẫn hợp lệ, vui lòng thử lại sau ít phút.',
        status: 503,
        errors: fieldErrors,
      } satisfies SchedulingApiError;
    }
    throw {
      code: errorCode || 'planning.generation_temporarily_unavailable',
      message: 'Hệ thống tạm thời quá tải hoặc không thể kết nối. Vui lòng bấm thử lại sau giây lát.',
      status: 503,
      errors: fieldErrors,
    } satisfies SchedulingApiError;
  }

  if (res.status === 400) {
    throw {
      code: errorCode || 'validation.failed',
      message:
        vietnameseDetail ??
        'Thông tin chuyến đi chưa hợp lệ. Vui lòng kiểm tra lại ngày, giờ từng ngày và các trường đã nhập.',
      status: 400,
      errors: fieldErrors,
    } satisfies SchedulingApiError;
  }

  throw {
    code: errorCode || 'trip.create_failed',
    message: 'Không thể tạo chuyến đi lúc này. Vui lòng thử lại sau.',
    status: res.status,
    errors: fieldErrors,
  } satisfies SchedulingApiError;
}

/**
 * UC-10 multi-day trips: reads trip overview and all day entries (`GET /api/v1/trips/{tripId}`).
 */
export async function getTripById(
  tripId: number | string,
  options?: { accessToken?: string; signal?: AbortSignal },
): Promise<TripResponseDto> {
  if (!isValidItineraryId(tripId)) {
    throw new ItineraryHttpError(404, 'Không tìm thấy chuyến đi.', 'trip.invalid_id');
  }

  const numericId = typeof tripId === 'number' ? tripId : parseInt(tripId, 10);
  const response = await requestJson(`${getApiBase()}/trips/${numericId}`, {
    accessToken: options?.accessToken ?? AuthStorage.getContext()?.accessToken,
    signal: options?.signal,
    networkError: networkUnavailable,
  });

  if (response.status === 200) {
    if (!isValidTripResponseDto(response.body)) {
      throw new ItineraryHttpError(
        502,
        'Cấu trúc dữ liệu chuyến đi không khớp hợp đồng TripMate.',
        'server.invalid_contract',
      );
    }
    return response.body;
  }

  const payload = bodyRecord(response.body);
  const code =
    typeof payload.errorCode === 'string'
      ? payload.errorCode
      : typeof payload.code === 'string'
        ? payload.code
        : undefined;

  if (response.status === 401) {
    throw new ItineraryHttpError(
      401,
      'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
      code || 'auth.unauthorized',
    );
  }
  if (response.status === 403) {
    throw new ItineraryHttpError(
      403,
      'Bạn không có quyền xem chuyến đi này.',
      code || 'trip.access_denied',
    );
  }
  if (response.status === 404) {
    throw new ItineraryHttpError(
      404,
      'Không tìm thấy chuyến đi.',
      code || 'trip.not_found',
    );
  }
  throw new ItineraryHttpError(
    response.status,
    'Không thể tải thông tin chuyến đi lúc này. Vui lòng thử lại sau.',
    code || 'server.error',
  );
}
