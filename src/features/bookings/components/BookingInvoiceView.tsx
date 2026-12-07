'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { ROUTES } from '@/lib/routes';

import {
  downloadBookingInvoicePdf,
  getBookingInvoice,
  InvoiceApiError,
  resendBookingInvoiceEmail,
} from '../services/invoiceApi';
import type {
  BookingInvoiceDto,
  InvoicePaymentStage,
  InvoiceStatus,
} from '../types/invoice';

interface BookingInvoiceViewProps {
  bookingId: string;
  returnPath: string;
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string; status: number }
  | { kind: 'ready'; invoice: BookingInvoiceDto };

const INVOICE_STATUS_BADGE: Record<InvoiceStatus, { label: string; className: string }> = {
  Paid: {
    label: 'Đã thanh toán đủ',
    className: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  },
  DepositPaid: {
    label: 'Đã đặt cọc giữ chỗ',
    className: 'bg-amber-100 text-amber-900 border-amber-200',
  },
  PartiallyRefunded: {
    label: 'Hoàn tiền một phần',
    className: 'bg-sky-100 text-sky-900 border-sky-200',
  },
  Refunded: {
    label: 'Đã hoàn tiền',
    className: 'bg-slate-200 text-slate-800 border-slate-300',
  },
};

const PAYMENT_STAGE_LABEL: Record<InvoicePaymentStage, string> = {
  Full: 'Thanh toán toàn bộ',
  Deposit: 'Đặt cọc giữ chỗ',
  Balance: 'Tất toán số dư',
};

