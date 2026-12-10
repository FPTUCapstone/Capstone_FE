'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';

import { ROUTES } from '@/lib/routes';
import { createOrReusePayment, getBookingPaymentStatus } from '../services/paymentApi';
import type { BookingPaymentStatusDto } from '../types/payment';
import { PaymentApiError } from '../types/payment';
import { errorText } from '@/lib/vietnameseText';

interface PaymentHandoffViewProps {
  bookingId: string;
  isDemo?: boolean;
}

function formatCurrency(amount: number, currency: string = 'VND'): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: currency === 'VND' ? 'VND' : currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

/**
 * UC-28 Make Electronic Payment — entry point.
 * Calls createOrReusePayment(bookingId) to receive the authoritative checkoutUrl.
 */
export function PaymentHandoffView({ bookingId, isDemo = false }: PaymentHandoffViewProps) {
  const router = useRouter();
  const [booking, setBooking] = useState<BookingPaymentStatusDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(0);
  const [isExpired, setIsExpired] = useState<boolean>(false);
  const expiryRefreshRequested = useRef(false);

  useEffect(() => {
    expiryRefreshRequested.current = false;
    let isMounted = true;
    // UC-28 owns the canonical post-booking read.  Do not depend on the
    // retired /api/bookings/{id} placeholder from the earlier UI prototype.
    getBookingPaymentStatus(bookingId)
      .then((result) => {
        if (!isMounted) return;
        setBooking(result);
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        setLoadError(errorText(err, 'Không thể tải thông tin đơn đặt tour.'));
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [bookingId, isDemo]);

  const isBalancePhase = booking?.bookingStatus === 'DepositPaid';
  const dueAmount = isBalancePhase
    ? (booking?.remainingAmount ?? booking?.balanceAmount ?? booking?.amount ?? 0)
    : (booking?.amount ??
      (booking?.paymentPlan === 'Deposit' ? booking?.depositAmount : undefined) ??
      0);
  const deadlineIso = isBalancePhase
    ? (booking?.balanceDueAtUtc ?? booking?.paymentLinkExpiresAtUtc ?? '')
    : (booking?.bookingPaymentExpiresAtUtc ?? '');

  // Countdown is derived from server deadline (initial hold or balance due date).
  // Uses server time to avoid false expiry when the client clock is ahead.
  useEffect(() => {
    if (!booking) return;
    const expiryMs = new Date(deadlineIso).getTime();
    const serverNowMs = booking.serverNowUtc ? new Date(booking.serverNowUtc).getTime() : NaN;
    const clockSkew = Number.isNaN(serverNowMs) ? 0 : Date.now() - serverNowMs;
    const tick = () => {
      if (Number.isNaN(expiryMs)) {
        setSecondsRemaining(60);
        setIsExpired(false);
        return;
      }
      const remainingMs = expiryMs - (Date.now() - clockSkew);
      setSecondsRemaining(Math.max(0, Math.floor(remainingMs / 1000)));
      if (remainingMs <= 0) setIsExpired(true);
    };
    tick();
    if (Number.isNaN(expiryMs)) return;
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [booking, deadlineIso]);

  useEffect(() => {
    if (!isExpired || !booking || expiryRefreshRequested.current) return;
    expiryRefreshRequested.current = true;
    let isMounted = true;
    getBookingPaymentStatus(bookingId)
      .then((result) => {
        if (isMounted) setBooking(result);
      })
      .catch(() => {
        /* Keep expired state */
      });
    return () => {
      isMounted = false;
    };
  }, [isExpired, booking, bookingId, isDemo]);

  const countdownText = useMemo(() => {
    const mins = Math.floor(secondsRemaining / 60);
    const secs = secondsRemaining % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }, [secondsRemaining]);

  const resolveCheckoutRedirect = (checkoutUrl: string): { internalPath?: string; externalUrl?: string } => {
    if (checkoutUrl.startsWith('/')) {
      return { internalPath: checkoutUrl };
    }
    if (checkoutUrl.startsWith('http')) {
      try {
        const parsed = new URL(checkoutUrl);
        if (
          (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]') &&
          parsed.pathname === '/checkout/mock'
        ) {
          return { internalPath: `${parsed.pathname}${parsed.search}` };
        }
      } catch {
        // Fall through to external redirect when URL cannot be parsed.
      }
      return { externalUrl: checkoutUrl };
    }
    return { internalPath: checkoutUrl };
  };

  const handleProceedPayment = async () => {
    if (!booking || isSubmitting) return;
    setIsSubmitting(true);
    setActionError(null);

    try {
      const res = await createOrReusePayment(booking.bookingId);
      const target = resolveCheckoutRedirect(res.checkoutUrl);
      if (target.externalUrl) {
        window.location.href = target.externalUrl;
      } else if (target.internalPath) {
        router.push(target.internalPath);
      }
    } catch (err: unknown) {
      const message =
        err instanceof PaymentApiError
          ? err.message
          : errorText(err, 'Không thể kết nối cổng thanh toán. Vui lòng thử lại sau.');
      setActionError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div
          className="h-9 w-9 animate-spin rounded-full border-3 border-[#103B39] border-t-transparent"
          aria-hidden="true"
        />
      </div>
    );
  }

  if (loadError || !booking) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center font-sans" lang="vi">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900 mb-2">Không thể tải đơn đặt tour</h2>
          <p className="text-xs text-slate-600 leading-relaxed mb-6">
            {loadError ?? 'Đơn đặt tour không tồn tại hoặc bạn không có quyền xem.'}
          </p>
          <Link
            href={ROUTES.tours}
            className="inline-flex rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
          >
            Quay lại danh sách tour
          </Link>
        </div>
      </div>
    );
  }

  if (
    booking.bookingStatus !== 'PendingPayment' &&
    booking.bookingStatus !== 'DepositPaid' &&
    booking.bookingStatus !== 'Expired'
  ) {
    const stopped = booking.bookingStatus === 'Interrupted';
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center font-sans" lang="vi">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-xs text-slate-400 font-semibold uppercase">Mã đơn đặt tour</p>
          <p className="text-base font-black font-mono text-slate-900 mb-3">#{booking.bookingId}</p>
          {stopped && (
            <span className="inline-block rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800 mb-3">
              Đã dừng vì an toàn
            </span>
          )}
          <p className="text-xs text-slate-600 leading-relaxed mb-6">
            {stopped
              ? 'Tour này đã dừng vì lý do an toàn nên đơn không cần thanh toán thêm. Nếu bạn đã thanh toán, phần dịch vụ chưa thực hiện sẽ được TripMate xem xét hoàn tiền và thông báo kết quả cho bạn.'
              : 'Đơn đặt tour này không còn chờ thanh toán.'}
          </p>
          <Link
            href={ROUTES.account.trips}
            className="inline-flex rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
          >
            Về chuyến đi của tôi
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6 font-sans" lang="vi">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs text-slate-400 font-semibold uppercase">Mã đơn đặt tour</p>
            <p className="text-base font-black font-mono text-slate-900">#{booking.bookingId}</p>
          </div>
          <div className="text-right">
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              {isBalancePhase ? 'Chờ tất toán số dư' : 'Chờ thanh toán'}
            </span>
            <p className="text-2xl font-black text-[#103B39] mt-1">
              {formatCurrency(dueAmount, booking.currency ?? 'VND')}
            </p>
          </div>
        </div>

        {isExpired ? (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-center text-xs text-red-800 flex items-center justify-center gap-2 mt-3">
            <span className="material-symbols-outlined text-red-600 text-sm">error</span>
            <span>
              {isBalancePhase
                ? 'Đã quá hạn tất toán số dư cho đơn đặt cọc này.'
                : 'Thời gian giữ chỗ đã hết. Vui lòng đặt lại tour để tiếp tục.'}
            </span>
          </div>
        ) : isBalancePhase ? (
          <div className="rounded-xl bg-teal-50/80 border border-teal-200 p-3 text-center text-xs text-teal-900 flex items-center justify-center gap-2 mt-3">
            <span className="material-symbols-outlined text-teal-700 text-sm">event</span>
            <span>
              Đã đặt cọc{' '}
              <strong>
                {formatCurrency(booking.paidAmount ?? booking.depositAmount ?? 0, booking.currency ?? 'VND')}
              </strong>
              . Hạn tất toán số dư:{' '}
              <strong className="font-mono font-bold">{formatDateTime(deadlineIso)}</strong>
            </span>
          </div>
        ) : (
          <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3 text-center text-xs text-amber-900 flex items-center justify-center gap-2 mt-3">
            <span className="material-symbols-outlined text-amber-700 text-sm">schedule</span>
            <span>
              Giữ chỗ trong{' '}
              <strong className="font-mono text-amber-950 font-bold">{countdownText}</strong> trước
              khi hệ thống tự động giải phóng chỗ.
            </span>
          </div>
        )}
      </div>

      {!isExpired && (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
              <span className="material-symbols-outlined text-[#103B39] text-base">payments</span>
              Cổng thanh toán điện tử
            </h3>

            <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#103B39] text-white">
                    <span className="material-symbols-outlined text-xl">qr_code_2</span>
                  </div>
                  <div>
                    <span className="block text-sm font-bold text-slate-900">
                      PayOS — Cổng Thanh Toán Trực Tuyến
                    </span>
                    <span className="text-xs text-slate-600">
                      VietQR quét mã thanh toán 30+ ngân hàng, Thẻ ATM nội địa &amp; Thẻ quốc tế
                    </span>
                  </div>
                </div>
                <span className="rounded-md bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                  Chính thức
                </span>
              </div>
            </div>

            <div className="mt-4 rounded-xl bg-blue-50/70 border border-blue-200 p-3.5 text-xs text-blue-900 flex items-start gap-2.5">
              <span className="material-symbols-outlined text-blue-600 text-lg">verified_user</span>
              <div>
                <p className="font-bold">Bảo chứng an toàn thanh toán</p>
                <p className="text-blue-800 text-[11px] mt-0.5">
                  Bạn sẽ được chuyển hướng an toàn tới cổng thanh toán chuẩn PCI DSS. TripMate không bao giờ lưu trữ thông tin tài khoản hay thẻ của bạn.
                </p>
              </div>
            </div>
          </div>

          {actionError && (
            <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-800 shadow-sm flex items-start gap-2">
              <span className="material-symbols-outlined text-rose-600 text-sm mt-0.5">error</span>
              <span>{actionError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={isSubmitting || secondsRemaining <= 0}
            onClick={handleProceedPayment}
            className="w-full rounded-2xl bg-[#103B39] py-4 px-4 text-center text-sm font-bold text-white shadow-md transition hover:bg-[#174B4A] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>Đang kết nối cổng thanh toán…</span>
              </>
            ) : (
              <>
                <span>
                  {isBalancePhase ? 'Thanh toán số dư ' : 'Thanh toán '}
                  {formatCurrency(dueAmount, booking.currency ?? 'VND')} ngay
                </span>
                <span className="material-symbols-outlined text-base">lock</span>
              </>
            )}
          </button>
        </>
      )}
    </div>
  );
}
