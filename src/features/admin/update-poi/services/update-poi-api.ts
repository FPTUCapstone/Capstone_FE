import type {
  AdminPoiDetail,
  PoiOpeningException,
  UpdatePoiContactRequest,
  UpdatePoiRequest,
  UpdatePoiResult,
  UpdatePoiVisitTipsRequest,
  UpsertPoiOpeningExceptionRequest,
} from '../types/update-poi';

export type UpdatePoiErrorKind =
  | 'validation' | 'unauthenticated' | 'forbidden' | 'poiNotFound' | 'referenceNotFound'
  | 'inactive' | 'stale' | 'categoryBlocked' | 'duplicate' | 'referenceMismatch'
  | 'unavailable' | 'unconfirmed';

export interface ReferenceMismatchInfo {
  activeItinerariesCount: number;
  activeRoutesCount: number;
  openCommercialBookingsCount: number;
  /** SRS MSG194 has a single {Reference_Count}; the sum of the three BE counts (pending PM confirmation). */
  total: number;
  referenceSnapshotToken: string;
}

// Messages are chosen by errorCode / status, never from the (generic) ProblemDetails title.
const MESSAGES: Record<UpdatePoiErrorKind, string> = {
  validation: 'Vui lòng kiểm tra lại các thông tin được đánh dấu.',
  unauthenticated: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.',
  forbidden: 'Bạn không có quyền sử dụng chức năng này.',
  poiNotFound: 'Địa điểm này không còn tồn tại.',
  referenceNotFound: 'Danh mục hoặc thẻ đã chọn không còn tồn tại. Vui lòng tải lại danh mục và kiểm tra lựa chọn.',
  inactive: 'Địa điểm đã ngừng hoạt động và không thể chỉnh sửa.',
  stale: 'Địa điểm đã được người khác cập nhật. Bản nháp của bạn vẫn được giữ lại; hãy tải phiên bản mới nhất để tiếp tục.',
  categoryBlocked: 'Không thể đổi danh mục vì địa điểm đã liên kết với nhà cung cấp hoặc dịch vụ thương mại.',
  duplicate: 'Đã có địa điểm đang hoạt động trùng tên và vị trí.',
  referenceMismatch: 'Địa điểm đang được sử dụng trong lịch trình, tuyến đường hoặc đặt chỗ.',
  unavailable: 'TripMate hiện chưa thể xử lý yêu cầu. Vui lòng kiểm tra kết nối và thử lại.',
  unconfirmed: 'Chưa thể xác nhận kết quả lưu. Vui lòng tải lại địa điểm để kiểm tra trước khi thử lại.',
};

export class UpdatePoiApiError extends Error {
  existingPoiId?: number;
  references?: ReferenceMismatchInfo;
  hasProviderLink?: boolean;
  commercialServiceCount?: number;
  errors: Record<string, string[]> = {};

  constructor(public kind: UpdatePoiErrorKind, public status: number) {
    super(MESSAGES[kind]);
  }
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function classify(status: number, body: unknown): UpdatePoiApiError {
  const code = record(body) && typeof body.errorCode === 'string' ? body.errorCode : undefined;
  const make = (kind: UpdatePoiErrorKind) => new UpdatePoiApiError(kind, status);
  if (status >= 500) return make('unavailable');
  if (status === 401) return make('unauthenticated');
  if (status === 403) return make('forbidden');
  if (status === 400) {
    const error = make('validation');
    if (code === 'Poi.InvalidOpeningException') {
      error.message = 'Không thể thêm, sửa hoặc xóa ngày nghỉ đặc biệt đã qua.';
    }
    if (code === 'Poi.InvalidPhoto') {
      error.message = 'Ảnh địa điểm không hợp lệ. Vui lòng kiểm tra định dạng thực tế, dung lượng và số lượng ảnh.';
      error.errors.photos = [error.message];
    }
    if (record(body) && record(body.errors)) {
      for (const [key, messages] of Object.entries(body.errors)) {
        if (Array.isArray(messages) && messages.every((m) => typeof m === 'string')) error.errors[key] = messages;
      }
    }
    return error;
  }
  if (status === 404) {
    if (code === 'Poi.NotFound') return make('poiNotFound');
    if (code === 'Poi.ReferenceNotFound') return make('referenceNotFound');
    return make('unconfirmed');
  }
  if (status === 409 && record(body)) {
    if (code === 'Poi.Inactive') return make('inactive');
    if (code === 'Poi.StaleVersion') return make('stale');
    if (code === 'Poi.CategoryChangeBlocked') {
      const error = make('categoryBlocked');
      if (typeof body.hasProviderLink === 'boolean') error.hasProviderLink = body.hasProviderLink;
      if (count(body.commercialServiceCount)) error.commercialServiceCount = body.commercialServiceCount;
      return error;
    }
    if (code === 'Poi.PossibleDuplicate') {
      const error = make('duplicate');
      if (count(body.existingPoiId) && body.existingPoiId > 0) error.existingPoiId = body.existingPoiId;
      return error;
    }
    if (code === 'POI.ReferenceMismatch') {
      const { activeItinerariesCount: a, activeRoutesCount: r, openCommercialBookingsCount: b, referenceSnapshotToken: token } = body;
      // Without the counts and a token the MSG194 flow cannot be completed safely: do not invent them.
      if (!count(a) || !count(r) || !count(b) || typeof token !== 'string' || !token) return make('unconfirmed');
      const error = make('referenceMismatch');
      error.references = { activeItinerariesCount: a, activeRoutesCount: r, openCommercialBookingsCount: b, total: a + r + b, referenceSnapshotToken: token };
      return error;
    }
  }
  return make('unconfirmed');
}

async function call(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, cache: 'no-store', credentials: 'same-origin', signal: init?.signal ?? AbortSignal.timeout(30000) });
  } catch {
    throw new UpdatePoiApiError('unconfirmed', 0);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw classify(response.status, body);
  return body;
}

