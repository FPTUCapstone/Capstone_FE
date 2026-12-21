'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { couponVi } from '../resources/vi';

interface DeactivateCouponDialogProps {
  open: boolean;
  action: 'deactivate' | 'activate';
  couponCode: string;
  usageCount: number;
  usageLimit: number | null;
  loading?: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
}

export function DeactivateCouponDialog({
  open,
  action,
  couponCode,
  usageCount,
  usageLimit,
  loading = false,
  onClose,
  onConfirm,
}: DeactivateCouponDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  const handleClose = useCallback(() => {
    if (!loading) onClose();
  }, [loading, onClose]);

  // Initial focus and restoration
  useLayoutEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement;
    cancelBtnRef.current?.focus();

    return () => {
      if (previouslyFocused instanceof HTMLElement) {
        previouslyFocused.focus();
      }
    };
  }, [open]);

  // Escape key and focus trap
  useEffect(() => {
    if (!open) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
        return;
      }
      if (e.key !== 'Tab') return;

      const focusable = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [handleClose, open]);

  if (!open) return null;

  const isExhausted = usageLimit !== null && usageCount >= usageLimit;
  const isDeactivating = action === 'deactivate';

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs animate-in fade-in duration-150"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) handleClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="coupon-dialog-title"
        aria-describedby="coupon-dialog-desc"
        className="w-full max-w-md rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xl"
      >
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              isDeactivating ? 'bg-rose-100 text-[#C8233F]' : 'bg-[#E5F6EF] text-[#0E7A56]'
            }`}
          >
            <span className="material-symbols-outlined text-[22px]">
              {isDeactivating ? 'pause_circle' : 'play_circle'}
            </span>
          </div>
          <div>
            <h3 id="coupon-dialog-title" className="text-base font-extrabold text-[#1C2928]">
              {isDeactivating
                ? couponVi.dialog.deactivateTitle.replace('{code}', couponCode)
                : couponVi.dialog.activateTitle.replace('{code}', couponCode)}
            </h3>
            <p id="coupon-dialog-desc" className="mt-1 text-xs leading-relaxed text-[#536560]">
              {isDeactivating ? couponVi.dialog.deactivateDesc : isExhausted ? couponVi.dialog.exhaustedActivationNotice : couponVi.dialog.activateDesc}
            </p>
          </div>
        </div>

        {isDeactivating && usageCount > 0 && (
          <p className="mt-4 rounded-xl border border-[#E5D3B3] bg-[#FDF8EE] p-3 text-xs font-semibold leading-relaxed text-[#6B4610]">
            {couponVi.dialog.deactivateNotice.replace('{count}', String(usageCount))}
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={handleClose}
            disabled={loading}
            className="rounded-xl border border-[#DCE2DD] bg-white px-4 py-2.5 text-xs font-bold text-[#1C2928] hover:bg-[#F7F5EF] transition disabled:opacity-50"
          >
            {couponVi.dialog.cancelBtn}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`rounded-xl px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition disabled:opacity-50 ${
              isDeactivating
                ? 'bg-[#C8233F] hover:bg-rose-700'
                : 'bg-[#174B4A] hover:bg-[#103B39]'
            }`}
          >
            {loading
              ? couponVi.dialog.processing
              : isDeactivating
              ? couponVi.dialog.confirmDeactivate
              : couponVi.dialog.confirmActivate}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document === 'undefined' ? null : createPortal(modalContent, document.body);
}
