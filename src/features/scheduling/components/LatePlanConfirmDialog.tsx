'use client';

import { formatTripDurationVi, type TransportMode } from '../types/schedulingTypes';
import type { VeryLatePlan } from '../utils/travelFeasibility';

/** Asks before creating a plan that would be back clearly after the chosen end time. */
export function LatePlanConfirmDialog({
  plan,
  endTime,
  dropOptions,
  transportMode,
  onCreateAnyway,
  onDrop,
  onSwitchToMotorbike,
  onClose,
}: {
  plan: VeryLatePlan;
  endTime: string;
  /** Each way the server suggests to leave places out, with their names; one without a name is not offered. */
  dropOptions: ReadonlyArray<{ ids: readonly number[]; names: readonly string[] }>;
  transportMode: TransportMode;
  onCreateAnyway: () => void;
  onDrop: (dropIds: ReadonlySet<number>) => void;
  onSwitchToMotorbike: () => void;
  onClose: () => void;
}) {
  const secondary =
    'w-full rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-3.5 py-2.5 text-[13px] font-semibold text-[#1C2928] transition hover:border-[#174B4A] hover:bg-[#E8F0EA]';
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="late-plan-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xl">
        <h2 id="late-plan-dialog-title" className="text-[15.5px] font-bold leading-snug text-[#1C2928]">
          {plan.lateMinutes === null
            ? 'Các điểm đã chọn không đi hết được trong ngày'
            : `Lịch này sẽ về trễ khoảng ${formatTripDurationVi(plan.lateMinutes)}`}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#5B6E69]">
          {plan.lateMinutes === null
            ? 'Kể cả đi tới nửa đêm vẫn không đủ giờ, nên lịch sẽ phải bỏ bớt điểm và về trễ.'
            : `Các điểm đã chọn cần nhiều thời gian hơn giờ kết thúc ${endTime} của bạn.`}{' '}
          Bạn muốn làm gì?
        </p>
        <div className="mt-4 space-y-2">
          {dropOptions
            .filter((option) => option.names.length > 0)
            .map((option) => (
              <button
                key={option.ids.join(',')}
                type="button"
                onClick={() => onDrop(new Set(option.ids))}
                className="w-full rounded-xl bg-[#174B4A] px-3.5 py-2.5 text-[13px] font-bold text-white transition hover:bg-[#103B39]"
              >
                Bỏ bớt {option.names.join(', ')} &amp; tạo lịch
              </button>
            ))}
          {transportMode === 'Walking' && (
            <button type="button" onClick={onSwitchToMotorbike} className={secondary}>
              Đổi sang xe máy &amp; tạo lịch
            </button>
          )}
          <button type="button" onClick={onCreateAnyway} className={secondary}>
            Vẫn tạo lịch
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl px-4 py-2 text-xs font-semibold text-[#5B6E69] transition hover:bg-[#F7F5EF] hover:text-[#1C2928]"
          >
            Tự chỉnh sửa trên form
          </button>
        </div>
      </div>
    </div>
  );
}
