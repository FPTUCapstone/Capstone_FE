import type { CreatePoiRequest, OperatingScheduleDay, PoiFormData, PoiOpeningBreak, ValidationErrors } from '../types/poi';

const isBlank = (value: string | number) => String(value).trim() === '';
const isPositiveInt32 = (value: number) => Number.isInteger(value) && value > 0 && value <= 2147483647;
const validTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value);
const timeOnly = (value: string) => value.length === 5 ? `${value}:00` : value;

const commercialCategories = new Set([
  'hotel', 'khách sạn', 'vehicle', 'vehicle rental', 'vehiclerental', 'thuê xe', 'thuê phương tiện',
  'restaurant', 'nhà hàng',
  'lưu trú', 'accommodation', 'resort', 'homestay',
  'food & drink', 'food and drink', 'ẩm thực', 'ăn uống', 'quán ăn', 'café', 'cafe', 'coffee',
]);

export function isCommercialPoiCategory(name?: string): boolean {
  return commercialCategories.has(name?.trim().toLowerCase() ?? '');
}

export const acceptablePoiPhotos = 'image/jpeg,image/png,image/webp';
export const maxPoiPhotoBatchBytes = 4 * 1024 * 1024;
const weekdayNames = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

export function validatePoiPhotos(photos: File[], maxCount = 4): string | null {
  return photos.length > maxCount || photos.some((photo) =>
    !acceptablePoiPhotos.split(',').includes(photo.type) || photo.size === 0) ||
    photos.reduce((total, photo) => total + photo.size, 0) > maxPoiPhotoBatchBytes
    ? `Tải lên tối đa ${maxCount} ảnh JPG, PNG hoặc WebP, tổng dung lượng không quá 4 MB.`
    : null;
}

export function validateCommercialReference(price: string, source: string): string | null {
  if (!price.trim() && !source.trim()) return null;
  const amount = Number(price);
  let url: URL | undefined;
  try { url = new URL(source.trim()); } catch { /* invalid input */ }
  return !price.trim() || !Number.isSafeInteger(amount) || amount < 0 || amount > 9_999_999_999 ||
    source.trim().length > 500 || !url || !['https:', 'http:'].includes(url.protocol)
    ? 'Nhập giá tham khảo bằng VND (số nguyên) và URL nguồn hợp lệ dùng HTTP(S).'
    : null;
}

export function createEmptyPoiForm(): PoiFormData {
  return { name: '', category_id: '', description: '', address: '', latitude: '', longitude: '', environment_setting: 'Outdoor', avg_visit_duration_minutes: '', has_shelter: false, tags: [], operating_schedule: [], opening_hours_status: 'Verified' };
}

export function validatePoiForm(data: PoiFormData): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!data.name.trim() || data.name.trim().length > 200) errors.name = 'Nhập tên có độ dài từ 1 đến 200 ký tự.';
  if (!isPositiveInt32(Number(data.category_id))) errors.category_id = 'Chọn danh mục địa điểm.';
  if (data.address.trim().length > 400) errors.address = 'Địa chỉ không được vượt quá 400 ký tự.';
  if (data.description.trim().length > 2000) errors.description = 'Mô tả không được vượt quá 2.000 ký tự.';
  for (const [field, limit] of [['latitude', 90], ['longitude', 180]] as const) {
    if (isBlank(data[field]) || !Number.isFinite(Number(data[field])) || Math.abs(Number(data[field])) > limit) {
      errors[field] = `Nhập tọa độ trong khoảng từ -${limit} đến ${limit}.`;
    }
  }
  if (!isBlank(data.avg_visit_duration_minutes) && !isPositiveInt32(Number(data.avg_visit_duration_minutes))) errors.avg_visit_duration_minutes = 'Nhập số nguyên từ 1 đến 2.147.483.647 phút hoặc để trống để dùng 60 phút.';
  if (!['Indoor', 'Outdoor', 'Mixed'].includes(data.environment_setting)) errors.environment_setting = 'Chọn Trong nhà, Ngoài trời hoặc Kết hợp.';
  if (data.tags.some(id => !isPositiveInt32(id)) || new Set(data.tags).size !== data.tags.length) errors.tags = 'Chọn các thẻ khác nhau từ danh mục.';
  if (new Set(data.operating_schedule.map(h => h.day_of_week)).size !== data.operating_schedule.length) errors.operating_schedule = 'Mỗi ngày chỉ được có một khung giờ hoạt động.';
  for (const day of data.operating_schedule) {
    const key = `operating_schedule.${day.day_of_week}`;
    if (!Number.isInteger(day.day_of_week) || day.day_of_week < 0 || day.day_of_week > 6) errors[key] = 'Chọn ngày hợp lệ trong tuần.';
    else if (day.is_open && (!validTime(day.open_time) || !validTime(day.close_time) || timeOnly(day.open_time) >= timeOnly(day.close_time))) errors[key] = `${weekdayNames[day.day_of_week]}: giờ mở cửa phải sớm hơn giờ đóng cửa trong cùng ngày.`;
    else if (day.is_open && hasBreak(day) && !breakFits(day)) errors[key] = `${weekdayNames[day.day_of_week]}: giờ nghỉ trưa phải có đủ giờ bắt đầu và kết thúc, nằm trong giờ mở cửa.`;
  }
  return errors;
}

