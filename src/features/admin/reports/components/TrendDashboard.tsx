'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { AreaTrendChart } from '@/features/admin/shared/components/charts/AreaTrendChart';
import { ChartCard } from '@/features/admin/shared/components/charts/ChartCard';
import { StackedBarChart } from '@/features/admin/shared/components/charts/StackedBarChart';
import { VerticalBarChart } from '@/features/admin/shared/components/charts/VerticalBarChart';
import type { StackedBarPoint } from '@/features/admin/shared/mock/analyticsFixtures';
import type { TimeSeriesPoint } from '@/features/admin/shared/types/analytics';

interface MonthlyTrendPoint {
  periodKey: string;
  label: string;
  newUsers: number;
  newTravelers: number;
  newOperators: number;
  totalBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  grossRevenueVnd: number;
  commissionVnd: number;
  refundsVnd: number;
  activeTours: number;
  newReviews: number;
}

interface TrendsResponse {
  months: MonthlyTrendPoint[];
}

type LoadState = 'loading' | 'error' | 'ready';

const MONTH_SHORT_LABELS = ['', 'Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12'];

function formatVnd(val: number): string {
  if (val >= 1_000_000_000) {
    const n = val / 1_000_000_000;
    return `${parseFloat(n.toFixed(2))} tỷ`;
  }
  if (val >= 1_000_000) {
    const n = val / 1_000_000;
    return `${parseFloat(n.toFixed(2))} tr`;
  }
  if (val >= 1_000) return `${parseFloat((val / 1_000).toFixed(1))}K`;
  return val.toLocaleString('vi-VN');
}

function monthOnlyLabel(periodKey: string): string {
  const month = parseInt(periodKey.slice(5), 10);
  return month >= 1 && month <= 12 ? MONTH_SHORT_LABELS[month] : periodKey;
}

function toTimeSeries(
  months: MonthlyTrendPoint[],
  primaryKey: keyof MonthlyTrendPoint,
  secondaryKey?: keyof MonthlyTrendPoint,
): TimeSeriesPoint[] {
  return months.map((m) => ({
    date: m.periodKey,
    label: monthOnlyLabel(m.periodKey),
    primaryValue: Number(m[primaryKey]),
    secondaryValue: secondaryKey ? Number(m[secondaryKey]) : undefined,
  }));
}

function toStackedBookings(months: MonthlyTrendPoint[]): StackedBarPoint[] {
  return months.map((m) => ({
    label: monthOnlyLabel(m.periodKey),
    date: m.periodKey,
    segments: [
      { id: 'completed', label: 'Hoàn thành', value: m.completedBookings, color: '#174B4A' },
      { id: 'cancelled', label: 'Đã huỷ', value: m.cancelledBookings, color: '#D97706' },
      {
        id: 'other',
        label: 'Khác',
        value: Math.max(0, m.totalBookings - m.completedBookings - m.cancelledBookings),
        color: '#94A3B8',
      },
    ],
  }));
}

function toStackedUsers(months: MonthlyTrendPoint[]): StackedBarPoint[] {
  return months.map((m) => ({
    label: monthOnlyLabel(m.periodKey),
    date: m.periodKey,
    segments: [
      { id: 'traveler', label: 'Khách du lịch', value: m.newTravelers, color: '#174B4A' },
      { id: 'operator', label: 'Nhà điều hành', value: m.newOperators, color: '#5B6E69' },
    ],
  }));
}

