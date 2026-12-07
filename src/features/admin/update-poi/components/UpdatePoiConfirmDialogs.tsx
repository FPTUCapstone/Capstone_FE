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
          Địa điểm có thể bị trùng
        </h2>
        <p className="mt-2 text-sm text-[#53665D]">
          Một địa điểm đang hoạt động khác{existingPoiId ? ` (#${existingPoiId})` : ''} đã có cùng tên và tọa độ.
        </p>
        <p className="mt-2 text-xs text-[#5B6E69]">
          Vui lòng xác nhận nếu bạn vẫn muốn lưu các thay đổi này.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="min-h-11 rounded-xl border border-[#DCE2DD] bg-white px-4 text-xs font-semibold text-[#1C2928] transition hover:bg-[#F7F5EF] disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="min-h-11 rounded-xl bg-[#103B39] px-4 text-xs font-bold text-white transition hover:bg-[#174B4A] disabled:opacity-50"
          >
            {submitting ? 'Đang lưu...' : 'Xác nhận và lưu'}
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
          Xác nhận thay đổi ảnh hưởng đến lịch trình
        </h2>
        <p className="mt-2 text-sm text-[#53665D]">
          Địa điểm đang được sử dụng trong{' '}
          <strong className="text-[#1C2928]">{references.total}</strong> lịch trình, tuyến đường hoặc đặt chỗ đang hoạt động.
        </p>
        <p className="mt-2 text-xs text-[#5B6E69]">
          Lịch trình hiện có sẽ giữ nguyên dữ liệu; các lịch trình tạo sau sẽ sử dụng thông tin mới. Bạn có muốn tiếp tục không?
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="min-h-11 rounded-xl border border-[#DCE2DD] bg-white px-4 text-xs font-semibold text-[#1C2928] transition hover:bg-[#F7F5EF] disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="min-h-11 rounded-xl bg-[#103B39] px-4 text-xs font-bold text-white transition hover:bg-[#174B4A] disabled:opacity-50"
          >
            {submitting ? 'Đang lưu...' : 'Xác nhận thay đổi'}
          </button>
        </div>
      </div>
    </div>
  );
}
