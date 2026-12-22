/**
 * Helpers for the time fields, so people who do not know the HH:mm format can still fill them in
 * (QA 2026-12-21, time fields).
 */

const MAX_TIME_LENGTH = 5;

const pad2 = (value: string) => value.padStart(2, '0');

/**
 * Adds the colon while typing, but only after an hour from 00 to 23: `0800` becomes `08:00`, `130` becomes `13:0`.
 * Other digit strings are left alone (`830` stays `830`) so that {@link completeTime} can read them when the field is
 * left. A value that already has a colon is only cleaned, never reinterpreted.
 */
export function formatTimeTyping(raw: string): string {
  const cleaned = raw.replace(/[^\d:]/g, '');
  if (cleaned.includes(':')) return cleaned.slice(0, MAX_TIME_LENGTH);
  const digits = cleaned.slice(0, 4);
  if (digits.length >= 3 && Number(digits.slice(0, 2)) <= 23) {
    return `${digits.slice(0, 2)}:${digits.slice(2)}`;
  }
  return digits;
}

/**
 * Completes a short time when the traveler leaves the field: `8` → `08:00`, `830` → `08:30`, `8:30` → `08:30`.
 * A result that is not a real time is returned as typed, so the field's error message can explain it.
 */
export function completeTime(raw: string): string {
  let hour: string;
  let minute: string;
  let match: RegExpMatchArray | null;
  if ((match = raw.match(/^(\d{1,2}):(\d{2})$/))) {
    [, hour, minute] = match;
  } else if ((match = raw.match(/^(\d{1,2})$/))) {
    hour = match[1];
    minute = '00';
  } else if ((match = raw.match(/^(\d{3,4})$/))) {
    hour = match[1].slice(0, -2);
    minute = match[1].slice(-2);
  } else {
    return raw;
  }
  if (Number(hour) > 23 || Number(minute) > 59) return raw;
  return `${pad2(hour)}:${minute}`;
}
