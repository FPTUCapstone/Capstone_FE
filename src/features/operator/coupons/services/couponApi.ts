import { AuthStorage } from '@/features/auth/session/authSession';
import { getApiBase } from '@/lib/apiBase';
import { webRefresh } from '@/lib/authApi';
import { vietnameseText } from '@/lib/vietnameseText';

export interface EligibleCouponTour {
  id: number;
  title: string;
  destination: string | null;
  basePrice: number;
}

export interface CreateCouponInput {
  code: string;
  name: string;
  discountType: 'Percentage' | 'Flat';
  discountValue: number;
  maxDiscountAmount?: number;
  minOrderAmount: number;
  usageLimit: number | null;
  usageLimitPerUser: number | null;
  validFromUtc: string;
  validToUtc: string;
  applicableTourIds: number[];
}

export interface CreateCouponResult {
  couponId: number;
  code: string;
}

export interface OperatorCouponRecord {
  couponId: number;
  ownerOperatorUserId: number;
  code: string;
  name: string;
  discountType: 'Percentage' | 'Flat';
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderAmount: number;
  usageLimit: number | null;
  usageLimitPerUser: number | null;
  usedCount: number;
  validFromUtc: string;
  validToUtc: string;
  status: 'Active' | 'Expired' | 'Disabled';
  createdAtUtc: string;
  updatedAtUtc: string;
  applicableTourIds: number[];
}

export interface UpdateOperatorCouponInput {
  name: string;
  discountType: 'Percentage' | 'Flat';
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderAmount: number;
  usageLimit: number | null;
  usageLimitPerUser: number | null;
  validFromUtc: string;
  validToUtc: string;
  applicableTourIds: number[];
}

export class CouponApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | undefined,
    message: string,
    public readonly fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = 'CouponApiError';
  }
}

function authenticatedHeaders(accessToken: string): HeadersInit {
  return {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
}

function isAuthRejectionError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'InvalidAuthContextError') return true;
  if (error && typeof error === 'object' && 'status' in error) {
    const status = Number((error as { status: unknown }).status);
    return status === 401 || status === 403;
  }
  return false;
}

async function fetchWithCouponAuth(
  url: string,
  init: RequestInit,
  networkMessage: string,
): Promise<Response> {
  const owner = AuthStorage.getSessionOwner?.() ?? null;
  let accessToken = AuthStorage.getAccessToken();

  if (!accessToken) {
    if (!owner) {
      throw new CouponApiError(401, 'AUTH_REQUIRED', 'Vui lòng đăng nhập lại để quản lý mã ưu đãi.');
    }
    try {
      const refreshed = await webRefresh();
      init.signal?.throwIfAborted();
      if (refreshed.userId !== owner.userId || refreshed.role !== owner.role) {
        throw new CouponApiError(401, 'AUTH_REQUIRED', errorMessageFor(401));
      }
      accessToken = refreshed.accessToken;
    } catch (error) {
      if (init.signal?.aborted) throw error;
      if (error instanceof CouponApiError) throw error;
      if (isAuthRejectionError(error)) {
        throw new CouponApiError(401, 'AUTH_REQUIRED', errorMessageFor(401));
      }
      throw new CouponApiError(503, 'NETWORK', networkMessage);
    }
  }

  const send = async (token: string): Promise<Response> => {
    try {
      return await fetch(url, {
        ...init,
        headers: authenticatedHeaders(token),
        cache: init.cache ?? 'no-store',
        signal: init.signal ?? AbortSignal.timeout(15000),
      });
    } catch (error) {
      if (error instanceof CouponApiError) throw error;
      throw new CouponApiError(0, 'NETWORK', networkMessage);
    }
  };

  let response = await send(accessToken);
  if (response.status !== 401) return response;

  try {
    const refreshed = await webRefresh();
    init.signal?.throwIfAborted();
    if (owner && (refreshed.userId !== owner.userId || refreshed.role !== owner.role)) {
      throw new CouponApiError(401, 'AUTH_REQUIRED', errorMessageFor(401));
    }
    response = await send(refreshed.accessToken);
  } catch (error) {
    if (init.signal?.aborted) throw error;
    if (error instanceof CouponApiError) throw error;
    if (isAuthRejectionError(error)) {
      throw new CouponApiError(401, 'AUTH_REQUIRED', errorMessageFor(401));
    }
    throw new CouponApiError(503, 'NETWORK', networkMessage);
  }

  return response;
}

