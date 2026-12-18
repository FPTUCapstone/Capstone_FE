'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';

export interface TripMateSelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface TripMateSelectProps<T extends string = string> {
  options: ReadonlyArray<TripMateSelectOption<T>>;
  value: T;
  onChange: (value: T) => void;
  id?: string;
  ariaLabel?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  prefixLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  variant?: 'surface' | 'cream' | 'ghost';
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  className?: string;
  buttonClassName?: string;
}

export function TripMateSelect<T extends string = string>({
  options,
  value,
  onChange,
  id,
  ariaLabel,
  ariaInvalid,
  ariaDescribedBy,
  prefixLabel,
  placeholder = 'Chọn tùy chọn',
  disabled = false,
  variant = 'surface',
  size = 'md',
  align = 'left',
  className = '',
  buttonClassName = '',
}: TripMateSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [dropdownPosition, setDropdownPosition] = useState<'bottom' | 'top'>('bottom');

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLUListElement>(null);

  const uniqueId = useId();
  const listboxId = `tm-select-listbox-${uniqueId}`;
  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const checkPosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const neededSpace = 240;
    setDropdownPosition(spaceBelow < neededSpace && rect.top > neededSpace ? 'top' : 'bottom');
  }, []);

  const openDropdown = useCallback(() => {
    if (disabled) return;
    checkPosition();
    const idx = options.findIndex((opt) => opt.value === value && !opt.disabled);
    const fallbackIdx = options.findIndex((opt) => !opt.disabled);
    setHighlightedIndex(idx >= 0 ? idx : fallbackIdx);
    setIsOpen(true);
  }, [checkPosition, disabled, options, value]);

  useEffect(() => {
    if (isOpen && highlightedIndex >= 0 && listboxRef.current) {
      const activeEl = listboxRef.current.children[highlightedIndex] as HTMLElement | undefined;
      if (activeEl && typeof activeEl.scrollIntoView === 'function') {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [isOpen, highlightedIndex]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    switch (event.key) {
      case 'Enter':
      case ' ': {
        event.preventDefault();
        if (isOpen) {
          const target = options[highlightedIndex];
          if (target && !target.disabled) {
            onChange(target.value);
            setIsOpen(false);
            triggerRef.current?.focus();
          }
        } else {
          openDropdown();
        }
        break;
      }
      case 'ArrowDown': {
        event.preventDefault();
        if (!isOpen) {
          openDropdown();
        } else {
          setHighlightedIndex((prev) => {
            let next = prev + 1;
            while (next < options.length && options[next].disabled) next += 1;
            return next < options.length ? next : prev;
          });
        }
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        if (!isOpen) {
          openDropdown();
        } else {
          setHighlightedIndex((prev) => {
            let next = prev - 1;
            while (next >= 0 && options[next].disabled) next -= 1;
            return next >= 0 ? next : prev;
          });
        }
        break;
      }
      case 'Home': {
        if (isOpen) {
          event.preventDefault();
          const first = options.findIndex((opt) => !opt.disabled);
          if (first >= 0) setHighlightedIndex(first);
        }
        break;
      }
      case 'End': {
        if (isOpen) {
          event.preventDefault();
          for (let i = options.length - 1; i >= 0; i -= 1) {
            if (!options[i].disabled) {
              setHighlightedIndex(i);
              break;
            }
          }
        }
        break;
      }
      case 'Escape': {
        if (isOpen) {
          event.preventDefault();
          setIsOpen(false);
          triggerRef.current?.focus();
        }
        break;
      }
      case 'Tab': {
        if (isOpen) setIsOpen(false);
        break;
      }
    }
  };

  const highlightedOptionId =
    isOpen && highlightedIndex >= 0 ? `tm-opt-${uniqueId}-${highlightedIndex}` : undefined;

  const sizeClass =
    size === 'sm'
      ? 'h-9 px-3 text-xs'
      : 'h-10 px-3 text-xs sm:text-[13px]';

  const variantClass =
    variant === 'ghost'
      ? isOpen
        ? 'rounded-full border border-transparent bg-[#E8F0EA]/70 text-[#103B39]'
        : 'rounded-full border border-transparent bg-transparent text-[#103B39] hover:bg-[#E8F0EA]/60'
      : variant === 'cream'
        ? isOpen
          ? 'rounded-xl border border-[#174B4A] bg-[#F7F5EF] ring-2 ring-[#174B4A]/15 shadow-xs'
          : 'rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] hover:border-[#174B4A]/60 focus-visible:border-[#174B4A] focus-visible:ring-2 focus-visible:ring-[#174B4A]/15'
        : isOpen
          ? 'rounded-xl border border-[#174B4A] bg-white ring-2 ring-[#174B4A]/15 shadow-xs'
          : 'rounded-xl border border-[#DCE2DD] bg-white hover:border-[#174B4A]/60 focus-visible:border-[#174B4A] focus-visible:ring-2 focus-visible:ring-[#174B4A]/15';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={id}
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-activedescendant={highlightedOptionId}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        disabled={disabled}
        onClick={() => (isOpen ? setIsOpen(false) : openDropdown())}
        onKeyDown={handleKeyDown}
        className={`flex w-full items-center justify-between gap-2 transition-all duration-150 focus:outline-none ${sizeClass} ${variantClass} ${
          disabled
            ? 'cursor-not-allowed border-[#E2E8F0] bg-[#F8FAFC] text-[#94A3B8] shadow-none'
            : 'cursor-pointer text-[#1C2928]'
        } ${buttonClassName}`}
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          {prefixLabel ? (
            <span className="shrink-0 font-semibold text-[#5B6E69]">{prefixLabel}</span>
          ) : null}
          <span className={selectedOption ? 'truncate font-bold text-[#103B39]' : 'truncate text-[#7B8B86]'}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-[#174B4A]' : 'text-[#5B6E69]'
          }`}
        >
          <path d="m6 8 4 4 4-4" />
        </svg>
      </button>

      {isOpen ? (
        <ul
          ref={listboxRef}
          id={listboxId}
          role="listbox"
          tabIndex={-1}
          aria-label={ariaLabel ?? placeholder}
          className={`absolute z-50 min-w-full w-max max-w-[min(18rem,calc(100vw-2rem))] max-h-64 overflow-y-auto rounded-xl border border-[#DCE2DD] bg-white py-1 text-xs text-[#1C2928] shadow-[0_12px_32px_rgba(16,59,57,.14)] focus:outline-none ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${dropdownPosition === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'}`}
        >
          {options.length === 0 ? (
            <li className="px-3 py-2 text-xs italic text-[#7B8B86]" role="none">
              Không có tùy chọn khả dụng
            </li>
          ) : (
            options.map((option, index) => {
              const isSelected = option.value === value;
              const isHighlighted = index === highlightedIndex;
              return (
                <li
                  key={option.value}
                  id={`tm-opt-${uniqueId}-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={option.disabled}
                  onClick={() => {
                    if (option.disabled) return;
                    onChange(option.value);
                    setIsOpen(false);
                    triggerRef.current?.focus();
                  }}
                  onMouseEnter={() => {
                    if (!option.disabled) setHighlightedIndex(index);
                  }}
                  className={`flex min-h-10 items-center justify-between gap-3 px-3 py-2 text-xs transition-colors select-none sm:min-h-8 ${
                    option.disabled
                      ? 'cursor-not-allowed opacity-40'
                      : isHighlighted
                        ? 'cursor-pointer bg-[#E8F7F4] text-[#174B4A]'
                        : isSelected
                          ? 'cursor-pointer bg-[#E8F0EA]/75 font-semibold text-[#103B39]'
                          : 'cursor-pointer text-[#1C2928] hover:bg-[#F7F5EF]'
                  }`}
                >
                  <span className="truncate">{option.label}</span>
                  {isSelected ? (
                    <svg
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-[#006B5F]"
                    >
                      <path d="m4.5 10.5 3.5 3.5 7.5-8" />
                    </svg>
                  ) : null}
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
