import { vietnameseText } from '@/lib/vietnameseText';
import { AuthStorage } from '@/features/auth/session/authSession';
import { getApiBase } from '@/lib/apiBase';

export type CommercialCategory = 'Vehicle' | 'Restaurant';

export interface CommercialServiceListItem {
  id: number;
  category: string;
  name: string;
  providerName: string;
  description: string | null;
  priceAmount: number;
  currencyCode: string;
  priceUnit: string;
  priceIncludesTax: boolean;
  refundableDepositAmount: number | null;
  capacity: number | null;
  attributes: Record<string, string | number | boolean | null>;
  coverImageUrl: string | null;
  poiId: number | null;
  fulfilmentLocationLabel: string | null;
  lastUpdatedAtUtc: string;
}

export interface PagedCommercialServiceResponse {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  items: CommercialServiceListItem[];
}

export interface CommercialServiceDetail extends CommercialServiceListItem {
  providerId: number;
  providerContactEmail: string | null;
  providerContactPhone: string | null;
  pickupOrArrivalInstructions: string | null;
  cancellationPolicySummary: string | null;
}

export interface CommercialServiceOption {
  id: number;
  name: string;
  category: string;
  priceAmount: number;
  priceUnit: string;
  description?: string | null;
  capacity?: number | null;
  priceIncludesTax?: boolean;
  refundableDepositAmount?: number | null;
  fulfilmentLocationLabel?: string | null;
  pickupOrArrivalInstructions?: string | null;
  cancellationPolicySummary?: string | null;
  attributes?: Record<string, string | number | boolean | null> | null;
}

export interface CommercialServiceSlot {
  startsAt: string;
  quantity: number;
  remainingQuantity: number;
}

export interface SubmitCommercialBookingPayload {
  serviceId: number;
  startsAt: string;
  endsAt?: string | null;
  quantity: number;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  specialRequest?: string | null;
  itineraryId?: number | null;
}

export interface CommercialServiceSubmission {
  id: number;
  requestCode: string;
  status: string;
  estimatedAmount: number;
}

export interface TravelerServiceBookingItem {
  id: number;
  requestCode: string;
  serviceName: string;
  status: string;
  startsAt: string;
  quantity: number;
  estimatedAmount: number;
  serviceCategory?: string;
  poiId?: number | null;
  providerName?: string | null;
  itineraryId?: number | null;
  endsAt?: string | null;
  rejectionReason?: string | null;
  responseDeadlineUtc?: string | null;
  actualAmount?: number | null;
  priceUnit?: string;
  fulfilmentLocationLabel?: string | null;
  // TM-231: payment and refund state, shown read-only on Web (the traveler pays on Mobile).
  paymentPolicy?: 'PayAtVenue' | 'Full' | 'Deposit';
  amountDueOnline?: number;
  amountPaid?: number;
  paymentStatus?: 'Unpaid' | 'Paid' | 'DepositPaid';
  paymentDeadline?: string | null;
  refundStatus?: 'None' | 'Pending' | 'Completed';
  refundAmount?: number;
}

export class CommercialServiceApiError extends Error {
  status: number;
  errorCode: string | null;

  constructor(message: string, status: number, errorCode: string | null = null) {
    super(message);
    this.name = 'CommercialServiceApiError';
    this.status = status;
    this.errorCode = errorCode;
  }
}

export const SERVICE_BOOKING_STATUS_LABELS: Record<string, string> = {
  PendingConfirmation: 'Chờ nhà cung cấp xác nhận',
  AwaitingPayment: 'Chờ thanh toán',
  PaymentExpired: 'Hết hạn thanh toán',
  Confirmed: 'Đã xác nhận',
  Rejected: 'Đã từ chối',
  Expired: 'Đã hết hạn (quá 24h)',
  Cancelled: 'Đã hủy',
  Completed: 'Đã hoàn tất',
  NoShow: 'Không đến',
};

export const PRICE_UNIT_LABELS: Record<string, string> = {
  PerDay: '/ngày',
  PerNight: '/đêm',
  PerItem: '/lượt',
  PerPerson: '/khách',
};

