'use client';

import { useEffect } from 'react';
import type { ReferenceMismatchInfo } from '../services/update-poi-api';

interface DuplicatePoiConfirmDialogProps {
  existingPoiId?: number;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DuplicatePoiConfirmDialog({
  existingPoiId,
  submitting,
  onCancel,
  onConfirm,
}: DuplicatePoiConfirmDialogProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel, submitting]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-poi-duplicate-title"
        className="w-full max-w-md rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xl"
      >
        <h2 id="update-poi-duplicate-title" className="text-base font-bold text-[#1C2928]">
          Possible Duplicate Point of Interest
        </h2>
        <p className="mt-2 text-sm text-[#53665D]">
          Another active point of interest{existingPoiId ? ` (#${existingPoiId})` : ''} already has the same name and coordinates.
        </p>
        <p className="mt-2 text-xs text-[#5B6E69]">
          Confirm if you want to save these changes anyway.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="min-h-11 rounded-xl border border-[#DCE2DD] bg-white px-4 text-xs font-semibold text-[#1C2928] transition hover:bg-[#F7F5EF] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="min-h-11 rounded-xl bg-[#103B39] px-4 text-xs font-bold text-white transition hover:bg-[#174B4A] disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Confirm and Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ReferenceImpactConfirmDialogProps {
  references: ReferenceMismatchInfo;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * MSG194 confirmation dialog.
 * Displays the sum of BE's three active reference counts as a single Reference_Count (pending PM confirmation).
 */
export function ReferenceImpactConfirmDialog({
  references,
  submitting,
  onCancel,
  onConfirm,
}: ReferenceImpactConfirmDialogProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel, submitting]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-poi-msg194-title"
        className="w-full max-w-md rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xl"
      >
        <h2 id="update-poi-msg194-title" className="text-base font-bold text-[#1C2928]">
          Confirm Planning-Affecting Changes (MSG194)
        </h2>
        <p className="mt-2 text-sm text-[#53665D]">
          This point of interest is currently referenced by{' '}
          <strong className="text-[#1C2928]">{references.total}</strong> active itineraries, routes, or bookings.
        </p>
        <p className="mt-2 text-xs text-[#5B6E69]">
          Existing itineraries will keep their current snapshot, while future planning will use the updated data. Do you want to continue?
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="min-h-11 rounded-xl border border-[#DCE2DD] bg-white px-4 text-xs font-semibold text-[#1C2928] transition hover:bg-[#F7F5EF] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="min-h-11 rounded-xl bg-[#103B39] px-4 text-xs font-bold text-white transition hover:bg-[#174B4A] disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Confirm Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}
