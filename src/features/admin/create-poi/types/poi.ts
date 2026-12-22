export type PoiStatus = 'Active' | 'Inactive';
export type EnvironmentSetting = 'Indoor' | 'Outdoor' | 'Mixed';
/** Published hours, or a TripMate planning window (UC-52 batch C). */
export type OpeningHoursStatus = 'Verified' | 'Estimated';

export interface OperatingScheduleDay {
  day_of_week: number; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  day_name: string;
  open_time: string;
  close_time: string;
  is_open: boolean;
  /** Lunch break of an open day (UC-52 batch D); both empty means none. */
  break_start?: string;
  break_end?: string;
}

export interface PoiFormData {
  name: string;
  category_id: string;
  description: string;
  address: string;
  latitude: number | string;
  longitude: number | string;
  environment_setting: EnvironmentSetting;
  avg_visit_duration_minutes: number | string;
  has_shelter: boolean;
  tags: number[];
  operating_schedule: OperatingScheduleDay[];
  /** Absent means Verified. */
  opening_hours_status?: OpeningHoursStatus;
}

export interface PoiCategoryOption {
  id: string;
  name: string;
}

export type SimulatorState =
  | 'valid'
  | 'empty'
  | 'errors'
  | 'submitting'
  | 'conflict409'
  | 'success'
  | 'notFound404';

export interface ValidationErrors {
  [field: string]: string | undefined;
  name?: string;
  category_id?: string;
  description?: string;
  address?: string;
  latitude?: string;
  longitude?: string;
  avg_visit_duration_minutes?: string;
}

export interface CatalogueOption { id: number; name: string }
export interface PoiCatalogue { categories: CatalogueOption[]; tags: CatalogueOption[] }

export interface PoiOpeningHour {
  dayOfWeek: number;
  openTime: string | null;
  closeTime: string | null;
  isClosed: boolean;
}

/** The lunch break of one weekday (UC-52 batch D). */
export interface PoiOpeningBreak {
  dayOfWeek: number;
  breakStart: string;
  breakEnd: string;
}

export interface CreatePoiRequest {
  name: string;
  categoryId: number;
  latitude: number;
  longitude: number;
  address: string | null;
  description: string | null;
  indoorOutdoor: EnvironmentSetting;
  averageVisitDurationMinutes: number | null;
  hasShelter: boolean;
  openingHours: PoiOpeningHour[];
  tagIds: number[];
  confirmDuplicate: boolean;
  estimatedVisitCost?: number;
  commercialSourceUrl?: string;
  openingHoursStatus?: OpeningHoursStatus;
  openingBreaks?: PoiOpeningBreak[];
}

export interface PoiResponse extends Omit<CreatePoiRequest, 'confirmDuplicate' | 'averageVisitDurationMinutes'> {
  id: number;
  averageVisitDurationMinutes: number;
  scenicScore: number | null;
  photoRating: number | null;
  status: PoiStatus;
  createdById: number;
  createdAtUtc: string;
  updatedAtUtc: string;
}
