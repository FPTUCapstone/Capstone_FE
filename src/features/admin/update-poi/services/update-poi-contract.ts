import type { PoiFormData, ValidationErrors } from '@/features/admin/create-poi/types/poi';
import { toOpeningBreaks, validatePoiForm } from '@/features/admin/create-poi/services/poi-contract';
import type { AdminPoiDetail, UpdatePoiConfirmations, UpdatePoiRequest } from '../types/update-poi';

const DAY_NAMES = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const timeOnly = (value: string) => (value.length === 5 ? `${value}:00` : value);
// Browser <input type="time"> shows HH:mm; keep seconds only when they carry information.
const toInputTime = (value: string | null) => (value ? (value.endsWith(':00') && value.length === 8 ? value.slice(0, 5) : value) : '');

function breakOf(detail: AdminPoiDetail, dayOfWeek: number): { break_start?: string; break_end?: string } {
  const pause = detail.openingBreaks?.find((item) => item.dayOfWeek === dayOfWeek);
  return pause ? { break_start: toInputTime(pause.breakStart), break_end: toInputTime(pause.breakEnd) } : {};
}

export function detailToForm(detail: AdminPoiDetail): PoiFormData {
  return {
    name: detail.name,
    category_id: String(detail.categoryId),
    description: detail.description ?? '',
    address: detail.address ?? '',
    latitude: detail.latitude,
    longitude: detail.longitude,
    environment_setting: detail.indoorOutdoor,
    avg_visit_duration_minutes: detail.averageVisitDurationMinutes,
    has_shelter: detail.hasShelter,
    tags: [...detail.tagIds],
    operating_schedule: detail.openingHours.map((hour) => ({
      day_of_week: hour.dayOfWeek,
      day_name: DAY_NAMES[hour.dayOfWeek] ?? `Ngày ${hour.dayOfWeek}`,
      is_open: !hour.isClosed,
      open_time: toInputTime(hour.openTime),
      close_time: toInputTime(hour.closeTime),
      ...breakOf(detail, hour.dayOfWeek),
    })),
    opening_hours_status: detail.openingHoursStatus ?? 'Verified',
  };
}

/** Create allows a blank duration (BE defaults it); Update is a full replace, so it is required. */
export function validateUpdateForm(data: PoiFormData): ValidationErrors {
  const errors = validatePoiForm(data);
  if (!data.name.trim()) {
    errors.name = 'Thông tin này là bắt buộc.';
  }
  if (!String(data.category_id).trim()) {
    errors.category_id = 'Thông tin này là bắt buộc.';
  }
  if (String(data.avg_visit_duration_minutes).trim() === '') {
    errors.avg_visit_duration_minutes = 'Thông tin này là bắt buộc.';
  }
  return errors;
}

const FIELD_MAP: Record<string, string> = {
  name: 'name',
  categoryid: 'category_id',
  address: 'address',
  description: 'description',
  latitude: 'latitude',
  longitude: 'longitude',
  indooroutdoor: 'environment_setting',
  averagevisitdurationminutes: 'avg_visit_duration_minutes',
  hasshelter: 'has_shelter',
  tagids: 'tags',
  openinghours: 'operating_schedule',
  openinghoursstatus: 'opening_hours_status',
  openingbreaks: 'operating_schedule',
  expectedupdatedatutc: 'expectedUpdatedAtUtc',
  photos: 'photos',
  retainedphotoids: 'photos',
};

const FIELD_LABELS: Record<string, string> = {
  name: 'Tên địa điểm', category_id: 'Danh mục', address: 'Địa chỉ', description: 'Mô tả',
  latitude: 'Vĩ độ', longitude: 'Kinh độ', environment_setting: 'Không gian',
  avg_visit_duration_minutes: 'Thời gian tham quan', has_shelter: 'Thông tin nơi trú',
  tags: 'Thẻ', operating_schedule: 'Giờ mở cửa', opening_hours_status: 'Nguồn giờ mở cửa', photos: 'Ảnh địa điểm',
  expectedUpdatedAtUtc: 'Phiên bản dữ liệu',
};