export const VEHICLE_DIRECT_PAYMENT_NOTICE =
  'Yêu cầu thuê xe cần nhà cung cấp xác nhận trong 24 giờ. Bạn thanh toán tiền thuê và đặt cọc (nếu có) trực tiếp khi nhận xe. Vui lòng mang theo GPLX & CCCD hợp lệ.';

export const RESTAURANT_DIRECT_PAYMENT_NOTICE =
  'Nhà hàng sẽ xác nhận giữ bàn trong 24 giờ. Mức giá hiển thị chỉ là ngân sách ước tính — bạn thanh toán theo hóa đơn thực tế tại nhà hàng.';

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatVietnamDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(parsed);
}

export function formatVietnamDateKey(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(parsed);
}

export function formatVietnamTimeOnly(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(parsed);
}

export function calculateVehicleBillingDays(startsAtIso: string, endsAtIso?: string | null): number {
  if (!endsAtIso) return 1;
  const startMs = Date.parse(startsAtIso);
  const endMs = Date.parse(endsAtIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 1;
  return Math.max(1, Math.ceil((endMs - startMs) / 86_400_000));
}

export function isValidContactPhone(phone: string): boolean {
  const trimmed = phone.trim();
  if (!trimmed || trimmed.length > 20) return false;
  if (!/^\+?[0-9\s\-().]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '').length;
  return digits >= 8 && digits <= 15;
}

export function isValidContactEmail(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length > 0 && trimmed.length <= 256 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

/**
 * Persistent idempotency key per (userId, payload) stored in sessionStorage so
 * reloading after a dropped network response reuses the exact same key and never creates duplicates.
 */
export function getOrCreateBookingIdempotencyKey(
  userId: string | number,
  payload: SubmitCommercialBookingPayload
): { storageKey: string; key: string } {
  const normalized = JSON.stringify({
    u: String(userId),
    s: payload.serviceId,
    st: payload.startsAt,
    en: payload.endsAt ?? null,
    q: payload.quantity,
    cn: payload.contactName.trim(),
    cp: payload.contactPhone.trim(),
    ce: payload.contactEmail.trim().toLowerCase(),
    sr: payload.specialRequest?.trim() || null,
    it: payload.itineraryId ?? null,
  });
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const storageKey = `tripmate_uc31_idem_${(hash >>> 0).toString(16)}`;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const existing = window.sessionStorage.getItem(storageKey);
      if (existing) return { storageKey, key: existing };
      const generated =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : '00000000-0000-4000-8000-' + Math.random().toString(16).slice(2, 14).padEnd(12, '0');
      window.sessionStorage.setItem(storageKey, generated);
      return { storageKey, key: generated };
    }
  } catch {
    // Fallback if sessionStorage is unavailable
  }
  return {
    storageKey,
    key:
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : '00000000-0000-4000-8000-' + Math.random().toString(16).slice(2, 14).padEnd(12, '0'),
  };
}

export function clearBookingIdempotencyKey(storageKey: string): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(storageKey);
    }
  } catch {
    // Ignore storage cleanup errors
  }
}

