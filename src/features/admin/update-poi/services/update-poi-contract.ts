import type { PoiFormData, ValidationErrors } from '@/features/admin/create-poi/types/poi';
import { validatePoiForm } from '@/features/admin/create-poi/services/poi-contract';
import type { AdminPoiDetail, UpdatePoiConfirmations, UpdatePoiRequest } from '../types/update-poi';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const timeOnly = (value: string) => (value.length === 5 ? `${value}:00` : value);
// Browser <input type="time"> shows HH:mm; keep seconds only when they carry information.
const toInputTime = (value: string | null) => (value ? (value.endsWith(':00') && value.length === 8 ? value.slice(0, 5) : value) : '');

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
      day_name: DAY_NAMES[hour.dayOfWeek] ?? `Day ${hour.dayOfWeek}`,
      is_open: !hour.isClosed,
      open_time: toInputTime(hour.openTime),
      close_time: toInputTime(hour.closeTime),
    })),
  };
}

/** Create allows a blank duration (BE defaults it); Update is a full replace, so it is required. */
export function validateUpdateForm(data: PoiFormData): ValidationErrors {
  const errors = validatePoiForm(data);
  if (!data.name.trim()) {
    errors.name = 'This field is required.';
  }
  if (!String(data.category_id).trim()) {
    errors.category_id = 'This field is required.';
  }
  if (String(data.avg_visit_duration_minutes).trim() === '') {
    errors.avg_visit_duration_minutes = 'This field is required.';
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
  expectedupdatedatutc: 'expectedUpdatedAtUtc',
};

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
    mapped[target] = [mapped[target], ...messages].filter(Boolean).join(' ');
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
  };
}
