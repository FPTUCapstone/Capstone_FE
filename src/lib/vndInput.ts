/**
 * Parsing, formatting, and validation helpers for integer Vietnamese Dong (VND) inputs.
 *
 * Accepts plain digits ("5800000"), dot/comma/space thousand grouping ("5.800.000", "5,800,000", "5 800 000"),
 * and pasted currency suffixes ("5.800.000 ₫", "5.800.000 VND"), while explicitly flagging negatives,
 * decimals ("1000000.5", "1.50"), mixed separators ("1.000,000"), and out-of-range values instead of
 * silently rewriting them into wrong numbers.
 */

export type VndParseResult =
  | { kind: 'empty' }
  | { kind: 'valid'; value: number }
  | { kind: 'negative' }
  | { kind: 'decimal' }
  | { kind: 'too_large' }
  | { kind: 'invalid' };

export interface VndValidationOptions {
  label: string;
  required?: boolean;
  min?: number;
  max: number;
}

export interface VndValidationResult {
  value: number | null;
  error: string | null;
}

const CURRENCY_SUFFIX_RE = /\s*(?:vn[dđ]|đ|₫)$/iu;
const PLAIN_DIGITS_RE = /^\d[\d\s]*$/;
const DOT_GROUPED_RE = /^\d{1,3}(?:\.\d{3})+$/;
const COMMA_GROUPED_RE = /^\d{1,3}(?:,\d{3})+$/;
const NEGATIVE_RE = /^-\s*\d[\d\s.,]*$/;
const DECIMAL_RE = /^\d+[.,]\d+$/;

function stripCurrencySuffix(raw: string): string {
  return raw.trim().replace(CURRENCY_SUFFIX_RE, '').trim();
}

function lowerFirst(text: string): string {
  return text ? text[0].toLowerCase() + text.slice(1) : text;
}

/** Formats a digit-only string with Vietnamese dot thousand separators and trims leading zeros. */
export function formatVndDigits(digits: string): string {
  if (!digits) return '';
  const clean = digits.replace(/^0+(?=\d)/, '');
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Formats a numeric or string VND value for initial display inside an input field. */
export function formatVndInputValue(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    if (Number.isInteger(value) && value >= 0) {
      return formatVndDigits(String(value));
    }
    return String(value);
  }
  const trimmed = value.trim();
  if (!trimmed) return '';
  const parsed = parseVndAmount(trimmed);
  if (parsed.kind === 'valid') {
    return formatVndDigits(String(parsed.value));
  }
  return trimmed;
}

function isLiveEditOfFormatted(previousFormatted: string, nextRaw: string): boolean {
  if (!previousFormatted.includes('.') || !/^[\d.]+$/.test(nextRaw) || nextRaw.includes('..')) {
    return false;
  }
  let prefix = 0;
  const maxCommon = Math.min(previousFormatted.length, nextRaw.length);
  while (prefix < maxCommon && previousFormatted[prefix] === nextRaw[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < maxCommon - prefix &&
    previousFormatted[previousFormatted.length - 1 - suffix] === nextRaw[nextRaw.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const inserted = nextRaw.slice(prefix, nextRaw.length - suffix);
  return !inserted.includes('.');
}

/**
 * Normalizes a VND input value as the user types or pastes.
 * Formats valid integer inputs with dot thousand separators while preserving malformed text
 * (negatives, decimals, mixed separators, letters) so inline validation can report an exact error.
 */
export function normalizeVndInput(raw: string, previousFormatted?: string): string {
  if (raw.trim() === '') return '';
  const core = stripCurrencySuffix(raw);
  if (PLAIN_DIGITS_RE.test(core) || DOT_GROUPED_RE.test(core) || COMMA_GROUPED_RE.test(core)) {
    const digits = core.replace(/[\s.,]/g, '');
    return formatVndDigits(digits);
  }
  if (previousFormatted && isLiveEditOfFormatted(previousFormatted, raw)) {
    const digits = raw.replace(/\./g, '');
    return formatVndDigits(digits);
  }
  return raw;
}

/** Parses a VND input string strictly into a classified result without silent truncation. */
export function parseVndAmount(raw: string): VndParseResult {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'empty' };

  const core = stripCurrencySuffix(trimmed);
  if (!core) return { kind: 'invalid' };

  if (NEGATIVE_RE.test(core)) return { kind: 'negative' };

  if (PLAIN_DIGITS_RE.test(core) || DOT_GROUPED_RE.test(core) || COMMA_GROUPED_RE.test(core)) {
    const digits = core.replace(/[\s.,]/g, '').replace(/^0+(?=\d)/, '');
    if (digits.length > 15) return { kind: 'too_large' };
    const value = Number(digits);
    if (!Number.isSafeInteger(value)) return { kind: 'too_large' };
    return { kind: 'valid', value };
  }

  if (DECIMAL_RE.test(core)) return { kind: 'decimal' };

  return { kind: 'invalid' };
}

/** Validates a VND input string against required, integer, min, and max constraints. */
export function validateVndAmount(raw: string, options: VndValidationOptions): VndValidationResult {
  const { label, required = false, min = 0, max } = options;
  const parsed = parseVndAmount(raw);

  switch (parsed.kind) {
    case 'empty':
      return required
        ? { value: null, error: `Vui lòng nhập ${lowerFirst(label)}.` }
        : { value: null, error: null };
    case 'negative':
      return { value: null, error: `${label} không được là số âm.` };
    case 'decimal':
      return { value: null, error: `${label} phải là số nguyên VND, không nhập phần thập phân.` };
    case 'invalid':
      return {
        value: null,
        error: `${label} không hợp lệ. Vui lòng nhập số nguyên VND (ví dụ: 1.500.000).`,
      };
    case 'too_large':
      return { value: null, error: `${label} tối đa là ${formatVndDigits(String(max))} VND.` };
    case 'valid': {
      if (parsed.value < min) {
        return {
          value: null,
          error:
            min === 1
              ? `${label} phải lớn hơn 0 VND.`
              : `${label} tối thiểu là ${formatVndDigits(String(min))} VND.`,
        };
      }
      if (parsed.value > max) {
        return { value: null, error: `${label} tối đa là ${formatVndDigits(String(max))} VND.` };
      }
      return { value: parsed.value, error: null };
    }
  }
}
