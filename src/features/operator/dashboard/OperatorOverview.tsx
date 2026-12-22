'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { buildBookingListUrl } from '../bookings/routes';

interface Departure {
  tourId: number;
  scheduleId: number;
  title: string;
  startAtUtc: string;
}

interface Metrics {
  asOfUtc: string;
  monthlyBookingCount: number;
  monthlyNetAmount: number;
  pendingPaymentCount: number;
  pendingPayoutAmount: number;
  refundsDueSoonCount: number;
  unscheduledTourCount: number;
  upcomingDepartureCount: number;
  nextDepartures: Departure[];
}

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const timeZone = 'Asia/Ho_Chi_Minh';
const dayParts = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', timeZone });
const monthParts = new Intl.DateTimeFormat('en-GB', { month: '2-digit', year: 'numeric', timeZone });
const time = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });
const dateKeyParts = new Intl.DateTimeFormat('en-CA', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone });

function part(formatter: Intl.DateTimeFormat, value: Date, type: Intl.DateTimeFormatPartTypes) {
  return formatter.formatToParts(value).find(item => item.type === type)?.value ?? '';
}

const formatDay = (value: Date) => `${part(dayParts, value, 'day')}/${part(dayParts, value, 'month')}`;
const formatMonth = (value: Date) => `${part(monthParts, value, 'month')}/${part(monthParts, value, 'year')}`;
const formatDateKey = (value: Date) =>
  `${part(dateKeyParts, value, 'year')}-${part(dateKeyParts, value, 'month')}-${part(dateKeyParts, value, 'day')}`;

function validMetrics(data: Metrics | null): data is Metrics {
  return !!data && Number.isFinite(Date.parse(data.asOfUtc)) &&
    Number.isFinite(data.monthlyNetAmount) && Number.isFinite(data.pendingPayoutAmount) &&
    [data.monthlyBookingCount, data.pendingPaymentCount, data.refundsDueSoonCount,
      data.unscheduledTourCount, data.upcomingDepartureCount].every(n => Number.isSafeInteger(n) && n >= 0) &&
    Array.isArray(data.nextDepartures) && data.nextDepartures.length === Math.min(data.upcomingDepartureCount, 4) &&
    data.nextDepartures.every(d => d && Number.isSafeInteger(d.tourId) && d.tourId > 0 &&
      Number.isSafeInteger(d.scheduleId) && d.scheduleId > 0 && typeof d.title === 'string' &&
      Number.isFinite(Date.parse(d.startAtUtc)));
}