function errorMessageFor(status: number): string {
  if (status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (status === 403) return 'Chỉ đối tác lữ hành đã được duyệt mới quản lý được mã ưu đãi.';
  if (status === 409) return 'Mã ưu đãi này đã được sử dụng.';
  if (status === 422) return 'Vui lòng kiểm tra thông tin mã và các tour đã chọn.';
  return 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.';
}

function requireCouponId(id: string): string {
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    throw new CouponApiError(400, 'INVALID_ID', 'Mã định danh của mã ưu đãi không hợp lệ.');
  }
  return id;
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

function isNullableLimit(value: unknown): value is number | null {
  return value === null || (Number.isSafeInteger(value) && Number(value) > 0);
}

function isUtcInstant(value: unknown): value is string {
  return typeof value === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(value)
    && Number.isFinite(Date.parse(value));
}

function isOperatorCouponRecord(value: unknown): value is OperatorCouponRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return Number.isSafeInteger(v.couponId) && Number(v.couponId) > 0
    && Number.isSafeInteger(v.ownerOperatorUserId) && Number(v.ownerOperatorUserId) > 0
    && typeof v.code === 'string' && v.code.length > 0
    && typeof v.name === 'string' && v.name.length > 0
    && (v.discountType === 'Percentage' || v.discountType === 'Flat')
    && typeof v.discountValue === 'number' && Number.isFinite(v.discountValue) && v.discountValue > 0
    && isNullableNumber(v.maxDiscountAmount)
    && typeof v.minOrderAmount === 'number' && Number.isFinite(v.minOrderAmount) && v.minOrderAmount >= 0
    && isNullableLimit(v.usageLimit) && isNullableLimit(v.usageLimitPerUser)
    && Number.isSafeInteger(v.usedCount) && Number(v.usedCount) >= 0
    && isUtcInstant(v.validFromUtc) && isUtcInstant(v.validToUtc)
    && (v.status === 'Active' || v.status === 'Expired' || v.status === 'Disabled')
    && isUtcInstant(v.createdAtUtc) && isUtcInstant(v.updatedAtUtc)
    && Array.isArray(v.applicableTourIds)
    && v.applicableTourIds.every((id: unknown) => Number.isSafeInteger(id) && Number(id) > 0);
}

async function couponRequest(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetchWithCouponAuth(
    `${getApiBase()}/operator/coupons${path}`,
    init,
    'Không kết nối được dịch vụ mã ưu đãi. Kiểm tra mạng rồi thử lại.',
  );
  if (!response.ok) return parseError(response);
  try {
    return await response.json() as unknown;
  } catch {
    throw new CouponApiError(response.status, 'INVALID_RESPONSE', 'Dữ liệu mã ưu đãi trả về chưa đầy đủ. Hãy tải lại rồi thử lại.');
  }
}

function requireCouponRecord(value: unknown): OperatorCouponRecord {
  if (!isOperatorCouponRecord(value)) {
    throw new CouponApiError(200, 'INVALID_RESPONSE', 'Dữ liệu mã ưu đãi trả về chưa đầy đủ. Hãy tải lại rồi thử lại.');
  }
  return value;
}

export async function listOperatorCoupons(signal?: AbortSignal): Promise<OperatorCouponRecord[]> {
  const value = await couponRequest('', { signal });
  if (!Array.isArray(value) || !value.every(isOperatorCouponRecord)) {
    throw new CouponApiError(200, 'INVALID_RESPONSE', 'Danh sách mã ưu đãi trả về chưa đầy đủ. Hãy tải lại rồi thử lại.');
  }
  return value;
}

export async function getOperatorCoupon(id: string, signal?: AbortSignal): Promise<OperatorCouponRecord> {
  return requireCouponRecord(await couponRequest(`/${requireCouponId(id)}`, { signal }));
}

export async function updateOperatorCoupon(id: string, input: UpdateOperatorCouponInput): Promise<OperatorCouponRecord> {
  return requireCouponRecord(await couponRequest(`/${requireCouponId(id)}`, {
    method: 'PUT', body: JSON.stringify(input),
  }));
}

export async function setOperatorCouponActivation(id: string, active: boolean): Promise<OperatorCouponRecord> {
  return requireCouponRecord(await couponRequest(`/${requireCouponId(id)}/${active ? 'activate' : 'deactivate'}`, {
    method: 'POST',
  }));
}

