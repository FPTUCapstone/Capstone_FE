'use client';

import {
  useId,
  useLayoutEffect,
  useRef,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { normalizeVndInput } from '@/lib/vndInput';

export interface VndAmountInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'inputMode'> {
  value: string;
  onValueChange: (nextValue: string) => void;
  error?: string | null;
  announceError?: boolean;
  helperText?: ReactNode;
  currencyLabel?: string;
  inputClassName?: string;
  errorClassName?: string;
  wrapperClassName?: string;
}

const DEFAULT_INPUT_CLASS =
  'block w-full rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2.5 text-sm text-[#1C2928] placeholder:text-[#7C8E89] focus:border-[#174B4A] focus:outline-none focus:ring-2 focus:ring-[#174B4A]/10 disabled:cursor-not-allowed disabled:bg-[#F5F7F6] disabled:opacity-60';

const ERROR_BORDER_CLASS =
  'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/15';

function countDigits(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] >= '0' && text[i] <= '9') count += 1;
  }
  return count;
}

/**
 * Reusable VND integer input that formats thousand separators live (e.g. "5.800.000"),
 * preserves caret position during edits, avoids native <input type="number"> pitfalls
 * (dropped dots, accidental mouse-wheel changes, step blocking), and exposes accessible inline errors.
 */
export function VndAmountInput({
  id,
  value,
  onValueChange,
  error,
  announceError = true,
  helperText,
  currencyLabel = '₫',
  inputClassName = DEFAULT_INPUT_CLASS,
  errorClassName = 'mt-1 text-xs font-semibold text-[#991B1B]',
  wrapperClassName = 'mt-1.5',
  onKeyDown,
  'aria-describedby': ariaDescribedBy,
  ...rest
}: VndAmountInputProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const errorId = `${fieldId}-error`;
  const helperId = `${fieldId}-helper`;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingDigitsBeforeCaret = useRef<number | null>(null);

  useLayoutEffect(() => {
    const targetDigits = pendingDigitsBeforeCaret.current;
    pendingDigitsBeforeCaret.current = null;
    if (targetDigits === null) return;
    const node = inputRef.current;
    if (!node || document.activeElement !== node) return;

    let pos = 0;
    let seen = 0;
    while (pos < value.length && seen < targetDigits) {
      if (value[pos] >= '0' && value[pos] <= '9') seen += 1;
      pos += 1;
    }
    node.setSelectionRange(pos, pos);
  }, [value]);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value;
    const selectionStart = event.target.selectionStart;
    const next = normalizeVndInput(raw, value);
    if (selectionStart !== null && next !== raw) {
      pendingDigitsBeforeCaret.current = countDigits(raw.slice(0, selectionStart));
    }
    onValueChange(next);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;

    const node = inputRef.current;
    const start = node?.selectionStart ?? null;
    const end = node?.selectionEnd ?? null;

    if (
      event.key === 'Backspace' &&
      start !== null &&
      end !== null &&
      start === end &&
      start >= 2 &&
      value[start - 1] === '.' &&
      /^[\d.]+$/.test(value)
    ) {
      event.preventDefault();
      const rawNext = value.slice(0, start - 2) + value.slice(start - 1);
      pendingDigitsBeforeCaret.current = countDigits(value.slice(0, start - 2));
      onValueChange(normalizeVndInput(rawNext, value));
      return;
    }

    if (
      event.key === 'Delete' &&
      start !== null &&
      end !== null &&
      start === end &&
      start + 1 < value.length &&
      value[start] === '.' &&
      /^[\d.]+$/.test(value)
    ) {
      event.preventDefault();
      const rawNext = value.slice(0, start) + value.slice(start + 2);
      pendingDigitsBeforeCaret.current = countDigits(value.slice(0, start));
      onValueChange(normalizeVndInput(rawNext, value));
      return;
    }

    if (
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      event.key.length === 1 &&
      !/^\d$/.test(event.key)
    ) {
      event.preventDefault();
    }
  }

  const describedByIds = [
    ariaDescribedBy,
    error ? errorId : null,
    helperText ? helperId : null,
  ].filter(Boolean);

  return (
    <div>
      <div className={`relative ${wrapperClassName}`}>
        <input
          {...rest}
          ref={inputRef}
          id={fieldId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedByIds.length ? describedByIds.join(' ') : undefined}
          className={`${inputClassName} tabular-nums ${currencyLabel ? 'pr-9' : ''} ${
            error ? ERROR_BORDER_CLASS : ''
          }`}
        />
        {currencyLabel && (
          <span
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-y-0 right-3 flex items-center text-xs font-bold text-[#5B6E69]"
          >
            {currencyLabel}
          </span>
        )}
      </div>
      {error && (
        <p id={errorId} role={announceError ? 'alert' : undefined} className={errorClassName}>
          {error}
        </p>
      )}
      {helperText && (
        <div id={helperId} className="mt-1">
          {helperText}
        </div>
      )}
    </div>
  );
}
