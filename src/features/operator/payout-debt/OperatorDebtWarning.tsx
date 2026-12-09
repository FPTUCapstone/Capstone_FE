'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { getOutstandingDebt, type OperatorOutstandingDebt } from './outstandingDebtService';

/**
 * TM-246 (BR-189): warns a Tour Operator that unrecovered debt will lock the account
 * automatically. Hidden while loading, when there is no debt, and when loading fails,
 * so it never blocks the dashboard.
 */

/** From this many days left the notice becomes an alert. */
const URGENT_DAYS = 5;

const AMOUNT = new Intl.NumberFormat('vi-VN');
const DATE = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function OperatorDebtWarning() {
  const [debt, setDebt] = useState<OperatorOutstandingDebt | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getOutstandingDebt(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setDebt(value);
      })
      .catch(() => {
        // Hidden on failure: the warning is advisory.
      });
    return () => controller.abort();
  }, []);

  if (!debt?.hasOutstandingDebt || debt.autoLockAtUtc === null || debt.daysUntilAutoLock === null) return null;

  const days = debt.daysUntilAutoLock;
  const urgent = days <= URGENT_DAYS;
  const lockDate = DATE.format(new Date(debt.autoLockAtUtc));
  const timeLeft = days === 0 ? 'trong hôm nay' : `còn ${days} ngày`;

  return (
    <section
      role={urgent ? 'alert' : 'status'}
      aria-label="Cảnh báo khoản nợ chưa thu hồi"
      className={`rounded-2xl border p-5 ${urgent ? 'border-[#F0B8B0] bg-[#FFF4F2]' : 'border-[#E7C9B6] bg-[#FFFBF7]'}`}
    >
      <h2 className="text-sm font-extrabold text-[#1C2928]">
        {urgent ? 'Tài khoản sắp bị khoá tự động' : 'Bạn có khoản nợ chưa thu hồi'}
      </h2>
      <p className="mt-1.5 text-sm leading-6 text-[#3D4F4B]">
        Còn {AMOUNT.format(debt.outstandingAmountVnd)} VNĐ chưa được thu hồi. Nếu chưa thu hồi đủ, tài khoản sẽ tự động bị khoá vào
        ngày {lockDate} ({timeLeft}).
      </p>
      <Link
        href="/partner/commission-statements"
        className="mt-3 inline-flex min-h-11 items-center text-xs font-bold text-[#174B4A] underline underline-offset-4"
      >
        Xem đối soát và thanh toán
      </Link>
    </section>
  );
}
