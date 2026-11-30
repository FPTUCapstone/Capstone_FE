import React from 'react';
import { refundNotice } from '../refundMessages';

interface EmergencyConfirmationDialogProps {
  isOpen: boolean;
  title: string;
  actionType: 'CancelBeforeDeparture' | 'EmergencyStopActive';
  affectedBookings: number;
  affectedPassengers: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export function EmergencyConfirmationDialog({
  isOpen,
  title,
  actionType,
  affectedBookings,
  affectedPassengers,
  onConfirm,
  onCancel,
}: EmergencyConfirmationDialogProps) {
  if (!isOpen) return null;

  const isStop = actionType === 'EmergencyStopActive';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-center gap-3 text-[#C8233F] border-b border-[#ECEFE9] pb-3">
          <span className="material-symbols-outlined text-3xl" aria-hidden="true">
            warning
          </span>
          <h3 id="dialog-title" className="text-base font-extrabold text-[#1C2928]">
            {title}
          </h3>
        </div>

        <div className="space-y-3 text-xs text-[#1C2928]">
          <p className={`font-semibold rounded-xl border p-3 ${isStop ? 'border-[#F5B5C0] bg-[#FDECEF] text-[#9F1239]' : 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'}`}>
            {isStop
              ? 'Lưu ý khẩn cấp: Thao tác này sẽ dừng ngay lập tức tour đang diễn ra. Mọi phiên đi tour và đơn đặt chỗ sẽ chuyển sang trạng thái Gián đoạn. Thao tác không thể hoàn tác.'
              : 'Lưu ý khẩn cấp: Thao tác này sẽ hủy lịch khởi hành và chuyển các đơn đặt chỗ sang trạng thái Đã hủy. Thao tác không thể hoàn tác.'}
          </p>

          <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEFE9] p-3 space-y-2">
            <div className="flex justify-between">
              <span className="text-[#5B6E69]">Đơn đặt chỗ ảnh hưởng:</span>
              <span className="font-bold text-[#1C2928]">{affectedBookings} đơn</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5B6E69]">Hành khách ảnh hưởng:</span>
              <span className="font-bold text-[#1C2928]">{affectedPassengers} hành khách</span>
            </div>
          </div>
          <p className="text-[11px] text-[#5B6E69]">{refundNotice(actionType)}</p>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#ECEFE9]">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-[#DCE2DD] bg-white px-4 py-2 text-xs font-semibold text-[#5B6E69] hover:text-[#1C2928] transition"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition ${
              isStop
                ? 'bg-[#C8233F] hover:opacity-95 focus:ring-2 focus:ring-[#C8233F]'
                : 'bg-[#B45309] hover:opacity-95 focus:ring-2 focus:ring-[#B45309]'
            }`}
          >
            {isStop ? 'Đồng ý dừng tour' : 'Đồng ý hủy'}
          </button>
        </div>
      </div>
    </div>
  );
}
