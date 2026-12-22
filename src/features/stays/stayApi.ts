import { vietnameseText } from '@/lib/vietnameseText';
import { withoutPostcode } from '@/lib/address';
import { AuthStorage } from '@/features/auth/session/authSession';
import { getApiBase } from '@/lib/apiBase';
import { myRequestsHref } from '@/features/commercial-services/myRequestsHref';

export interface StayFacility {
  poiId: number;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  description: string | null;
  published: boolean;
  acceptingRequests: boolean;
  imageUrl?: string | null;
}

export type ServiceOfferStatus = 'Open' | 'Accepted' | 'Expired' | 'Withdrawn';

/** TM-231: a provider's priced answer to an inquiry. `status` is already the effective one (an overdue open offer reads Expired). */
export interface ServiceOffer {
  id: number;
  stayInquiryId: number;
  serviceId: number;
  serviceName: string;
  startsAtUtc: string;
  endsAtUtc: string;
  quantity: number;
  totalPrice: number;
  note: string | null;
  status: ServiceOfferStatus;
  expiresAtUtc: string;
  serviceBookingId: number | null;
  paymentPolicy: 'PayAtVenue' | 'Full' | 'Deposit';
  depositPercent: number | null;
  amountDueOnline: number;
  returnTerms?: import('../commercial-services/ReturnTerms').Terms;
  fulfilmentLocationLabel?: string | null;
  pickupOrArrivalInstructions?: string | null;
}

export interface StayInquiry {
  id: number;
  poiId?: number;
  facilityName: string;
  itineraryId?: number | null;
  arrival: string;
  departure: string;
  guests: number;
  contactName: string;
  contact: string;
  note: string | null;
  status: 'Sent' | 'Replied' | 'Declined';
  reply: string | null;
  canUseStartPoint?: boolean;
  offer?: ServiceOffer | null;
  facilityAddress?: string | null;
  facilityLatitude?: number | null;
  facilityLongitude?: number | null;
}

export function stayLocationText(
  facilityAddress?: string | null,
  fulfilmentLocationLabel?: string | null,
): string | null {
  const addr = facilityAddress?.trim() ? withoutPostcode(facilityAddress.trim()) : '';
  const label = fulfilmentLocationLabel?.trim() ?? '';
  if (!addr && !label) return null;
  if (!label) return addr;
  if (!addr) return label;
  const addrLower = addr.toLowerCase();
  const labelLower = label.toLowerCase();
  if (addrLower.includes(labelLower)) return addr;
  if (labelLower.includes(addrLower)) return label;
  return `${label} · ${addr}`;
}

export function stayMapsHref({
  latitude,
  longitude,
  address,
  fulfilmentLocationLabel,
}: {
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  fulfilmentLocationLabel?: string | null;
}): string | null {
  if (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180 &&
    (latitude !== 0 || longitude !== 0)
  ) {
    return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
  }
  const place = address?.trim() ? withoutPostcode(address.trim()) : fulfilmentLocationLabel?.trim() ?? '';
  if (!place) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
}

export const stayOfferStatus: Record<ServiceOfferStatus, string> = {
  Open: 'Đang hiệu lực',
  Accepted: 'Đã được chấp nhận',
  Expired: 'Đã hết hạn',
  Withdrawn: 'Đã rút',
};

export const stayStatus = {
  Sent: 'Đã gửi',
  Replied: 'Cơ sở đã phản hồi',
  Declined: 'Đã từ chối',
} as const;

export const STAY_DIRECT_EXCHANGE_NOTICE =
  'Bạn sẽ trao đổi trực tiếp với cơ sở về phòng trống, giá, giữ chỗ và thanh toán.';