const hasBreak = (day: OperatingScheduleDay) => Boolean(day.break_start?.trim() || day.break_end?.trim());
// Strictly inside the open hours of that day (UC-52 batch D, B1).
const breakFits = (day: OperatingScheduleDay) => {
  const start = day.break_start ?? '';
  const end = day.break_end ?? '';
  return validTime(start) && validTime(end)
    && timeOnly(day.open_time) < timeOnly(start) && timeOnly(start) < timeOnly(end) && timeOnly(end) < timeOnly(day.close_time);
};

/** The breaks of the open days, as the API wants them. */
export function toOpeningBreaks(schedule: OperatingScheduleDay[]): PoiOpeningBreak[] {
  return schedule
    .filter(day => day.is_open && hasBreak(day))
    .map(day => ({ dayOfWeek: day.day_of_week, breakStart: timeOnly(day.break_start ?? ''), breakEnd: timeOnly(day.break_end ?? '') }));
}

// Form state can use UI names; only this flat DTO crosses the API boundary.
export function toCreatePoiRequest(data: PoiFormData, confirmDuplicate = false): CreatePoiRequest {
  if (Object.keys(validatePoiForm(data)).length) throw new Error('Invalid POI form');
  return {
    name: data.name.trim(), categoryId: Number(data.category_id),
    latitude: Number(data.latitude), longitude: Number(data.longitude),
    address: data.address.trim() || null, description: data.description.trim() || null,
    indoorOutdoor: data.environment_setting,
    averageVisitDurationMinutes: isBlank(data.avg_visit_duration_minutes) ? null : Number(data.avg_visit_duration_minutes),
    hasShelter: data.has_shelter, tagIds: [...data.tags],
    openingHours: data.operating_schedule.map(h => ({ dayOfWeek: h.day_of_week, openTime: h.is_open ? timeOnly(h.open_time) : null, closeTime: h.is_open ? timeOnly(h.close_time) : null, isClosed: !h.is_open })),
    openingHoursStatus: data.opening_hours_status ?? 'Verified',
    openingBreaks: toOpeningBreaks(data.operating_schedule),
    confirmDuplicate,
  };
}

export function mapPoiErrors(errors: Record<string, string[]>, data: PoiFormData): ValidationErrors {
  const mapped: ValidationErrors = {};
  const names: Record<string, string> = { categoryId: 'category_id', indoorOutdoor: 'environment_setting', averageVisitDurationMinutes: 'avg_visit_duration_minutes', hasShelter: 'has_shelter', tagIds: 'tags', openingHours: 'operating_schedule', openingHoursStatus: 'opening_hours_status', openingBreaks: 'operating_schedule' };
  for (const [rawKey, messages] of Object.entries(errors)) {
    const key = rawKey.replace(/^\$\./, '');
    const nested = /^openingHours\[(\d+)\]/.exec(key);
    const day = nested ? data.operating_schedule[Number(nested[1])]?.day_of_week : undefined;
    const target = day !== undefined ? `operating_schedule.${day}` : key.startsWith('tagIds[') ? 'tags' : names[key] ?? key;
    mapped[target] = [mapped[target], ...messages].filter(Boolean).join(' ');
  }
  return mapped;
}
