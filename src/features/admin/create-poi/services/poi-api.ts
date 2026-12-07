import type { CatalogueOption, CreatePoiRequest, PoiCatalogue, PoiResponse } from '../types/poi';

export class PoiApiError extends Error {
  constructor(public status: number, message: string, public errors: Record<string, string[]> = {}, public existingPoiId?: number, public errorCode?: string) { super(message); }
}

function messageFor(status: number): string {
  switch (status) {
    case 400: return 'Một số trường cần được kiểm tra. Vui lòng xem lại các trường được đánh dấu.';
    case 401: return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.';
    case 403: return 'Cần có tài khoản nhân viên đang hoạt động.';
    case 404: return 'Danh mục hoặc thẻ đã chọn không còn khả dụng. Hãy tải lại danh mục và kiểm tra lựa chọn.';
    case 409: return 'Đã có địa điểm đang hoạt động trùng tên và tọa độ.';
    default: return 'Chưa thể xác nhận việc lưu. Hãy kiểm tra địa điểm đã được tạo chưa trước khi thử lại.';
  }
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

async function request(path: string, init?: RequestInit): Promise<{ response: Response; body: unknown }> {
  let response: Response;
  try { response = await fetch(path, { ...init, cache: 'no-store', credentials: 'same-origin', signal: init?.signal ?? AbortSignal.timeout(30000) }); }
  catch { throw new PoiApiError(0, messageFor(0)); }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const errorCode = record(body) && typeof body.errorCode === 'string' ? body.errorCode : undefined;
    const errors: Record<string, string[]> = {};
    if (response.status === 400 && record(body) && record(body.errors)) {
      for (const [key, messages] of Object.entries(body.errors)) {
        if (Array.isArray(messages) && messages.every(m => typeof m === 'string')) errors[key] = messages;
      }
    }
    const id = record(body) && typeof body.existingPoiId === 'number' && Number.isSafeInteger(body.existingPoiId) && body.existingPoiId > 0 ? body.existingPoiId : undefined;
    const message = errorCode === 'Poi.InvalidPhoto'
      ? 'Tải lên tối đa 4 ảnh JPG, PNG hoặc WebP, tổng dung lượng không quá 4 MB.'
      : errorCode === 'Poi.InvalidCommercialMetadata'
        ? 'Nhập giá tham khảo bằng VND (số nguyên) và URL nguồn hợp lệ cho danh mục thương mại.'
        : response.status === 404 && errorCode !== 'Poi.ReferenceNotFound'
          ? 'Dịch vụ địa điểm hiện không khả dụng. Vui lòng liên hệ quản trị viên.'
          : messageFor(response.status);
    throw new PoiApiError(response.status, message, errors, id, errorCode);
  }
  return { response, body };
}

export async function createPoi(dto: CreatePoiRequest, photos: File[] = []): Promise<PoiResponse> {
  let result;
  if (photos.length > 0) {
    const form = new FormData();
    form.set('poi', JSON.stringify(dto));
    for (const photo of photos) form.append('photos', photo);
    result = await request('/api/admin/pois/with-photos', {
      method: 'POST', body: form, signal: AbortSignal.timeout(100_000),
    });
  } else {
    result = await request('/api/admin/pois', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dto) });
  }
  const { response, body } = result;
  if (response.status !== 201 || !record(body) || typeof body.id !== 'number' || !Number.isSafeInteger(body.id) || body.id <= 0 || typeof body.name !== 'string' || !body.name.trim() || !['Active', 'Inactive'].includes(String(body.status))) throw new PoiApiError(502, messageFor(502));
  return body as unknown as PoiResponse;
}

export async function loadCatalogue(signal?: AbortSignal): Promise<PoiCatalogue> {
  let body: unknown;
  try { ({ body } = await request('/api/admin/pois/catalogue', { signal })); }
  catch (error) {
    if (error instanceof PoiApiError && (error.status === 0 || error.status >= 500)) throw new PoiApiError(error.status, 'Không thể tải danh mục. Vui lòng tải lại hoặc thử lại sau.');
    throw error;
  }
  const options = (value: unknown): value is CatalogueOption[] => Array.isArray(value) && value.every(v => record(v) && typeof v.id === 'number' && Number.isInteger(v.id) && v.id > 0 && typeof v.name === 'string');
  if (!record(body) || !options(body.categories) || !options(body.tags)) throw new PoiApiError(502, 'Không thể đọc dữ liệu danh mục. Vui lòng tải lại.');
  return { categories: body.categories, tags: body.tags };
}