export function TrendDashboard() {
  const [state, setState] = useState<LoadState>('loading');
  const [allMonths, setAllMonths] = useState<MonthlyTrendPoint[]>([]);
  const [selectedYear, setSelectedYear] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState('');

  const fetchTrends = useCallback(() => {
    void fetch('/api/admin/statistical-reports/trends').then(async (res) => {
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setErrorMsg(body?.title ?? `Lỗi ${res.status}`);
        setState('error');
        return;
      }
      const data: TrendsResponse = await res.json();
      const months = data.months ?? [];
      setAllMonths(months);
      if (months.length > 0) {
        const lastYear = months[months.length - 1].periodKey.slice(0, 4);
        setSelectedYear(lastYear);
      }
      setState('ready');
    }).catch(() => {
      setErrorMsg('Không thể kết nối dịch vụ thống kê.');
      setState('error');
    });
  }, []);

  useEffect(() => {
    fetchTrends();
  }, [fetchTrends]);

  const availableYears = useMemo(() => {
    const years = new Set(allMonths.map((m) => m.periodKey.slice(0, 4)));
    return Array.from(years).sort();
  }, [allMonths]);

  const months = useMemo(
    () => allMonths.filter((m) => m.periodKey.startsWith(selectedYear)),
    [allMonths, selectedYear],
  );

  if (state === 'loading') {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#174B4A] border-t-transparent" />
        <p className="text-sm text-[#5B6E69]">Đang tải dữ liệu xu hướng...</p>
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24">
        <div className="rounded-lg border border-red-200 bg-red-50 px-6 py-4 text-sm text-red-700">
          {errorMsg}
        </div>
        <button
          type="button"
          onClick={() => {
            setState('loading');
            void fetchTrends();
          }}
          className="rounded-lg bg-[#174B4A] px-4 py-2 text-sm text-white hover:bg-[#1C5F5D] transition"
        >
          Thử lại
        </button>
      </div>
    );
  }

  if (allMonths.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-24">
        <p className="text-sm text-[#5B6E69]">Chưa có dữ liệu kỳ báo cáo nào được đóng.</p>
      </div>
    );
  }

  const latestMonth = months[months.length - 1];
  const prevMonth = months.length >= 2 ? months[months.length - 2] : null;

  function kpiTrend(current: number, previous: number | null | undefined) {
    if (previous == null || previous === 0) return undefined;
    const pct = ((current - previous) / previous) * 100;
    return { value: `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`, isPositive: pct >= 0 };
  }

  const kpis = latestMonth
    ? [
        {
          label: 'Người dùng mới',
          value: latestMonth.newUsers.toLocaleString('vi-VN'),
          trend: kpiTrend(latestMonth.newUsers, prevMonth?.newUsers),
        },
        {
          label: 'Tổng đặt tour',
          value: latestMonth.totalBookings.toLocaleString('vi-VN'),
          trend: kpiTrend(latestMonth.totalBookings, prevMonth?.totalBookings),
        },
        {
          label: 'Doanh thu',
          value: formatVnd(latestMonth.grossRevenueVnd - latestMonth.refundsVnd) + ' ₫',
          trend: kpiTrend(
            latestMonth.grossRevenueVnd - latestMonth.refundsVnd,
            prevMonth ? prevMonth.grossRevenueVnd - prevMonth.refundsVnd : null,
          ),
        },
        {
          label: 'Hoa hồng (10%)',
          value: formatVnd((latestMonth.grossRevenueVnd - latestMonth.refundsVnd) * 0.1) + ' ₫',
          trend: kpiTrend(
            (latestMonth.grossRevenueVnd - latestMonth.refundsVnd) * 0.1,
            prevMonth ? (prevMonth.grossRevenueVnd - prevMonth.refundsVnd) * 0.1 : null,
          ),
        },
        {
          label: 'Tour đang hoạt động',
          value: latestMonth.activeTours.toLocaleString('vi-VN'),
          trend: kpiTrend(latestMonth.activeTours, prevMonth?.activeTours),
        },
        {
          label: 'Đánh giá mới',
          value: latestMonth.newReviews.toLocaleString('vi-VN'),
          trend: kpiTrend(latestMonth.newReviews, prevMonth?.newReviews),
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Year selector */}
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-[#5B6E69]">
          Thống kê năm {selectedYear} ({months.length} tháng)
        </p>
        <div className="inline-flex items-center gap-2">
          <label htmlFor="trend-year-select" className="text-xs font-medium text-[#5B6E69]">
            Năm:
          </label>
          <select
            id="trend-year-select"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="rounded-lg border border-[#DCE2DD] bg-white px-3 py-1.5 text-sm font-bold text-[#1C2928] shadow-xs focus:border-[#174B4A] focus:outline-none focus:ring-1 focus:ring-[#174B4A] cursor-pointer"
          >
            {availableYears.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>
      </div>

      {months.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-24">
          <p className="text-sm text-[#5B6E69]">Không có dữ liệu cho năm {selectedYear}.</p>
        </div>
      ) : (
        <>
          {/* KPI summary row */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {kpis.map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-[#DCE2DD] bg-white p-4 shadow-xs"
              >
                <p className="text-xs font-medium text-[#5B6E69]">{kpi.label}</p>
                <p className="mt-1 text-right text-lg font-bold tabular-nums text-[#1C2928]">{kpi.value}</p>
                {kpi.trend && (
                  <p
                    className={`mt-0.5 flex flex-wrap justify-between gap-x-2 text-xs font-semibold ${kpi.trend.isPositive ? 'text-emerald-600' : 'text-red-500'}`}
                  >
                    <span>So với tháng trước</span>
                    <span className="ml-auto text-right tabular-nums">{kpi.trend.value}</span>
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Revenue trend */}
          <ChartCard
            title="Xu hướng doanh thu"
            subtitle={`Doanh thu & hoa hồng năm ${selectedYear}`}
            badgeLabel="Thống kê"
          >
            <AreaTrendChart
              data={months.map((m) => ({
                date: m.periodKey,
                label: monthOnlyLabel(m.periodKey),
                primaryValue: m.grossRevenueVnd - m.refundsVnd,
                secondaryValue: (m.grossRevenueVnd - m.refundsVnd) * 0.1,
              }))}
              primaryLabel="Doanh thu"
              secondaryLabel="Hoa hồng (10%)"
              valuePrefix=""
              valueSuffix=" ₫"
              valueFormatter={formatVnd}
              primaryColor="#174B4A"
            />
          </ChartCard>

          {/* Bookings breakdown */}
          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Đặt tour theo tháng"
              subtitle="Phân loại: hoàn thành, huỷ, khác"
              badgeLabel="Thống kê"
            >
              <StackedBarChart
                data={toStackedBookings(months)}
                valueFormatter={(v) => v.toLocaleString('vi-VN')}
              />
            </ChartCard>

            <ChartCard
              title="Người dùng mới theo tháng"
              subtitle="Khách du lịch & nhà điều hành tour"
              badgeLabel="Thống kê"
            >
              <StackedBarChart
                data={toStackedUsers(months)}
                valueFormatter={(v) => v.toLocaleString('vi-VN')}
              />
            </ChartCard>
          </div>

          {/* Additional metrics */}
          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Tour đang hoạt động"
              subtitle="Số tour có lịch trình trong tháng"
              badgeLabel="Thống kê"
            >
              <VerticalBarChart
                data={toTimeSeries(months, 'activeTours')}
                color="#174B4A"
                valueFormatter={(v) => v.toLocaleString('vi-VN')}
              />
            </ChartCard>

            <ChartCard
              title="Hoàn tiền theo tháng"
              subtitle="Tổng giá trị hoàn tiền đã xử lý"
              badgeLabel="Thống kê"
            >
              <VerticalBarChart
                data={toTimeSeries(months, 'refundsVnd')}
                color="#D97706"
                valueFormatter={formatVnd}
              />
            </ChartCard>
          </div>

          <p className="text-center text-xs text-[#5B6E69]">
            Dữ liệu năm {selectedYear}: {months.length} tháng (
            {monthOnlyLabel(months[0].periodKey)} — {monthOnlyLabel(latestMonth.periodKey)})
          </p>
        </>
      )}
    </div>
  );
}
