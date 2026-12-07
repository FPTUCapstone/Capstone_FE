'use client';

import React, { useEffect, useState } from 'react';
import { formatDisplayDate } from '@/lib/displayDate';
import type {
  EmergencyTourActionResponse,
  EmergencyTourImpactResponse,
} from '../types';
import { refundResultMessage } from '../refundMessages';
import { CancelBeforeDepartureForm } from './CancelBeforeDepartureForm';
import { EmergencyImpactPanel } from './EmergencyImpactPanel';
import { EmergencyStopForm } from './EmergencyStopForm';

interface ScheduleEmergencyActionModalProps {
  tourId: number;
  tourTitle: string;
  scheduleId: number;
  departureDate: string;
  onClose: () => void;
  onCompleted: (result: EmergencyTourActionResponse) => void;
}

export function ScheduleEmergencyActionModal({
  tourId,
  tourTitle,
  scheduleId,
  departureDate,
  onClose,
  onCompleted,
}: ScheduleEmergencyActionModalProps) {
  const [selectedImpact, setSelectedImpact] = useState<EmergencyTourImpactResponse | null>(null);
  const [completedResult, setCompletedResult] = useState<EmergencyTourActionResponse | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSuccess = (result: EmergencyTourActionResponse) => {
    setCompletedResult(result);
    setSelectedImpact(null);
    onCompleted(result);
  };

  const titleId = `schedule-emergency-modal-title-${scheduleId}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-[#F7F5EF] p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-extrabold text-[#1C2928]">
              Hủy / Dừng chuyến khởi hành
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 truncate">
              {tourTitle} · Khởi hành {formatDisplayDate(departureDate)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại hủy chuyến"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
          </button>
        </div>

        <div className="mt-4">
          {completedResult ? (
            <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-xs text-emerald-950">
              <div className="flex items-start gap-2.5">
                <span className="material-symbols-outlined text-2xl text-emerald-700" aria-hidden="true">
                  check_circle
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-extrabold">
                    {completedResult.action === 'CancelBeforeDeparture'
                      ? 'Đã hủy lịch khởi hành thành công'
                      : 'Đã dừng khẩn cấp tour đang chạy'}
                  </p>
                  <p className="text-emerald-900">
                    Số đơn đặt chỗ bị ảnh hưởng: <strong>{completedResult.affectedBookingCount}</strong>.{' '}
                    {refundResultMessage(completedResult)}
                  </p>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white hover:bg-[#103B39] transition"
                >
                  Đóng
                </button>
              </div>
            </div>
          ) : selectedImpact?.action === 'CancelBeforeDeparture' ? (
            <CancelBeforeDepartureForm
              impact={selectedImpact}
              onSuccess={handleSuccess}
              onCancel={() => setSelectedImpact(null)}
            />
          ) : selectedImpact?.action === 'EmergencyStopActive' ? (
            <EmergencyStopForm
              impact={selectedImpact}
              onSuccess={handleSuccess}
              onCancel={() => setSelectedImpact(null)}
            />
          ) : (
            <EmergencyImpactPanel
              tourId={tourId}
              scheduleId={scheduleId}
              onProceed={(impact) => setSelectedImpact(impact)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
