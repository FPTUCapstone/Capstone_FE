'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { ROUTES } from '@/lib/routes';
import { formatVietnamDateTime, formatVnd, type PlatformBookingDetail } from './platformBookings';
import { fetchPlatformBookingDetail, PlatformBookingsError } from './platformBookingsService';

type LoadState = 'loading' | 'ready' | 'not-found' | 'forbidden' | 'unavailable';

export function PlatformBookingDetailScreen({ bookingId }: { bookingId: string }) {
  const { replace } = useRouter();
  const [detail, setDetail] = useState<PlatformBookingDetail | null>(null);
  const [state, setState] = useState<LoadState>('loading');

  useEffect(() => {
    const controller = new AbortController();
    fetchPlatformBookingDetail(bookingId, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setDetail(res);
          setState('ready');
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) return;
        if (error instanceof PlatformBookingsError && error.status === 401) {
          replace(`${ROUTES.admin.login}?returnUrl=${encodeURIComponent(ROUTES.admin.bookingDetail(bookingId))}`);
          return;
        }
        if (error instanceof PlatformBookingsError && error.status === 403) setState('forbidden');
        else if (error instanceof PlatformBookingsError && error.status === 404) setState('not-found');
        else setState('unavailable');
      });
    return () => controller.abort();
  }, [bookingId, replace]);

  return (
    <main className="mx-auto w-full max-w-6xl py-2 space-y-6">
      <header>
        <Link href={ROUTES.admin.bookings} className="inline-flex items-center gap-1 text-sm font-bold text-[#174B4A] hover:underline">
          ← Back to Platform Bookings
        </Link>
        <p className="mt-3 text-xs font-bold uppercase tracking-[0.2em] text-[#174B4A]">Staff Commercial Operations</p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-extrabold text-[#1C2928]">
            {detail ? `Booking ${detail.bookingCode}` : `Booking #${bookingId}`}
          </h1>
          {detail ? <span className="rounded-full bg-[#E6F7F0] px-3 py-1 text-xs font-bold text-[#085B3E]">{detail.status}</span> : null}
          {detail ? <span className="rounded-full bg-[#EEF4F2] px-3 py-1 text-xs font-bold text-[#103B39]">{detail.paymentStatus}</span> : null}
        </div>
      </header>

      {state === 'loading' ? <div role="status" className="rounded-2xl border border-[#DCE2DD] bg-white p-8 text-center text-sm text-[#5B6E69]">Loading booking details…</div> : null}
      {state === 'forbidden' ? <FeedbackAlert tone="error" title="Access denied">You do not have permission to access this function.</FeedbackAlert> : null}
      {state === 'not-found' ? <FeedbackAlert tone="error" title="Booking not found">The requested booking does not exist.</FeedbackAlert> : null}
      {state === 'unavailable' ? <FeedbackAlert tone="error" title="Unable to load booking details">Please try again later.</FeedbackAlert> : null}

      {state === 'ready' && detail ? (
        <div className="space-y-6">
          <section aria-label="Booking summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card label="Gross Amount" value={formatVnd(detail.grossAmount)} />
            <Card label="Discount" value={formatVnd(detail.discountAmount)} />
            <Card label="Total Amount" value={formatVnd(detail.totalAmount)} />
            <Card label="Paid / Balance" value={`${formatVnd(detail.paidAmount)} / ${formatVnd(detail.balanceAmount)}`} />
          </section>

          <div className="grid gap-6 md:grid-cols-2">
            <section aria-label="Traveler details" className="rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#5B6E69]">Traveler</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div><dt className="text-xs text-[#5B6E69]">Full name</dt><dd className="font-semibold">{detail.traveler.fullName}</dd></div>
                <div><dt className="text-xs text-[#5B6E69]">Email</dt><dd>{detail.traveler.email ?? 'Not available'}</dd></div>
                <div><dt className="text-xs text-[#5B6E69]">Phone</dt><dd>{detail.traveler.phoneNumber ?? 'Not available'}</dd></div>
              </dl>
            </section>

            <section aria-label="Tour and schedule details" className="rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#5B6E69]">Tour &amp; Schedule</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div><dt className="text-xs text-[#5B6E69]">Tour</dt><dd className="font-semibold">{detail.tour.title}</dd></div>
                <div><dt className="text-xs text-[#5B6E69]">Operator</dt><dd>{detail.tour.operatorName}</dd></div>
                <div><dt className="text-xs text-[#5B6E69]">Departure</dt><dd>{formatVietnamDateTime(detail.tour.startAtUtc)}</dd></div>
                <div><dt className="text-xs text-[#5B6E69]">Guests / Flow</dt><dd>{detail.quantity} guest(s) · {detail.paymentFlow}</dd></div>
              </dl>
            </section>
          </div>

          <section aria-label="Participants" className="rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[#5B6E69]">Participants ({detail.participants.length})</h2>
            {detail.participants.length === 0 ? (
              <p className="mt-2 text-sm text-[#5B6E69]">No named participants recorded.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#DCE2DD] text-sm">
                {detail.participants.map((p) => (
                  <li key={p.participantId} className="flex flex-wrap justify-between gap-2 py-2">
                    <span className="font-semibold">{p.fullName} ({p.participantType})</span>
                    <span className="text-[#5B6E69]">{p.email ?? p.phoneNumber ?? 'No contact'}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Payment transactions" className="rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[#5B6E69]">Payment Transactions (Non-Sensitive Summary)</h2>
            {detail.transactions.length === 0 ? (
              <p className="mt-2 text-sm text-[#5B6E69]">No payment transactions recorded.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#DCE2DD] text-sm">
                {detail.transactions.map((t) => (
                  <li key={t.transactionId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span><strong className="font-mono">#{t.transactionId}</strong> · {t.gateway} ({t.installmentType})</span>
                    <span>{formatVnd(t.amount)} · <strong>{t.status}</strong> · {formatVietnamDateTime(t.createdAtUtc)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Cancellation and refunds" className="rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[#5B6E69]">Cancellation &amp; Refunds</h2>
            {detail.cancelledAtUtc ? (
              <p className="mt-2 text-sm text-[#8C1030]">
                Cancelled at {formatVietnamDateTime(detail.cancelledAtUtc)}
                {detail.cancelReason ? ` — ${detail.cancelReason}` : ''}
              </p>
            ) : null}
            {detail.refunds.length === 0 ? (
              <p className="mt-2 text-sm text-[#5B6E69]">No refund records.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#DCE2DD] text-sm">
                {detail.refunds.map((r) => (
                  <li key={r.refundId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span><strong className="font-mono">#{r.refundId}</strong> · {r.source} · <strong>{r.status}</strong></span>
                    <span>{formatVnd(r.amount)} · {formatVietnamDateTime(r.requestedAtUtc)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </main>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#DCE2DD] bg-white p-4 shadow-xs">
      <p className="text-xs font-bold uppercase tracking-wide text-[#5B6E69]">{label}</p>
      <p className="mt-1.5 text-lg font-extrabold text-[#1C2928]">{value}</p>
    </div>
  );
}