function vietnameseValidationMessage(message: string, field: string): string {
  if (/[ăâđêôơưàáảãạèéẻẽẹìíỉĩịòóỏõọùúủũụỳýỷỹỵ]/i.test(message)) return message;
  const label = FIELD_LABELS[field.split('.')[0]] ?? 'Thông tin';
  if (/is required|are required|must not be (?:empty|null)|field is required/i.test(message)) return `${label} là thông tin bắt buộc.`;
  const length = /(?:must be\s+|maximum length[^\d]*)(\d+) characters?/i.exec(message);
  if (length) return `${label} không được vượt quá ${length[1]} ký tự.`;
  if (/closed|IsClosed/i.test(message)) return 'Ngày đóng cửa không được có giờ mở hoặc giờ đóng cửa.';
  if (/invalid day|day invalid|dayofweek/i.test(message)) return 'Ngày trong tuần không hợp lệ.';
  if (/one opening-hours entry|per day/i.test(message)) return 'Mỗi ngày chỉ được có một khung giờ mở cửa.';
  if (/distinct/i.test(message)) return 'Không được chọn thẻ trùng lặp.';
  if (/Indoor|Outdoor|Mixed/i.test(message)) return 'Vui lòng chọn Trong nhà, Ngoài trời hoặc Kết hợp.';
  if (field === 'latitude' && /range|between/i.test(message)) return 'Vĩ độ phải từ -90 đến 90.';
  if (field === 'longitude' && /range|between/i.test(message)) return 'Kinh độ phải từ -180 đến 180.';
  if (/positive|greater than ['"]?0/i.test(message)) return `${label} phải lớn hơn 0.`;
  return `${label} không hợp lệ. Vui lòng kiểm tra lại.`;
}

/** Maps ASP.NET ValidationProblemDetails keys case-insensitively onto form field keys. */
export function mapUpdatePoiErrors(errors: Record<string, string[]>, data: PoiFormData): ValidationErrors {
  const mapped: ValidationErrors = {};
  for (const [rawKey, messages] of Object.entries(errors)) {
    const cleaned = rawKey.replace(/^\$\./, '');
    const lower = cleaned.toLowerCase();
    const nestedHour = /^openinghours\[(\d+)\]/.exec(lower);
    let target: string;
    if (nestedHour) {
      const day = data.operating_schedule[Number(nestedHour[1])]?.day_of_week;
      target = day !== undefined ? `operating_schedule.${day}` : 'operating_schedule';
    } else if (lower.startsWith('tagids[')) {
      target = 'tags';
    } else {
      target = FIELD_MAP[lower] ?? cleaned;
    }
    mapped[target] = [mapped[target], ...messages.map(message => vietnameseValidationMessage(message, target))].filter(Boolean).join(' ');
  }
  return mapped;
}

export function toUpdatePoiRequest(
  data: PoiFormData,
  expectedUpdatedAtUtc: string,
  confirmations: UpdatePoiConfirmations,
): UpdatePoiRequest {
  if (Object.keys(validateUpdateForm(data)).length) throw new Error('Invalid POI form');
  return {
    name: data.name.trim(),
    categoryId: Number(data.category_id),
    latitude: Number(data.latitude),
    longitude: Number(data.longitude),
    address: data.address.trim() || null,
    description: data.description.trim() || null,
    indoorOutdoor: data.environment_setting,
    averageVisitDurationMinutes: Number(data.avg_visit_duration_minutes),
    hasShelter: data.has_shelter,
    openingHours: data.operating_schedule.map((h) => ({
      dayOfWeek: h.day_of_week,
      openTime: h.is_open ? timeOnly(h.open_time) : null,
      closeTime: h.is_open ? timeOnly(h.close_time) : null,
      isClosed: !h.is_open,
    })),
    tagIds: [...data.tags],
    expectedUpdatedAtUtc,
    confirmDuplicate: confirmations.confirmDuplicate,
    referenceSnapshotToken: confirmations.referenceSnapshotToken,
    ...(data.opening_hours_status ? { openingHoursStatus: data.opening_hours_status } : {}),
    openingBreaks: toOpeningBreaks(data.operating_schedule),
  };
}