export async function commercialServiceRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  if (init?.body) headers.set('Content-Type', 'application/json');
  const accessToken = AuthStorage.getContext()?.accessToken;
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);

  const response = await fetch(`${getApiBase()}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const errorCode = typeof errorBody?.errorCode === 'string' ? errorBody.errorCode : null;
    const mappedMessage =
      response.status === 401
        ? 'Vui lòng đăng nhập để tiếp tục.'
        : response.status === 403
          ? 'Chỉ tài khoản Du khách mới có thể gửi yêu cầu đặt dịch vụ.'
          : errorCode === 'MSG70' || errorCode === 'MSG71'
            ? 'Khung giờ hoặc số lượng vừa thay đổi. Hệ thống đã làm mới lịch trống, vui lòng chọn lại.'
            : errorCode === 'MSG75'
              ? 'Dịch vụ hiện tạm ngừng nhận yêu cầu đặt mới.'
              : errorCode === 'MSG76'
                ? 'Khung giờ đã qua. Vui lòng chọn thời gian trong tương lai.'
                : vietnameseText(errorBody?.title) && response.status < 500
                  ? errorBody.title
                  : 'Không thể xử lý yêu cầu dịch vụ. Vui lòng thử lại.';
    throw new CommercialServiceApiError(mappedMessage, response.status, errorCode);
  }

  return response.json() as Promise<T>;
}

export function exploreCommercialServices(params: {
  category: CommercialCategory;
  search?: string;
  page?: number;
  pageSize?: number;
  signal?: AbortSignal;
}): Promise<PagedCommercialServiceResponse> {
  const query = new URLSearchParams({
    category: params.category,
    page: String(params.page ?? 1),
    pageSize: String(params.pageSize ?? 12),
  });
  if (params.search?.trim()) query.set('search', params.search.trim());
  return commercialServiceRequest<PagedCommercialServiceResponse>(
    `/commercial-services?${query.toString()}`,
    { signal: params.signal }
  );
}

export function getCommercialServiceDetail(
  serviceId: number,
  signal?: AbortSignal
): Promise<CommercialServiceDetail> {
  return commercialServiceRequest<CommercialServiceDetail>(`/commercial-services/${serviceId}`, {
    signal,
  });
}

export function getCommercialServiceOptionsByPoi(
  poiId: number,
  signal?: AbortSignal
): Promise<CommercialServiceOption[]> {
  return commercialServiceRequest<CommercialServiceOption[]>(
    `/commercial-services/poi/${poiId}/options`,
    { signal }
  );
}

export function isAvailabilityUnavailableError(error: unknown): boolean {
  return (
    error instanceof CommercialServiceApiError &&
    (error.errorCode === 'MSG75' ||
      error.errorCode === 'ServiceProviderRequest.NotFound' ||
      error.status === 404)
  );
}

export function getCommercialServiceAvailability(
  serviceId: number,
  signal?: AbortSignal
): Promise<CommercialServiceSlot[]> {
  return commercialServiceRequest<CommercialServiceSlot[]>(
    `/commercial-services/${serviceId}/availability`,
    { signal }
  );
}

export async function submitCommercialBookingRequest(
  userId: string | number,
  payload: SubmitCommercialBookingPayload
): Promise<CommercialServiceSubmission> {
  const { storageKey, key } = getOrCreateBookingIdempotencyKey(userId, payload);
  try {
    const result = await commercialServiceRequest<CommercialServiceSubmission>(
      '/traveler/service-booking-requests',
      {
        method: 'POST',
        headers: { 'Idempotency-Key': key },
        body: JSON.stringify(payload),
      }
    );
    clearBookingIdempotencyKey(storageKey);
    return result;
  } catch (error) {
    if (error instanceof CommercialServiceApiError && [400, 404, 409].includes(error.status)) {
      clearBookingIdempotencyKey(storageKey);
    }
    throw error;
  }
}

export function listTravelerServiceBookings(params?: {
  beforeId?: number;
  category?: CommercialCategory;
  status?: string;
  itineraryId?: number;
  signal?: AbortSignal;
}): Promise<TravelerServiceBookingItem[]> {
  const query = new URLSearchParams();
  if (params?.beforeId) query.set('beforeId', String(params.beforeId));
  if (params?.category) query.set('category', params.category);
  if (params?.status) query.set('status', params.status);
  if (params?.itineraryId) query.set('itineraryId', String(params.itineraryId));
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return commercialServiceRequest<TravelerServiceBookingItem[]>(
    `/traveler/service-booking-requests${suffix}`,
    { signal: params?.signal }
  );
}

/** State the backend returns after asking payOS about a booking's payment link (status sync). */
export interface ServicePaymentState {
  bookingId: number;
  status: string;
  paymentStatus: 'Unpaid' | 'Paid' | 'DepositPaid';
  amountPaid: number;
}

/** TM-231 C15: after the payer returns from checkout, ask the backend to confirm the payment with payOS. */
export function syncTravelerServicePayment(bookingId: number): Promise<ServicePaymentState> {
  return commercialServiceRequest<ServicePaymentState>(
    `/traveler/service-booking-requests/${bookingId}/payments/sync`,
    { method: 'POST' }
  );
}

export function cancelTravelerServiceBooking(
  bookingId: number
): Promise<CommercialServiceSubmission> {
  return commercialServiceRequest<CommercialServiceSubmission>(
    `/traveler/service-booking-requests/${bookingId}/cancel`,
    { method: 'POST' }
  );
}