async function parseError(response: Response): Promise<never> {
  let code: string | undefined;
  let message = errorMessageFor(response.status);
  let fieldErrors: Record<string, string> | undefined;
  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object') {
      const candidate = body as Record<string, unknown>;
      if (typeof candidate.errorCode === 'string') code = candidate.errorCode;
      else if (typeof candidate.code === 'string') code = candidate.code;
      else if (candidate.extensions && typeof candidate.extensions === 'object'
          && typeof (candidate.extensions as Record<string, unknown>).errorCode === 'string') {
        code = (candidate.extensions as Record<string, unknown>).errorCode as string;
      }
      // Only surface server text for expected client-validation errors.
      if (response.status === 400) message = vietnameseText(candidate.title) ?? message;
      if (candidate.errors && typeof candidate.errors === 'object' && !Array.isArray(candidate.errors)) {
        const parsed = Object.entries(candidate.errors as Record<string, unknown>)
          .flatMap(([field, value]) => {
            const first = Array.isArray(value) ? value.find((item) => typeof item === 'string') : value;
            return typeof first === 'string' && first.trim()
              ? [[field, vietnameseText(first) ?? 'Giá trị không hợp lệ.'] as const]
              : [];
          });
        if (parsed.length > 0) fieldErrors = Object.fromEntries(parsed);
      }
    }
  } catch {
    // Keep the safe status-specific text when the response is not JSON.
  }
  throw new CouponApiError(response.status, code, message, fieldErrors);
}

function isEligibleTour(value: unknown): value is { tourId: number; title: string; destination: string | null; basePrice: number } {
  return !!value && typeof value === 'object'
    && Number.isSafeInteger((value as { tourId?: unknown }).tourId)
    && typeof (value as { title?: unknown }).title === 'string'
    && ((value as { destination?: unknown }).destination === null || typeof (value as { destination?: unknown }).destination === 'string')
    && typeof (value as { basePrice?: unknown }).basePrice === 'number';
}

export async function getEligibleCouponTours(signal?: AbortSignal): Promise<EligibleCouponTour[]> {
  const response = await fetchWithCouponAuth(
    `${getApiBase()}/operator/coupons/eligible-tours`,
    { signal },
    'Không thể tải các tour đã duyệt. Kiểm tra mạng rồi thử lại.',
  );
  if (!response.ok) return parseError(response);

  const body: unknown = await response.json();
  if (!Array.isArray(body) || !body.every(isEligibleTour)) {
    throw new CouponApiError(response.status, 'INVALID_RESPONSE', 'Chưa tải được các tour đã duyệt. Vui lòng thử lại.');
  }

  return body.map((tour) => ({
    id: tour.tourId,
    title: tour.title,
    destination: tour.destination,
    basePrice: tour.basePrice,
  }));
}

export async function createCoupon(input: CreateCouponInput): Promise<CreateCouponResult> {
  const body = {
    code: input.code.trim().toUpperCase(),
    name: input.name.trim(),
    discountType: input.discountType,
    discountValue: input.discountValue,
    ...(input.discountType === 'Percentage' ? { maxDiscountAmount: input.maxDiscountAmount } : {}),
    minOrderAmount: input.minOrderAmount,
    usageLimit: input.usageLimit,
    usageLimitPerUser: input.usageLimitPerUser,
    validFromUtc: input.validFromUtc,
    validToUtc: input.validToUtc,
    applicableTourIds: input.applicableTourIds,
  };

  const response = await fetchWithCouponAuth(
    `${getApiBase()}/operator/coupons`,
    { method: 'POST', body: JSON.stringify(body) },
    'Không thể tạo mã ưu đãi. Kiểm tra mạng rồi thử lại.',
  );
  if (!response.ok) return parseError(response);

  const result: unknown = await response.json();
  if (!result || typeof result !== 'object'
    || !Number.isSafeInteger((result as { couponId?: unknown }).couponId)
    || typeof (result as { code?: unknown }).code !== 'string') {
    throw new CouponApiError(response.status, 'INVALID_RESPONSE', 'Mã đã được tạo nhưng phản hồi chưa đầy đủ. Hãy tải lại trước khi tạo mã khác.');
  }

  return result as CreateCouponResult;
}