function formatCurrency(amount: number, currency = 'VND'): string {
  const normalized = currency?.trim().toUpperCase() || 'VND';
  if (normalized === 'VND') {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
      maximumFractionDigits: 0,
    }).format(amount);
  }
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(amount)} ${normalized}`;
}

function formatDateTime(isoString: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export function BookingInvoiceView({ bookingId, returnPath }: BookingInvoiceViewProps) {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadInvoice = useCallback(
    (signal?: AbortSignal) => {
      getBookingInvoice(bookingId, { signal })
        .then((invoice) => {
          setState({ kind: 'ready', invoice });
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          const message =
            error instanceof InvoiceApiError
              ? error.message
              : 'Không thể tải báo cáo hoá đơn từ hệ thống.';
          const status = error instanceof InvoiceApiError ? error.status : 0;
          setState({ kind: 'failed', message, status });
        });
    },
    [bookingId],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadInvoice(controller.signal);
    return () => controller.abort();
  }, [loadInvoice]);

  const handleRetry = () => {
    setState({ kind: 'loading' });
    loadInvoice();
  };

  const handleDownloadPdf = async (invoiceNumber: string) => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    setActionFeedback(null);

    try {
      const { blob, fileName } = await downloadBookingInvoicePdf(
        bookingId,
        `TripMate-Invoice-${invoiceNumber}.pdf`,
      );
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error: unknown) {
      const message =
        error instanceof InvoiceApiError
          ? error.message
          : 'Không thể tải tệp PDF hoá đơn lúc này. Vui lòng thử lại sau.';
      setActionFeedback({ kind: 'error', message });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleResendEmail = async () => {
    if (sendingEmail) return;
    setSendingEmail(true);
    setActionFeedback(null);

    try {
      const result = await resendBookingInvoiceEmail(bookingId);
      setActionFeedback({
        kind: 'success',
        message: `Đã gửi hoá đơn ${result.invoiceNumber} (kèm tệp PDF) đến ${result.recipientEmail}.`,
      });
    } catch (error: unknown) {
      const message =
        error instanceof InvoiceApiError
          ? error.message
          : 'Không thể gửi email hoá đơn lúc này. Vui lòng thử lại sau.';
      setActionFeedback({ kind: 'error', message });
    } finally {
      setSendingEmail(false);
    }
  };

  if (state.kind === 'loading') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center" role="status">
        <div className="flex flex-col items-center gap-3">
          <div
            className="h-10 w-10 animate-spin rounded-full border-3 border-[#103B39] border-t-transparent"
            aria-hidden="true"
          />
          <p className="text-xs font-semibold text-slate-500">Đang tải báo cáo hoá đơn…</p>
        </div>
      </div>
    );
  }

  if (state.kind === 'failed') {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center font-sans" lang="vi">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <span className="material-symbols-outlined text-3xl">receipt_long</span>
          </div>
          <h1 className="mb-2 text-lg font-bold text-slate-900">Không thể hiển thị hoá đơn</h1>
          <p className="mb-6 text-xs leading-relaxed text-slate-600">{state.message}</p>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            {state.status === 401 ? (
              <Link
                href={`${ROUTES.signIn}?returnUrl=${encodeURIComponent(returnPath)}`}
                className="rounded-xl bg-[#103B39] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#174B4A]"
              >
                Đăng nhập lại
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleRetry}
                className="cursor-pointer rounded-xl bg-[#103B39] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#174B4A]"
              >
                Thử tải lại
              </button>
            )}
            <Link
              href={ROUTES.account.trips}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
            >
              Về chuyến đi của tôi
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { invoice } = state;
  const badge = INVOICE_STATUS_BADGE[invoice.invoiceStatus] ?? INVOICE_STATUS_BADGE.Paid;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 font-sans" lang="vi">
      {/* Top Action Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={ROUTES.account.trips}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 transition hover:text-[#103B39]"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            arrow_back
          </span>
          <span>Chuyến đi của tôi</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={() => handleDownloadPdf(invoice.invoiceNumber)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#103B39] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#174B4A] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              download
            </span>
            <span>{downloadingPdf ? 'Đang tải PDF…' : 'Tải PDF hoá đơn'}</span>
          </button>

          <button
            type="button"
            disabled={sendingEmail || !invoice.buyer.email}
            onClick={handleResendEmail}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#103B39]/25 bg-white px-4 py-2.5 text-xs font-bold text-[#103B39] transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              mail
            </span>
            <span>{sendingEmail ? 'Đang gửi email…' : 'Gửi lại qua email'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              print
            </span>
            <span>In hoá đơn</span>
          </button>
        </div>
      </div>

      {actionFeedback ? (
        <div
          role={actionFeedback.kind === 'error' ? 'alert' : 'status'}
          className={`mb-5 flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium print:hidden ${
            actionFeedback.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            {actionFeedback.kind === 'success' ? 'mark_email_read' : 'error_outline'}
          </span>
          <span>{actionFeedback.message}</span>
        </div>
      ) : null}

      {/* Invoice Document Card */}
      <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl print:rounded-none print:border-0 print:shadow-none">
        {/* Header Banner */}
        <header className="bg-gradient-to-r from-[#103B39] to-[#1C4E4B] p-6 text-white sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <p className="text-[11px] font-black tracking-[0.18em] text-emerald-200 uppercase">
                {invoice.seller.platformName}
              </p>
              <h1 className="mt-1 text-xl font-black tracking-tight sm:text-2xl">
                HOÁ ĐƠN THANH TOÁN DỊCH VỤ TOUR
              </h1>
              <p className="mt-1 text-xs text-teal-100">
                Báo cáo xác nhận thanh toán điện tử
              </p>
            </div>

            <div className="space-y-1 text-left sm:text-right">
              <span
                className={`inline-block rounded-full border px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide ${badge.className}`}
              >
                {badge.label}
              </span>
              <p className="pt-1 font-mono text-sm font-black">{invoice.invoiceNumber}</p>
              <p className="text-xs text-teal-100">
                Mã đặt tour: <strong className="font-mono text-white">{invoice.bookingCode}</strong>
              </p>
              <p className="text-[11px] text-teal-200">
                Ngày xuất: {formatDateTime(invoice.issuedAtUtc)}
              </p>
            </div>
          </div>
        </header>

        <div className="space-y-6 p-6 sm:p-8">
          {/* Seller & Buyer Details */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
              <h2 className="text-[11px] font-extrabold tracking-wider text-[#103B39] uppercase">
                Đơn vị cung cấp dịch vụ
              </h2>
              <p className="mt-1.5 text-sm font-bold text-slate-900">{invoice.seller.companyName}</p>
              <dl className="mt-2 space-y-1 text-xs text-slate-600">
                {invoice.seller.taxCode ? (
                  <div>
                    <span className="text-slate-400">MST: </span>
                    <span className="font-mono font-semibold text-slate-800">{invoice.seller.taxCode}</span>
                  </div>
                ) : null}
                {invoice.seller.businessLicenseNo ? (
                  <div>
                    <span className="text-slate-400">GPKD lữ hành: </span>
                    <span>{invoice.seller.businessLicenseNo}</span>
                  </div>
                ) : null}
                {invoice.seller.contactAddress ? <div>{invoice.seller.contactAddress}</div> : null}
                {invoice.seller.contactPhone ? <div>ĐT: {invoice.seller.contactPhone}</div> : null}
                {invoice.seller.contactEmail ? <div>Email: {invoice.seller.contactEmail}</div> : null}
              </dl>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
              <h2 className="text-[11px] font-extrabold tracking-wider text-[#103B39] uppercase">
                Thông tin khách hàng
              </h2>
              <p className="mt-1.5 text-sm font-bold text-slate-900">{invoice.buyer.fullName}</p>
              <dl className="mt-2 space-y-1 text-xs text-slate-600">
                {invoice.buyer.email ? <div>Email: {invoice.buyer.email}</div> : null}
                {invoice.buyer.phoneNumber ? <div>ĐT: {invoice.buyer.phoneNumber}</div> : null}
                <div>Ngày đặt tour: {formatDateTime(invoice.bookedAtUtc)}</div>
                {invoice.tour.ticketCode ? (
                  <div>
                    <span className="text-slate-400">Mã vé điện tử: </span>
                    <span className="font-mono font-bold text-[#103B39]">{invoice.tour.ticketCode}</span>
                  </div>
                ) : null}
              </dl>
            </div>
          </section>

          {/* Tour Summary */}
          <section className="rounded-2xl border border-teal-100 bg-teal-50/60 p-4">
            <h2 className="text-[11px] font-extrabold tracking-wider text-[#103B39] uppercase">
              Chi tiết gói tour
            </h2>
            <p className="mt-1 text-base font-extrabold text-slate-900">{invoice.tour.title}</p>
            <div className="mt-2 grid grid-cols-1 gap-2 text-xs text-slate-700 sm:grid-cols-2">
              <div>
                <span className="text-slate-500">Khởi hành: </span>
                <span className="font-semibold">{formatDateTime(invoice.tour.departureStartAtUtc)}</span>
              </div>
              <div>
                <span className="text-slate-500">Kết thúc: </span>
                <span className="font-semibold">{formatDateTime(invoice.tour.departureEndAtUtc)}</span>
              </div>
              <div>
                <span className="text-slate-500">Số khách: </span>
                <span className="font-semibold">{invoice.tour.participantCount} khách</span>
                {invoice.tour.durationDays > 0 ? ` • ${invoice.tour.durationDays} ngày` : ''}
              </div>
              {invoice.tour.destinationSummary ? (
                <div>
                  <span className="text-slate-500">Điểm đến: </span>
                  <span className="font-semibold">{invoice.tour.destinationSummary}</span>
                </div>
              ) : null}
              {invoice.tour.meetingPoint ? (
                <div className="sm:col-span-2">
                  <span className="text-slate-500">Điểm tập trung: </span>
                  <span className="font-semibold">{invoice.tour.meetingPoint}</span>
                </div>
              ) : null}
            </div>
          </section>

          {/* Itemized Pricing Table */}
          <section>
            <h2 className="mb-3 text-[11px] font-extrabold tracking-wider text-[#103B39] uppercase">
              Chi tiết hạng mục thanh toán
            </h2>
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#103B39] text-white">
                  <tr>
                    <th className="px-4 py-3 font-bold">Hạng mục</th>
                    <th className="px-3 py-3 text-center font-bold">SL</th>
                    <th className="px-4 py-3 text-right font-bold">Đơn giá</th>
                    <th className="px-4 py-3 text-right font-bold">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoice.lineItems.map((item, index) => (
                    <tr key={`${item.participantType}-${index}`} className="odd:bg-white even:bg-slate-50/60">
                      <td className="px-4 py-3 font-semibold text-slate-900">{item.description}</td>
                      <td className="px-3 py-3 text-center font-mono text-slate-700">{item.quantity}</td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700">
                        {formatCurrency(item.unitPrice, invoice.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        {formatCurrency(item.lineTotal, invoice.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Totals Breakdown */}
          <section className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <p className="max-w-sm text-[11px] leading-relaxed text-slate-500">
              Hoá đơn điện tử được tự động tổng hợp từ giao dịch thanh toán đã xác nhận trên nền tảng TripMate.
              Email kèm bản PDF đã được tự động gửi sau khi thanh toán thành công; bạn có thể gửi lại bất kỳ lúc nào.
            </p>

            <dl className="w-full space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs sm:w-80">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Tạm tính</dt>
                <dd className="font-mono font-semibold text-slate-800">
                  {formatCurrency(invoice.subtotalAmount, invoice.currency)}
                </dd>
              </div>
              {invoice.discountAmount > 0 ? (
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">
                    Giảm giá{invoice.voucherCode ? ` (${invoice.voucherCode})` : ''}
                  </dt>
                  <dd className="font-mono font-semibold text-emerald-700">
                    -{formatCurrency(invoice.discountAmount, invoice.currency)}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                <dt className="font-semibold text-slate-700">Tổng giá trị đơn</dt>
                <dd className="font-mono font-bold text-slate-900">
                  {formatCurrency(invoice.totalAmount, invoice.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="font-bold text-emerald-800">Đã thanh toán</dt>
                <dd className="font-mono text-base font-black text-emerald-700">
                  {formatCurrency(invoice.paidAmount, invoice.currency)}
                </dd>
              </div>
              {invoice.remainingAmount > 0 ? (
                <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                  <dt className="font-semibold text-amber-800">Số dư còn lại</dt>
                  <dd className="font-mono font-bold text-amber-800">
                    {formatCurrency(invoice.remainingAmount, invoice.currency)}
                  </dd>
                </div>
              ) : null}
              {invoice.refundedAmount > 0 ? (
                <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                  <dt className="font-semibold text-slate-600">Đã hoàn tiền</dt>
                  <dd className="font-mono font-bold text-slate-800">
                    {formatCurrency(invoice.refundedAmount, invoice.currency)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>

          {/* Payment Transactions Receipt Log */}
          {invoice.transactions.length > 0 ? (
            <section>
              <h2 className="mb-3 text-[11px] font-extrabold tracking-wider text-[#103B39] uppercase">
                Lịch sử giao dịch thanh toán
              </h2>
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="px-4 py-2.5 font-bold">Mã biên lai</th>
                      <th className="px-3 py-2.5 font-bold">Đợt thanh toán</th>
                      <th className="px-3 py-2.5 font-bold">Cổng TT</th>
                      <th className="px-3 py-2.5 font-bold">Thời gian</th>
                      <th className="px-4 py-2.5 text-right font-bold">Số tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoice.transactions.map((tx) => (
                      <tr key={tx.paymentId}>
                        <td className="px-4 py-2.5">
                          <div className="font-mono font-bold text-slate-900">{tx.receiptNumber}</div>
                          {tx.gatewayTransactionRef ? (
                            <div className="font-mono text-[11px] text-slate-400">
                              Ref: {tx.gatewayTransactionRef}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {PAYMENT_STAGE_LABEL[tx.paymentStage] ?? tx.paymentStage}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-800">{tx.gateway}</td>
                        <td className="px-3 py-2.5 text-slate-600">{formatDateTime(tx.paidAtUtc)}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-700">
                          {formatCurrency(tx.amount, tx.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>
      </article>

      {/* Bottom Navigation */}
      <div className="mt-6 flex flex-wrap justify-center gap-3 print:hidden">
        {invoice.invoiceStatus === 'Paid' ? (
          <Link
            href={ROUTES.bookingTicket(invoice.bookingId)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#103B39] px-5 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#174B4A]"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              qr_code_2
            </span>
            <span>Xem vé điện tử QR</span>
          </Link>
        ) : null}
        <Link
          href={ROUTES.account.trips}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
        >
          <span>Quản lý chuyến đi</span>
        </Link>
      </div>
    </div>
  );
}
