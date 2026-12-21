import type { TourDepartureSchedule } from '../types/tourLifecycle';

export const DEFAULT_DEPARTURE_TIME = '08:00';
export const DEFAULT_RETURN_TIME = '17:30';
const BOOKING_CUTOFF_MS = 72 * 60 * 60 * 1000;

/** Tour form dates and times are entered in Vietnam (UTC+07:00). */
export function toVietnamInstant(date: string, time: string): string | null {
  const instant = Date.parse(`${date}T${time.trim()}:00+07:00`);
  return Number.isFinite(instant) ? new Date(instant).toISOString() : null;
}

export function timeOnly(value: string, timeZoneId = 'Asia/Ho_Chi_Minh'): string | undefined {
  if (!value || !value.includes('T')) return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return undefined;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timeZoneId || 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(parsed);
    const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
    const hour = pick('hour');
    const minute = pick('minute');
    return hour && minute ? `${hour}:${minute}` : undefined;
  } catch {
    return undefined;
  }
}

export function dateOnly(value: string, timeZoneId = 'Asia/Ho_Chi_Minh'): string {
  if (!value) return '';
  if (!value.includes('T')) return value.slice(0, 10);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value.slice(0, 10);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZoneId || 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(parsed);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
    const y = part('year');
    const m = part('month');
    const d = part('day');
    return y && m && d ? `${y}-${m}-${d}` : value.slice(0, 10);
  } catch {
    return value.slice(0, 10);
  }
}

export function resolveScheduleTiming(
  schedule: TourDepartureSchedule,
  timeZoneId = 'Asia/Ho_Chi_Minh',
) {
  const terms = schedule.serverTerms;
  const startUnchanged = terms !== undefined &&
    dateOnly(terms.startAtUtc, timeZoneId) === schedule.departureDate &&
    (schedule.departureTime === undefined || schedule.departureTime === timeOnly(terms.startAtUtc, timeZoneId));
  const endUnchanged = terms !== undefined &&
    dateOnly(terms.endAtUtc, timeZoneId) === schedule.returnDate &&
    (schedule.returnTime === undefined || schedule.returnTime === timeOnly(terms.endAtUtc, timeZoneId));
  const startAtUtc = startUnchanged ? terms.startAtUtc
    : toVietnamInstant(schedule.departureDate, schedule.departureTime || DEFAULT_DEPARTURE_TIME);
  const endAtUtc = endUnchanged ? terms.endAtUtc
    : toVietnamInstant(schedule.returnDate, schedule.returnTime || DEFAULT_RETURN_TIME);
  const startMs = Date.parse(startAtUtc ?? '');
  const cutoffAtUtc = Number.isFinite(startMs) ? new Date(startMs - BOOKING_CUTOFF_MS).toISOString() : null;
  const serverDeadline = terms?.registrationDeadlineAtUtc ?? null;
  const serverDeadlineDate = serverDeadline ? dateOnly(serverDeadline, timeZoneId) : '';
  const serverDeadlineTime = serverDeadline ? timeOnly(serverDeadline, timeZoneId) : undefined;
  const deadlineUntouched = terms !== undefined &&
    (schedule.registrationDeadlineDate === undefined || schedule.registrationDeadlineDate === serverDeadlineDate) &&
    (schedule.registrationDeadlineTime === undefined || schedule.registrationDeadlineTime === serverDeadlineTime);
  const savedAutomaticDeadline = terms !== undefined &&
    (!serverDeadline || Date.parse(serverDeadline) === Date.parse(terms.startAtUtc) - BOOKING_CUTOFF_MS);
  const automaticDeadline = (deadlineUntouched && savedAutomaticDeadline) ||
    (!deadlineUntouched && !schedule.registrationDeadlineDate);
  const deadlineAtUtc = automaticDeadline ? cutoffAtUtc
    : deadlineUntouched ? serverDeadline
    : toVietnamInstant(schedule.registrationDeadlineDate ?? '', schedule.registrationDeadlineTime || '00:00');
  const deadlineTooLate = Boolean(deadlineAtUtc && cutoffAtUtc && Date.parse(deadlineAtUtc) > Date.parse(cutoffAtUtc));
  const effectiveDeadlineAtUtc = deadlineTooLate ? cutoffAtUtc : deadlineAtUtc;
  // Keep exact legacy values when only other fields changed.
  const preserveDeadline = deadlineUntouched && startUnchanged;
  const registrationDeadlineAtUtc = preserveDeadline ? serverDeadline : deadlineAtUtc;
  return {
    startAtUtc,
    endAtUtc,
    cutoffAtUtc,
    deadlineAtUtc,
    effectiveDeadlineAtUtc,
    automaticDeadline,
    deadlineTooLate,
    preserveDeadline,
    registrationDeadlineAtUtc,
  };
}

export function registrationDeadlineForRequest(timing: ReturnType<typeof resolveScheduleTiming>): string | null {
  // The server requires explicit deadlines to be in the future. A schedule
  // whose automatic cutoff has elapsed still closes through the server's
  // 72-hour rule without an explicit deadline.
  if (!timing.preserveDeadline && timing.automaticDeadline && timing.deadlineAtUtc &&
      Date.parse(timing.deadlineAtUtc) <= Date.now()) {
    return null;
  }
  return timing.registrationDeadlineAtUtc;
}

export function formatVietnamInstant(instant: string | null): string {
  if (!instant) return '—';
  const date = dateOnly(instant).split('-').reverse().join('/');
  // Retain seconds in legacy deadlines, which may have been saved with
  // finer precision than the form supports.
  const seconds = new Date(instant).getUTCSeconds();
  const time = timeOnly(instant) + (seconds ? `:${String(seconds).padStart(2, '0')}` : '');
  return `${date} ${time} (UTC+7)`;
}
