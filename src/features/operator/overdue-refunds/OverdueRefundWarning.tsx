'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { ROUTES } from '@/lib/routes';

import { getOverdueRefundSummary, type OverdueRefundSummary } from './overdueRefundService';

/**
 * TM-246: warns a Tour Operator about refund transfers not reported within 72 hours. Any overdue
 * transfer suspends new bookings (BR-216); reaching the threshold locks the account (BR-217).
 * Hidden while loading, when nothing needs attention, and when loading fails, so it never blocks
 * the dashboard.
 */

const AMOUNT = new Intl.NumberFormat('vi-VN');
const DEADLINE = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hourCycle: 'h23',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function OverdueRefundWarning() {
  const [summary, setSummary] = useState<OverdueRefundSummary | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getOverdueRefundSummary(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setSummary(value);
      })
      .catch(() => {
        // Hidden on failure: the warning is advisory.
      });
    return () => controller.abort();
  }, []);

  if (!summary) return null;
  const { newBookingsSuspended: suspended, nextTransferDeadlineAtUtc: nextDeadline } = summary;
  if (!suspended && !nextDeadline) return null;

  return (
    <section
      role={suspended ? 'alert' : 'status'}
      aria-label="Cảnh báo chuyển tiền hoàn"
      className={`rounded-2xl border p-5 ${suspended ? 'border-[#F0B8B0] bg-[#FFF4F2]' : 'border-[#E7C9B6] bg-[#FFFBF7]'}`}
    >
      <h2 className="text-sm font-extrabold text-[#1C2928]">
        {suspended ? 'Đang tạm ngừng nhận đơn đặt tour mới' : 'Bạn có khoản tiền hoàn cần chuyển'}
      </h2>
      {suspended && (
        <p className="mt-1.5 text-sm leading-6 text-[#3D4F4B]">
          {summary.unsettledCount} khoản tiền hoàn ({AMOUNT.format(summary.unsettledAmountVnd)} VNĐ) đã quá hạn chuyển 72 giờ.
          Bạn nhận được đơn mới trở lại khi mọi khoản quá hạn đã được báo chuyển và xác nhận.
        </p>
      )}
      {summary.countedTowardLock > 0 && (
        <p className="mt-1.5 text-sm leading-6 text-[#3D4F4B]">
          Tài khoản bị khoá tự động khi có từ {summary.lockThreshold} khoản quá hạn trong {summary.lockWindowDays} ngày. Hiện
          có {summary.countedTowardLock} khoản được tính.
        </p>
      )}
      {nextDeadline && (
        <p className="mt-1.5 text-sm leading-6 text-[#3D4F4B]">
          Hạn chuyển gần nhất: {DEADLINE.format(new Date(nextDeadline))} (giờ Việt Nam).
        </p>
      )}
      <Link
        href={ROUTES.partner.refunds}
        className="mt-3 inline-flex min-h-11 items-center text-xs font-bold text-[#174B4A] underline underline-offset-4"
      >
        Xem yêu cầu hoàn tiền
      </Link>
    </section>
  );
}
