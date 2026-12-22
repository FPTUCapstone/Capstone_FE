import { vietnameseText } from '@/lib/vietnameseText';
import { AuthStorage } from '@/features/auth/session/authSession';
import { getApiBase } from '@/lib/apiBase';

import { roundCoordinate } from './nearbyLocation';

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

/** TM-231: `Full` is paid online through the provider's payOS channel once the provider accepts. */
export type ServicePaymentPolicy = 'PayAtVenue' | 'Full' | 'Deposit';
/** `ContactOnly`: the service must be paid online but the provider cannot receive online payments yet. */
export type ServiceBookingMode = 'Request' | 'ContactOnly';

export interface CommercialServiceDetail extends CommercialServiceListItem {
  providerId: number;
  providerContactEmail: string | null;
  providerContactPhone: string | null;
  pickupOrArrivalInstructions: string | null;
  cancellationPolicySummary: string | null;
  paymentPolicy?: ServicePaymentPolicy;
  depositPercent?: number | null;
  bookingMode?: ServiceBookingMode;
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
  expectedTerms?: string;
  /** TM-253 (D3): the unit price and unit the traveler saw; the server refuses the request if they changed. */
  expectedPriceAmount?: number;
  expectedPriceUnit?: string;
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
  refundAmount?: number;
  refundStatus?: 'None' | 'Pending' | 'Completed';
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
  // TM-231: payment, cancellation and refund state.
  paymentPolicy?: ServicePaymentPolicy;
  amountDueOnline?: number;
  amountPaid?: number;
  paymentStatus?: 'Unpaid' | 'Paid' | 'DepositPaid';
  paymentDeadline?: string | null;
  refundStatus?: 'None' | 'Pending' | 'Completed';
  refundAmount?: number;
  /** Decided by the server at read time; `cancelRefundAmount` is what cancelling now would give back. */
  canCancel?: boolean;
  cancelRefundAmount?: number;
  cancelledBy?: 'Traveler' | 'Provider' | 'System' | null;
  cancellationReason?: string | null;
  refundReference?: string | null;
  refundVersion?: string;
  hasServiceUse?: boolean;
  /** Another start the provider suggested with its rejection, open until `suggestionValidUntilUtc`. */
  suggestedStartAtUtc?: string | null;
  suggestionValidUntilUtc?: string | null;
  /** Price of the suggested time at the current price list; the traveler confirms this exact amount. */
  suggestedAmount?: number | null;
  refundReported?: number;
  refundSettled?: number;
  refundDisputedAt?: string | null;
  // TM-253: confirmation slip. Provider contact is null until the provider accepted the request.
  providerContactPhone?: string | null;
  providerContactEmail?: string | null;
  pickupOrArrivalInstructions?: string | null;
  cancellationPolicySummary?: string | null;
  /** Refundable deposit per unit (per vehicle), collected by the provider at pickup. */
  refundableDepositAmount?: number | null;
  staySecurity?: number | null;
  guests?: number | null;
  latePolicy?: import('./ReturnTerms').LatePolicy | null;
  locationAddress?: string | null;
  locationLatitude?: number | null;
  locationLongitude?: number | null;
  contactName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  specialRequest?: string | null;
  /**
   * TM-253 (D3): when the booking's terms were frozen. Null for a booking made before that release, whose slip still
   * shows the provider's current details.
   */
  termsSavedAtUtc?: string | null;
  cancellationRule?: import('./serviceTerms').ServiceCancellationRule | null;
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
  Expired: 'Đã hết hạn (đối tác chưa trả lời kịp)',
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
  'Nhà cung cấp trả lời trước giờ nhận xe ít nhất 30 phút. Bạn thanh toán tiền thuê và tiền bảo đảm (nếu có) trực tiếp khi nhận xe. Vui lòng mang theo GPLX & CCCD hợp lệ.';

export const RESTAURANT_DIRECT_PAYMENT_NOTICE =
  'Nhà hàng trả lời trước giờ hẹn ít nhất 30 phút. Mức giá hiển thị chỉ là ngân sách ước tính — bạn thanh toán theo hóa đơn thực tế tại nhà hàng.';

export const FULL_PREPAYMENT_NOTICE =
  'Nhà cung cấp trả lời trước giờ bắt đầu ít nhất 30 phút. Sau khi được xác nhận, bạn thanh toán trực tuyến toàn bộ số tiền qua payOS trước hạn để giữ chỗ.';

export const SERVICE_REFUND_POLICY_NOTICE =
  'Hủy sau khi thanh toán: trước giờ bắt đầu từ 48 giờ hoàn 100%, từ 24 đến dưới 48 giờ hoàn 50%, dưới 24 giờ không hoàn. Nhà cung cấp hủy thì hoàn 100%.';

/** How the traveler pays for this service; shown before the request is sent. */
export function servicePaymentNotice(service: { category: string; paymentPolicy?: ServicePaymentPolicy; depositPercent?: number | null }): string {
  if (service.paymentPolicy === 'Deposit') {
    const share = service.depositPercent ? service.depositPercent + '%' : 'một phần';
    return 'Sau khi đối tác chấp nhận, bạn trả trước ' + share + ' qua payOS. Phần còn lại thanh toán tại chỗ.';
  }
  if (service.paymentPolicy === 'Full') return FULL_PREPAYMENT_NOTICE;
  return service.category === 'Vehicle' ? VEHICLE_DIRECT_PAYMENT_NOTICE : RESTAURANT_DIRECT_PAYMENT_NOTICE;
}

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

const SERVICE_BOOKING_ERRORS: Record<string, string> = {
  MSG70: 'Khung giờ hoặc số lượng vừa thay đổi. Hệ thống đã làm mới lịch trống, vui lòng chọn lại.',
  MSG71: 'Khung giờ hoặc số lượng vừa thay đổi. Hệ thống đã làm mới lịch trống, vui lòng chọn lại.',
  MSG75: 'Dịch vụ hiện tạm ngừng nhận yêu cầu đặt mới.',
  MSG76: 'Khung giờ đã qua. Vui lòng chọn thời gian trong tương lai.',
  'ServiceBooking.TooSoon': 'Vui lòng đặt trước giờ sử dụng ít nhất 1 giờ để đối tác kịp xác nhận.',
  'ServiceBooking.PriceChanged': 'Giá dịch vụ vừa thay đổi. Hệ thống đã tải lại giá mới, vui lòng xem lại trước khi gửi.',
  'ServiceBooking.ChannelNotReady': 'Nhà cung cấp chưa sẵn sàng nhận thanh toán trực tuyến. Vui lòng liên hệ nhà cung cấp hoặc thử lại sau.',
  'ServiceBooking.AmountTooSmall': 'Số tiền thanh toán trực tuyến tối thiểu là 2.000 VND.',
  'ServiceBooking.DuplicateActiveRequest': 'Bạn đã có một yêu cầu đang xử lý cho dịch vụ và khung giờ này. Xem trong Yêu cầu của tôi.',
  'ServiceBooking.PaymentWindowClosed': 'Đã quá hạn thanh toán cho yêu cầu này. Bạn có thể gửi yêu cầu mới.',
  'ServiceBooking.PaymentLinkInProgress': 'Liên kết thanh toán đang được tạo. Vui lòng thử lại sau ít phút.',
  'ServiceBooking.PaymentGatewayUnavailable': 'Cổng thanh toán payOS chưa phản hồi. Vui lòng thử lại sau ít phút.',
  'ServiceProviderRequest.InvalidState': 'Trạng thái yêu cầu vừa thay đổi. Vui lòng kiểm tra lại yêu cầu của bạn.',
  'ServiceProviderRequest.VersionConflict': 'Yêu cầu vừa được cập nhật ở nơi khác. Vui lòng kiểm tra lại yêu cầu của bạn.',
};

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
          : errorCode && SERVICE_BOOKING_ERRORS[errorCode]
            ? SERVICE_BOOKING_ERRORS[errorCode]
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

/** TM-231 `GET /commercial-services/nearby`: services whose POI lies within `radiusKm`, nearest first. */
export interface NearbyCommercialService {
  id: number;
  category: string;
  name: string;
  providerName: string;
  priceAmount: number;
  currencyCode: string;
  priceUnit: string;
  coverImageUrl: string | null;
  poiId: number;
  poiName: string;
  poiAddress: string | null;
  poiLatitude: number;
  poiLongitude: number;
  distanceKm: number;
  bookingMode: ServiceBookingMode;
  paymentPolicy: ServicePaymentPolicy;
  depositPercent: number | null;
}

export interface NearbyCommercialServicePage {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  radiusKm: number;
  items: NearbyCommercialService[];
}

export function getNearbyCommercialServices(params: {
  latitude: number;
  longitude: number;
  radiusKm: number;
  category: CommercialCategory;
  page?: number;
  pageSize?: number;
  signal?: AbortSignal;
}): Promise<NearbyCommercialServicePage> {
  const query = new URLSearchParams({
    lat: String(roundCoordinate(params.latitude)),
    lng: String(roundCoordinate(params.longitude)),
    radiusKm: String(params.radiusKm),
    category: params.category,
    page: String(params.page ?? 1),
    pageSize: String(params.pageSize ?? 12),
  });
  return commercialServiceRequest<NearbyCommercialServicePage>(
    `/commercial-services/nearby?${query.toString()}`,
    { signal: params.signal },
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

/**
 * Why the availability of a service cannot be shown:
 * - `closed`: the provider stopped taking new requests (MSG75);
 * - `notBookable`: the booking API does not know the service (404), although the catalog lists it.
 */
export type AvailabilityClosedReason = 'closed' | 'notBookable';

export function availabilityClosedReason(error: unknown): AvailabilityClosedReason | null {
  if (!(error instanceof CommercialServiceApiError)) return null;
  if (error.errorCode === 'MSG75') return 'closed';
  if (error.errorCode === 'ServiceProviderRequest.NotFound' || error.status === 404) return 'notBookable';
  return null;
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
  category?: CommercialCategory | 'Hotel';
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

/** One of the signed-in traveler's own service bookings; 404 for a booking that belongs to someone else. */
export function getTravelerServiceBooking(bookingId: number, signal?: AbortSignal): Promise<TravelerServiceBookingItem> {
  return commercialServiceRequest<TravelerServiceBookingItem>(
    `/traveler/service-booking-requests/${bookingId}`,
    { signal }
  );
}

/** State the backend returns after asking payOS about a booking's payment link (status sync). */
export interface ServicePaymentState {
  bookingId: number;
  status: string;
  paymentStatus: 'Unpaid' | 'Paid' | 'DepositPaid';
  amountPaid: number;
  refundStatus?: 'None' | 'Pending' | 'Completed';
}

/** TM-231 C15: after the payer returns from checkout, ask the backend to confirm the payment with payOS. */
export function syncTravelerServicePayment(bookingId: number): Promise<ServicePaymentState> {
  return commercialServiceRequest<ServicePaymentState>(
    `/traveler/service-booking-requests/${bookingId}/payments/sync`,
    { method: 'POST' }
  );
}

export interface ServicePaymentLink {
  bookingId: number;
  checkoutUrl: string;
  amountVnd: number;
  expiresAt: string;
  paymentDeadline: string;
}

/** TM-231 C1/C2: create the payOS link of an accepted prepaid request, or reuse the one still open. */
export function createTravelerServicePayment(bookingId: number): Promise<ServicePaymentLink> {
  return commercialServiceRequest<ServicePaymentLink>(
    `/traveler/service-booking-requests/${bookingId}/payments`,
    { method: 'POST' }
  );
}

/** TM-231 C13: settles the link when the local backend runs the Mock provider; the endpoint is 404 otherwise. */
export function completeMockServicePayment(bookingId: number): Promise<ServicePaymentState> {
  return commercialServiceRequest<ServicePaymentState>(
    `/traveler/service-booking-requests/${bookingId}/payments/mock-complete`,
    { method: 'POST' }
  );
}

/** Where to send the payer. Only HTTPS pages are opened; the local Mock checkout has no page for service bookings. */
export function resolveServiceCheckout(checkoutUrl: string): { kind: 'external'; url: string } | { kind: 'mock' } | null {
  try {
    const url = new URL(checkoutUrl);
    if (['localhost', '127.0.0.1'].includes(url.hostname) && url.pathname === '/checkout/mock') return { kind: 'mock' };
    return url.protocol === 'https:' ? { kind: 'external', url: url.href } : null;
  } catch {
    return null;
  }
}

/** Accepting creates a new booking at the suggested time (already accepted by the provider); declining closes it. */
export function answerServiceSuggestion(
  bookingId: number, answer: 'accept' | 'decline', key: string, expectedAmount?: number | null
): Promise<CommercialServiceSubmission> {
  return commercialServiceRequest<CommercialServiceSubmission>(
    `/traveler/service-booking-requests/${bookingId}/suggestion/${answer}`
      + (answer === 'accept' && expectedAmount != null ? `?expectedAmount=${expectedAmount}` : ''),
    { method: 'POST', headers: { 'Idempotency-Key': key } }
  );
}

export function cancelTravelerServiceBooking(
  bookingId: number, expectedRefund?: number
): Promise<CommercialServiceSubmission> {
  return commercialServiceRequest<CommercialServiceSubmission>(
    `/traveler/service-booking-requests/${bookingId}/cancel` + (expectedRefund === undefined ? '' : '?expectedRefund=' + expectedRefund),
    { method: 'POST' }
  );
}
