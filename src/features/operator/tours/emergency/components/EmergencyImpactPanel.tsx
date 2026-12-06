'use client';

import { errorText } from '@/lib/vietnameseText';
import React, { useState, useEffect, useCallback } from 'react';
import type { EmergencyTourImpactResponse } from '../types';
import { getEmergencyImpact } from '../operatorEmergencyApi';
import { refundNotice } from '../refundMessages';
import { departureStatusLabel } from '../departureStatusLabel';

interface EmergencyImpactPanelProps {
  tourId: number;
  scheduleId: number;
  onProceed: (impact: EmergencyTourImpactResponse) => void;
  className?: string;
}

export function EmergencyImpactPanel({
  tourId,
  scheduleId,
  onProceed,
  className = '',
}: EmergencyImpactPanelProps) {
  const [impact, setImpact] = useState<EmergencyTourImpactResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadImpact = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getEmergencyImpact(tourId, scheduleId);
      setImpact(data);
    } catch (err: unknown) {
      const msg = errorText(err, 'Không thể tính toán tác động vận hành');
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [tourId, scheduleId]);

  useEffect(() => {
    let isMounted = true;
    getEmergencyImpact(tourId, scheduleId)
      .then((data) => {
        if (isMounted) {
          setImpact(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (isMounted) {
          const msg = errorText(err, 'Không thể tính toán tác động vận hành');
          setError(msg);
          setLoading(false);
        }
      });
    return () => {
      isMounted = false;
    };
  }, [tourId, scheduleId]);

  if (loading) {
    return (
      <div className={`space-y-2 rounded-2xl border border-[#DCE2DD] bg-white p-6 text-center text-[#5B6E69] shadow-xs ${className}`}>
        <span className="material-symbols-outlined animate-spin text-3xl text-[#174B4A]" aria-hidden="true">
          progress_activity
        </span>
        <p className="text-xs font-semibold">Đang tính toán tác động vận hành từ máy chủ...</p>
      </div>
    );
  }

  if (error || !impact) {
    return (
      <div className={`space-y-3 rounded-2xl border border-[#F5B5C0] bg-[#FDECEF] p-5 text-center shadow-xs ${className}`}>
        <span className="material-symbols-outlined text-3xl text-[#C8233F]" aria-hidden="true">
          report
        </span>
        <p className="text-xs font-bold text-[#9F1239]">
          {error || 'Lỗi khi tải thông tin tác động.'}
        </p>
        <button
          type="button"
          onClick={loadImpact}
          className="inline-flex items-center gap-1 rounded-xl bg-[#C8233F] px-3.5 py-2 text-xs font-bold text-white transition hover:opacity-95"
        >
          Thử lại
        </button>
      </div>
    );
  }

  const isCancel = impact.action === 'CancelBeforeDeparture';
  const isStop = impact.action === 'EmergencyStopActive';
  const hasNoAction = !isCancel && !isStop;
  const isBlockedByUnverified = impact.hasUnverifiedSessions;
  const refundNoticeText = refundNotice(impact.action);

  return (
    <div className={`space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-4 text-xs shadow-xs ${className}`}>
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-bold uppercase tracking-wider text-[#5B6E69]">Xem trước tác động</span>
        <button
          type="button"
          onClick={loadImpact}
          className="inline-flex items-center gap-1 font-bold text-[#174B4A] hover:underline"
          title="Tính lại tác động trước khi ra quyết định"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
            refresh
          </span>
          <span>Làm mới tác động</span>
        </button>
      </div>

      {/* Unverified Sessions Alert Banner (Fail-Closed) */}
      {impact.hasUnverifiedSessions && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#F5B5C0] bg-[#FDECEF] p-3 text-[#9F1239]">
          <span className="material-symbols-outlined shrink-0 text-xl text-[#C8233F]" aria-hidden="true">
            dangerous
          </span>
          <div>
            <p className="font-bold">Không thể thực hiện hủy hoặc dừng tour</p>
            <p className="mt-0.5 text-[11px] leading-relaxed">
              Có phiên đi tour chưa đồng bộ trạng thái hoặc kết nối ngoại tuyến. Hệ thống khóa các thao tác khẩn cấp để đảm bảo an toàn hành khách.
            </p>
          </div>
        </div>
      )}

      {/* Dark Coastal Anchor Summary Card */}
      <div className="space-y-3 rounded-2xl bg-[#103B39] p-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-white/65">
            LỊCH #{scheduleId}
          </span>
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold">
            {departureStatusLabel(impact.scheduleStatus)}
          </span>
        </div>

        <div>
          <div className="text-base font-extrabold leading-snug">
            {isCancel
              ? 'Hủy trước khởi hành'
              : isStop
                ? 'Dừng khẩn cấp tour đang chạy'
                : 'Không có hành động phù hợp'}
          </div>
          <div className="mt-1 text-[11px] text-white/75">
            {`Tổng tác động ${impact.paidBookingCount + impact.unpaidBookingCount} đơn đặt chỗ · ${impact.totalPassengerCount} hành khách`}
          </div>
        </div>

        <div className="border-t border-white/15 pt-2 text-[11px] font-semibold text-[#A7E3CA]">
          <span>Dữ liệu kiểm tra trực tiếp từ máy chủ</span>
        </div>
      </div>

      {/* Commercial Metrics List */}
      <div className="divide-y divide-[#ECEFE9] border-b border-[#ECEFE9] pb-1">
        <div className="flex items-center justify-between py-2">
          <span className="text-[#5B6E69]">Đơn đã thanh toán:</span>
          <span className="font-bold text-[#1C2928]">{impact.paidBookingCount}</span>
        </div>
        <div className="flex items-center justify-between py-2">
          <span className="text-[#5B6E69]">Đơn chưa thanh toán:</span>
          <span className="font-bold text-[#1C2928]">{impact.unpaidBookingCount}</span>
        </div>
        <div className="flex items-center justify-between py-2">
          <span className="text-[#5B6E69]">Hành khách ảnh hưởng:</span>
          <span className="font-bold text-[#1C2928]">{impact.totalPassengerCount}</span>
        </div>
        <div className="flex items-center justify-between py-2">
          <span className="text-[#5B6E69]">Phiên tour đang chạy:</span>
          <span className="font-bold text-[#1C2928]">{impact.activeSessionCount}</span>
        </div>
        <div className="flex items-center justify-between py-2">
          <span className="text-[#5B6E69]">Vé chưa dùng:</span>
          <span className="font-bold text-[#1C2928]">{impact.unusedTicketCount} vé</span>
        </div>
      </div>

      {refundNoticeText && <p className="text-[11px] leading-relaxed text-[#5B6E69]">{refundNoticeText}</p>}

      <div className="pt-1">
        {isCancel && (
          <button
            type="button"
            disabled={isBlockedByUnverified}
            onClick={() => onProceed(impact)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#B45309] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95 focus:outline-hidden focus:ring-2 focus:ring-[#B45309] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              cancel
            </span>
            Tiến hành hủy trước khởi hành
          </button>
        )}

        {isStop && (
          <button
            type="button"
            disabled={isBlockedByUnverified}
            onClick={() => onProceed(impact)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#C8233F] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95 focus:outline-hidden focus:ring-2 focus:ring-[#C8233F] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              stop_circle
            </span>
            Tiến hành dừng khẩn cấp
          </button>
        )}

        {hasNoAction && (
          <button
            type="button"
            disabled
            className="inline-flex w-full cursor-not-allowed items-center justify-center gap-1 rounded-xl bg-[#F1F3F2] px-4 py-2 text-xs font-bold text-[#5B6E69]"
          >
            Không có hành động khẩn cấp khả dụng
          </button>
        )}
      </div>
    </div>
  );
}