function isDetail(value: unknown): value is AdminPoiDetail {
  if (!record(value)) return false;
  const links = value.commercialLinks;
  const refs = value.references;
  return count(value.id) && typeof value.name === 'string' && typeof value.categoryId === 'number'
    && typeof value.updatedAtUtc === 'string' && value.updatedAtUtc !== ''
    && (value.status === 'Active' || value.status === 'Inactive')
    && Array.isArray(value.openingHours) && Array.isArray(value.tagIds)
    && (value.photos === undefined || (Array.isArray(value.photos) && value.photos.every(photo =>
      record(photo) && count(photo.id) && photo.id > 0 && typeof photo.url === 'string'
      && /^https?:\/\//i.test(photo.url) && count(photo.sortOrder)
      && (photo.caption === null || typeof photo.caption === 'string'))))
    && record(links) && typeof links.hasProviderLink === 'boolean' && count(links.commercialServiceCount)
    && record(refs) && count(refs.activeItinerariesCount) && count(refs.activeRoutesCount)
    && count(refs.openCommercialBookingsCount) && typeof refs.referenceSnapshotToken === 'string';
}

const isTime = (value: unknown): value is string | null => value === null || (typeof value === 'string' && /^\d{2}:\d{2}(:\d{2})?$/.test(value));

function parseOpeningExceptions(body: unknown): PoiOpeningException[] {
  if (!record(body) || !Array.isArray(body.items)) throw new UpdatePoiApiError('unconfirmed', 200);
  return body.items.flatMap((item: unknown) => record(item)
    && typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
    && typeof item.isClosed === 'boolean' && isTime(item.openTime) && isTime(item.closeTime)
    ? [{
      date: item.date,
      isClosed: item.isClosed,
      openTime: item.openTime,
      closeTime: item.closeTime,
      note: typeof item.note === 'string' ? item.note : null,
    }]
    : []);
}

const exceptionsPath = (id: string) => `/api/admin/pois/${encodeURIComponent(id)}/opening-exceptions`;

/** Special days from today on (UC-52 batch D). */
export async function loadOpeningExceptions(id: string, signal?: AbortSignal): Promise<PoiOpeningException[]> {
  return parseOpeningExceptions(await call(exceptionsPath(id), { signal }));
}

export async function saveOpeningException(
  id: string,
  date: string,
  request: UpsertPoiOpeningExceptionRequest,
): Promise<PoiOpeningException[]> {
  const body = await call(`${exceptionsPath(id)}/${encodeURIComponent(date)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  return parseOpeningExceptions(body);
}

export async function deleteOpeningException(id: string, date: string): Promise<PoiOpeningException[]> {
  return parseOpeningExceptions(await call(`${exceptionsPath(id)}/${encodeURIComponent(date)}`, { method: 'DELETE' }));
}

export async function loadPoiDetail(id: string, signal?: AbortSignal): Promise<AdminPoiDetail> {
  const body = await call(`/api/admin/pois/${encodeURIComponent(id)}`, { signal });
  if (!isDetail(body)) throw new UpdatePoiApiError('unconfirmed', 502);
  return { ...body, photos: body.photos ?? [] };
}

/** Saves only the phone and website; returns the refreshed detail with its new version. */
export async function submitPoiContact(id: string, request: UpdatePoiContactRequest): Promise<AdminPoiDetail> {
  const body = await call(`/api/admin/pois/${encodeURIComponent(id)}/contact`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!isDetail(body)) throw new UpdatePoiApiError('unconfirmed', 502);
  return { ...body, photos: body.photos ?? [] };
}

/** Saves only the visiting tips; returns the refreshed detail with its new version. */
export async function submitPoiVisitTips(id: string, request: UpdatePoiVisitTipsRequest): Promise<AdminPoiDetail> {
  const body = await call(`/api/admin/pois/${encodeURIComponent(id)}/visit-tips`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!isDetail(body)) throw new UpdatePoiApiError('unconfirmed', 502);
  return { ...body, photos: body.photos ?? [] };
}

export async function submitPoiUpdate(id: string, request: UpdatePoiRequest, photos?: File[]): Promise<UpdatePoiResult> {
  let multipart: FormData | undefined;
  if (photos !== undefined) {
    multipart = new FormData();
    multipart.set('poi', JSON.stringify(request));
    for (const photo of photos) multipart.append('photos', photo);
  }
  const body = await call(`/api/admin/pois/${encodeURIComponent(id)}`, {
    method: 'PUT',
    ...(multipart ? { body: multipart, signal: AbortSignal.timeout(90000) } : {
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request),
    }),
  });
  if (!record(body) || typeof body.messageCode !== 'string' || !Array.isArray(body.changedFields) || !isDetail(body.poi)) {
    throw new UpdatePoiApiError('unconfirmed', 502);
  }
  return { ...body, poi: { ...body.poi, photos: body.poi.photos ?? [] } } as unknown as UpdatePoiResult;
}
