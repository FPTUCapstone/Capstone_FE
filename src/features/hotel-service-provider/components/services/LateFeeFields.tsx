'use client';

import { useId } from 'react';
import { VndAmountInput } from '@/components/ui/VndAmountInput';
import { formatVndDigits, formatVndInputValue, validateVndAmount } from '@/lib/vndInput';

export type LateFeeFormFields = { rate: string; grace: string; cap: string };
export type LateFeeErrors = { rate: string | null; grace: string | null; cap: string | null };

export interface LateFeeValidation {
  attributes: Record<string, number> | null;
  errors: LateFeeErrors;
  firstError: string | null;
}

const MAX_LATE_FEE = 999_999_999;
const MAX_GRACE_MINUTES = 1_440;
const LATE_FEE_INPUT_CLASS =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#1C2928] placeholder:text-[#7C8E89] focus:border-[#174B4A] focus:outline-none focus:ring-2 focus:ring-[#174B4A]/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60';

export function feeFields(attributes: Record<string, unknown> = {}): LateFeeFormFields {
  return {
    rate: formatVndInputValue(
      typeof attributes.lateFeePerHour === 'number' || typeof attributes.lateFeePerHour === 'string'
        ? attributes.lateFeePerHour
        : ''
    ),
    grace: String(attributes.lateGraceMinutes ?? '0'),
    cap: formatVndInputValue(
      typeof attributes.lateFeeCap === 'number' || typeof attributes.lateFeeCap === 'string'
        ? attributes.lateFeeCap
        : ''
    ),
  };
}

export function validateLateFeeFields(fields: LateFeeFormFields): LateFeeValidation {
  if (!fields.rate.trim()) {
    return {
      attributes: {},
      errors: { rate: null, grace: null, cap: null },
      firstError: null,
    };
  }

  const rateResult = validateVndAmount(fields.rate, {
    label: 'Phí mỗi giờ',
    required: true,
    min: 1,
    max: MAX_LATE_FEE,
  });

  const graceTrimmed = fields.grace.trim();
  const graceValue = graceTrimmed === '' ? 0 : Number(graceTrimmed);
  let graceError: string | null = null;
  if (
    graceTrimmed !== '' &&
    (!/^\d+$/.test(graceTrimmed) || !Number.isInteger(graceValue) || graceValue < 0 || graceValue > MAX_GRACE_MINUTES)
  ) {
    graceError = 'Miễn phí phải là số nguyên từ 0 đến 1.440 phút.';
  }

  const capResult = validateVndAmount(fields.cap, {
    label: 'Mức trần',
    required: false,
    min: 1,
    max: MAX_LATE_FEE,
  });
  let capError = capResult.error;
  if (
    !capError &&
    capResult.value !== null &&
    !rateResult.error &&
    rateResult.value !== null &&
    capResult.value < rateResult.value
  ) {
    capError = `Mức trần phải lớn hơn hoặc bằng phí mỗi giờ (${formatVndDigits(String(rateResult.value))} VND).`;
  }

  const errors: LateFeeErrors = {
    rate: rateResult.error,
    grace: graceError,
    cap: capError,
  };
  const firstError = errors.rate ?? errors.grace ?? errors.cap;

  if (firstError || rateResult.value === null) {
    return { attributes: null, errors, firstError };
  }

  return {
    attributes: {
      lateFeePerHour: rateResult.value,
      lateGraceMinutes: graceValue,
      ...(capResult.value !== null ? { lateFeeCap: capResult.value } : {}),
    },
    errors,
    firstError: null,
  };
}

export function feeAttributes(fields: LateFeeFormFields) {
  return validateLateFeeFields(fields).attributes;
}

export function LateFeeFields({
  fields,
  onChange,
  disabled,
  unit,
  errors,
  announceErrorField,
}: {
  fields: LateFeeFormFields;
  onChange: (next: LateFeeFormFields) => void;
  disabled: boolean;
  unit: 'phòng' | 'xe';
  errors?: LateFeeErrors;
  announceErrorField?: keyof LateFeeFormFields | null;
}) {
  const baseId = useId();
  const rateId = `${baseId}-rate`;
  const graceId = `${baseId}-grace`;
  const graceErrorId = `${graceId}-error`;
  const capId = `${baseId}-cap`;
  const rateEmpty = !fields.rate.trim();

  const resolvedErrors = errors ?? validateLateFeeFields(fields).errors;
  const firstLocalError: keyof LateFeeFormFields | null = resolvedErrors.rate
    ? 'rate'
    : resolvedErrors.grace
    ? 'grace'
    : resolvedErrors.cap
    ? 'cap'
    : null;
  const alertField = announceErrorField === undefined ? firstLocalError : announceErrorField;

  return (
    <fieldset className="space-y-2 rounded-xl border border-teal-100 bg-teal-50/50 p-4">
      <legend className="px-1 text-sm font-bold text-teal-950">Phí trả trễ mỗi {unit}</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor={rateId} className="block text-xs font-semibold text-slate-800">
            Phí mỗi giờ (VND)
          </label>
          <VndAmountInput
            id={rateId}
            wrapperClassName="mt-1"
            inputClassName={LATE_FEE_INPUT_CLASS}
            disabled={disabled}
            value={fields.rate}
            placeholder="Không tính phí"
            error={resolvedErrors.rate}
            announceError={alertField === 'rate'}
            onValueChange={(next) => onChange({ ...fields, rate: next })}
          />
        </div>
        <div>
          <label htmlFor={graceId} className="block text-xs font-semibold text-slate-800">
            Miễn phí (phút)
          </label>
          <input
            id={graceId}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            disabled={disabled || rateEmpty}
            value={fields.grace}
            placeholder="0"
            aria-invalid={resolvedErrors.grace ? true : undefined}
            aria-describedby={resolvedErrors.grace ? graceErrorId : undefined}
            onKeyDown={(event) => {
              if (
                !event.ctrlKey &&
                !event.metaKey &&
                !event.altKey &&
                event.key.length === 1 &&
                !/^\d$/.test(event.key)
              ) {
                event.preventDefault();
              }
            }}
            onChange={(event) => onChange({ ...fields, grace: event.target.value })}
            className={`mt-1 ${LATE_FEE_INPUT_CLASS} tabular-nums ${
              resolvedErrors.grace
                ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/15'
                : ''
            }`}
          />
          {resolvedErrors.grace && (
            <p
              id={graceErrorId}
              role={alertField === 'grace' ? 'alert' : undefined}
              className="mt-1 text-xs font-semibold text-[#991B1B]"
            >
              {resolvedErrors.grace}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={capId} className="block text-xs font-semibold text-slate-800">
            Mức trần (VND)
          </label>
          <VndAmountInput
            id={capId}
            wrapperClassName="mt-1"
            inputClassName={LATE_FEE_INPUT_CLASS}
            disabled={disabled || rateEmpty}
            value={fields.cap}
            placeholder="Không giới hạn"
            error={resolvedErrors.cap}
            announceError={alertField === 'cap'}
            onValueChange={(next) => onChange({ ...fields, cap: next })}
          />
        </div>
      </div>
      <p className="text-xs leading-relaxed text-slate-600">
        Sau thời gian miễn phí, mỗi giờ bắt đầu tính một lần. Xóa mức phí để tắt. Thay đổi áp dụng cho đơn mới.
      </p>
    </fieldset>
  );
}