export function OperatorOverview() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const response = await fetch('/api/v1/operator/dashboard/metrics', { cache: 'no-store', signal });
      const data = response.ok ? await response.json() : null;
      if (!validMetrics(data)) throw new Error('Invalid dashboard metrics');
      if (!signal.aborted) setMetrics(data);
    }
    void load().catch(() => { if (!signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [attempt]);

  if (failed) return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm">
      Chưa tải được số liệu vận hành.
      <button type="button" className="min-h-11 cursor-pointer font-bold underline" onClick={() => {
        setFailed(false);
        setAttempt(value => value + 1);
      }}>Thử lại</button>
    </div>
  );
  if (!metrics) return <p role="status" className="py-5 text-sm text-[#5B6E69]">Đang tải số liệu vận hành…</p>;

  const now = new Date(metrics.asOfUtc);
  const lastDay = new Date(now.getTime() + 6 * 86_400_000);
  const period = formatMonth(now);
  const tasks = [
    { count: metrics.refundsDueSoonCount, label: 'khoản hoàn đến hạn trong 24 giờ', href: '/partner/refunds' },
    { count: metrics.unscheduledTourCount, label: 'tour chưa có lịch khởi hành mới', href: '/partner/tours?filter=no-upcoming' },
    { count: metrics.pendingPaymentCount, label: 'đơn chờ thanh toán', href: buildBookingListUrl({ status: 'PendingPayment' }) },
  ].filter(task => task.count > 0);

  return (
    <section aria-label="Tổng quan hôm nay" className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#DCE2DD] bg-white p-4 sm:p-5">
          <h2 className="font-bold text-[#103B39]">Việc cần theo dõi</h2>
          <p className="mb-2 text-xs text-[#5B6E69]">Cập nhật lúc {time.format(now)}, {formatDay(now)} · Giờ Việt Nam</p>
          {tasks.length === 0 && <p className="py-4 text-sm">Không có khoản hoàn sắp đến hạn, tour thiếu lịch hoặc đơn chờ thanh toán.</p>}
          {tasks.map(task => (
            <Link key={task.href} href={task.href} className="flex min-h-12 items-center gap-3 border-t border-[#EDF0ED] py-2 text-sm font-semibold text-[#174B4A] hover:underline">
              <span className="min-w-8 rounded-lg bg-[#E8F0EA] px-2 py-1 text-center tabular-nums">{task.count}</span>
              {task.label}<span aria-hidden="true" className="ml-auto">→</span>
            </Link>
          ))}
        </div>
        <div className="rounded-2xl border border-[#DCE2DD] bg-white p-4 sm:p-5">
          <h2 className="font-bold text-[#103B39]">Khởi hành trong 7 ngày · {metrics.upcomingDepartureCount} đợt</h2>
          <p className="mb-2 text-xs text-[#5B6E69]">{formatDay(now)} – {formatDay(lastDay)} · Giờ Việt Nam</p>
          {!metrics.upcomingDepartureCount && <p className="py-4 text-sm">Chưa có đợt khởi hành trong 7 ngày tới.</p>}
          {metrics.nextDepartures.map(d => (
            <Link key={d.scheduleId} href={buildBookingListUrl({ tourId: String(d.tourId), scheduleId: String(d.scheduleId) })}
              className="flex min-h-12 items-center gap-3 border-t border-[#EDF0ED] py-2 text-sm text-[#174B4A] hover:underline">
              <time className="shrink-0 font-bold tabular-nums" dateTime={d.startAtUtc}>{formatDay(new Date(d.startAtUtc))} · {time.format(new Date(d.startAtUtc))}</time>
              <span className="min-w-0 break-words">{d.title}</span>
              <span className="sr-only">Xem khách đăng ký</span><span aria-hidden="true" className="ml-auto">→</span>
            </Link>
          ))}
          <Link href={metrics.upcomingDepartureCount ? buildBookingListUrl({ startDate: formatDateKey(now), endDate: formatDateKey(lastDay) }) : '/partner/tours'}
            className="inline-flex min-h-11 items-center text-sm font-bold text-[#174B4A] underline">
            {metrics.upcomingDepartureCount ? 'Xem đơn khởi hành trong kỳ' : 'Quản lý lịch tour'}
          </Link>
        </div>
      </div>
      <div className="grid divide-y divide-white/20 rounded-2xl bg-[#103B39] px-5 text-white sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-0 sm:py-4">
        {[
          { label: 'Đơn đã thanh toán · ' + period, value: metrics.monthlyBookingCount, href: '/partner/bookings', hint: 'Theo tháng đặt đơn' },
          { label: 'Thực nhận · ' + period, value: currency.format(metrics.monthlyNetAmount), href: '/partner/revenue', hint: 'Theo kỳ doanh thu' },
          { label: 'Đang chờ chuyển', value: currency.format(metrics.pendingPayoutAmount), href: '/partner/payouts', hint: 'Đã lên lịch hoặc đang chuyển, mọi kỳ' },
        ].map(item => (
          <Link key={item.href} href={item.href} className="group min-w-0 py-3 sm:px-5 sm:py-1">
            <span className="text-sm text-[#D5EAE3]">{item.label}</span>
            <strong className="my-1 block break-words text-xl tabular-nums group-hover:underline">{item.value}</strong>
            <span className="text-xs text-[#D5EAE3]">{item.hint}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
