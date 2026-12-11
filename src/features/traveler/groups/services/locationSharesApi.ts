import { getApiBase } from '@/lib/apiBase';
import { itineraryShareId } from './itinerarySharesApi';
import { chatRequest, TravelGroupHttpError } from './travelGroupApi';

export interface LocationShareSnapshot {
  shareId: string;
  conversationKind: string;
  conversationId: number;
  senderUserId: number;
  senderName: string;
  latitude: number;
  longitude: number;
  sharedAtUtc: string;
  isActive: boolean;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOCATION_MARKER = /^tripmate:location-share:([0-9a-f-]+)$/i;
const positive = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0;
const date = (value: unknown): value is string =>
  typeof value === 'string' && /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) && Number.isFinite(Date.parse(value));
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const boundedSignal = (signal?: AbortSignal) =>
  AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(20000)]);
const invalid = () =>
  new TravelGroupHttpError(502, 'Dữ liệu chia sẻ vị trí không hợp lệ. Vui lòng thử lại.', 'server.invalid_contract');

export function locationShareId(content: string): string | null {
  const marker = LOCATION_MARKER.exec(content.trim());
  return marker && UUID_PATTERN.test(marker[1]) ? marker[1].toLowerCase() : null;
}

export function formatThreadPreview(preview: string | null): string {
  if (!preview) return 'Chưa có tin nhắn';
  const isSelf = preview.startsWith('Bạn: ');
  const body = (isSelf ? preview.slice(5) : preview).trim();
  const prefix = isSelf ? 'Bạn: ' : '';
  if (/^tripmate:chat-image:[a-f0-9-]{36}(,[a-f0-9-]{36}){0,4}$/i.test(body)) return prefix + 'Đã gửi ảnh';

  if (itineraryShareId(body) || body.toLowerCase().startsWith('tripmate:itinerary-share:')) {
    return `${prefix}Đã chia sẻ lịch trình`;
  }
  if (locationShareId(body) || body.toLowerCase().startsWith('tripmate:location-share:')) {
    return `${prefix}Đã chia sẻ vị trí`;
  }
  return preview;
}

export async function fetchLocationShare(
  shareId: string,
  signal?: AbortSignal,
): Promise<LocationShareSnapshot> {
  if (!UUID_PATTERN.test(shareId)) throw invalid();
  const data = await chatRequest<unknown>(
    `${getApiBase()}/messaging/location-shares/${shareId}`,
    'GET',
    undefined,
    boundedSignal(signal),
  );
  const validCoord = (value: unknown, max: number): value is number =>
    typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= max;

  if (
    !record(data) ||
    typeof data.shareId !== 'string' ||
    data.shareId.toLowerCase() !== shareId.toLowerCase() ||
    typeof data.conversationKind !== 'string' ||
    !positive(data.conversationId) ||
    !positive(data.senderUserId) ||
    typeof data.senderName !== 'string' ||
    !validCoord(data.latitude, 90) ||
    !validCoord(data.longitude, 180) ||
    !date(data.sharedAtUtc) ||
    typeof data.isActive !== 'boolean'
  ) {
    throw invalid();
  }

  return data as unknown as LocationShareSnapshot;
}