export function formatStayDate(iso?: string | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function countStayNights(arrival?: string | null, departure?: string | null): number {
  if (!arrival || !departure) return 0;
  const start = Date.parse(`${arrival.slice(0, 10)}T00:00:00Z`);
  const end = Date.parse(`${departure.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.round((end - start) / 86_400_000);
}

export function canUseStayStartPoint({ latitude, longitude }: StayFacility): boolean {
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    && (latitude !== 0 || longitude !== 0);
}

export function todayInVietnam(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function validStayContact(contact: string): boolean {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return true;
  return /^\+?[0-9() .-]+$/.test(contact) && /^\d{7,15}$/.test(contact.replace(/\D/g, ''));
}

export class StayRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

export async function retryKeyForStay(userId: number, body: string, fallbackKey: string): Promise<{
  key: string;
  clear: () => void;
}> {
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
    const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    const storageKey = `tripmate-stay-attempt:${userId}:${fingerprint}`;
    const key = localStorage.getItem(storageKey) ?? fallbackKey;
    localStorage.setItem(storageKey, key);
    return { key, clear: () => {
      try {
        if (localStorage.getItem(storageKey) === key) localStorage.removeItem(storageKey);
      } catch { /* Storage may become unavailable mid-request. */ }
    } };
  } catch {
    // Keep same-page replay working in browsers where storage or digest is unavailable.
    return { key: fallbackKey, clear: () => undefined };
  }
}

export async function stayRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  if (init?.body) headers.set('Content-Type', 'application/json');
  const proxyRequest = path.startsWith('/api/');
  const accessToken = AuthStorage.getContext()?.accessToken;
  if (accessToken && !proxyRequest) headers.set('Authorization', `Bearer ${accessToken}`);
  const response = await fetch(proxyRequest ? path : `${getApiBase()}${path}`,
    { ...init, headers, cache: 'no-store' });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new StayRequestError(response.status === 401 ? 'Vui lòng đăng nhập để tiếp tục.'
      : vietnameseText(error?.title) && response.status < 500 ? error.title
        : 'Không thể tải dữ liệu lưu trú. Vui lòng thử lại.',
    response.status, typeof error?.errorCode === 'string' ? error.errorCode : undefined);
  }
  return response.json() as Promise<T>;
}

export function positiveId(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function stayRequestsHref(itineraryId?: number, requestId?: number): string {
  // The list lives on the shared "Yêu cầu của tôi" page; /stays/requests only serves one request's detail.
  if (!requestId) return myRequestsHref('stays', itineraryId);
  const query = new URLSearchParams();
  query.set('requestId', String(requestId));
  if (itineraryId) query.set('itineraryId', String(itineraryId));
  return `/stays/requests?${query}`;
}

export const OFFER_NOTE_MAX_LENGTH = 1000;
export const OFFER_MAX_PRICE = 9_999_999_999;

export interface StayOfferInput {
  serviceId: number;
  quantity: number;
  totalPrice: number;
  note?: string;
}

/** TM-231 S5: the hotel answers an inquiry with an offer; a new offer replaces the open one. */
export function createStayOffer(inquiryId: number, input: StayOfferInput): Promise<ServiceOffer> {
  const note = input.note?.trim();
  return stayRequest<ServiceOffer>(`/api/provider/stays/inquiries/${inquiryId}/offers`, {
    method: 'POST',
    body: JSON.stringify({ serviceId: input.serviceId, quantity: input.quantity, totalPrice: input.totalPrice, ...(note ? { note } : {}) }),
  });
}

export function withdrawStayOffer(offerId: number): Promise<ServiceOffer> {
  return stayRequest<ServiceOffer>(`/api/provider/stays/offers/${offerId}/withdraw`, { method: 'POST' });
}

export interface StayOfferReceipt {
  id: number;
  requestCode: string;
  status: string;
}

/** TM-231 SB-13: accepting turns the offer into a booking; repeating returns the same booking. */
export function acceptStayOffer(offerId: number, terms?: string): Promise<StayOfferReceipt> {
  return stayRequest<StayOfferReceipt>(`/traveler/service-offers/${offerId}/accept` + (terms ? '?terms=' + encodeURIComponent(terms) : ''), { method: 'POST' });
}

const OFFER_ERRORS: Record<string, string> = {
  'ServiceOffer.ServiceMismatch': 'Dịch vụ phải là phòng đang mở bán của đúng cơ sở trong yêu cầu.',
  'ServiceBooking.ChannelNotReady': 'Kênh thanh toán chưa sẵn sàng. Hãy kết nối kênh payOS và chờ được duyệt trước khi gửi báo giá thanh toán trực tuyến.',
  'ServiceBooking.AmountTooSmall': 'Số tiền thanh toán trực tuyến tối thiểu là 2.000 VND.',
  'ServiceOffer.NotOpen': 'Báo giá không còn hiệu lực.',
  'ServiceOffer.Expired': 'Báo giá đã hết hạn.',
  'Stay.Conflict': 'Liên hệ đã bị từ chối hoặc ngày nhận phòng đã qua nên không thể gửi báo giá.',
  'Stay.InvalidInput': 'Kiểm tra giá (số nguyên VND), số phòng và ghi chú tối đa 1.000 ký tự.',
  'Stay.NotFound': 'Không tìm thấy liên hệ hoặc báo giá.',
  'Stay.Forbidden': 'Tài khoản không có quyền thực hiện thao tác này.',
};

const TRAVELER_OFFER_ERRORS: Record<string, string> = {
  ...OFFER_ERRORS,
  'ServiceBooking.ChannelNotReady': 'Cơ sở chưa sẵn sàng nhận thanh toán trực tuyến. Vui lòng liên hệ cơ sở.',
  'ServiceOffer.NotOpen': 'Cơ sở đã rút hoặc thay báo giá này. Danh sách đã được làm mới.',
  'Stay.Conflict': 'Báo giá vừa thay đổi. Danh sách đã được làm mới.',
  MSG75: 'Phòng này không còn mở để đặt. Vui lòng liên hệ cơ sở.',
};

export function travelerOfferErrorText(error: unknown): string {
  if (error instanceof StayRequestError) return (error.code && TRAVELER_OFFER_ERRORS[error.code]) || error.message;
  return 'Không thể chấp nhận báo giá. Vui lòng thử lại.';
}

export function offerErrorText(error: unknown): string {
  if (error instanceof StayRequestError) return (error.code && OFFER_ERRORS[error.code]) || error.message;
  return 'Không thể xử lý báo giá. Vui lòng thử lại.';
}
