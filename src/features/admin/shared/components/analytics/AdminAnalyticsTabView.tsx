'use client';

import { useState } from 'react';
import {
  AreaTrendChart,
  ChartCard,
  DonutChart,
  DualLineChart,
  HorizontalBarChart,
  StackedBarChart,
  VerticalBarChart,
} from '@/features/admin/shared/components/charts';
import { AnalyticsCategoryTabs } from '@/features/admin/shared/components/tabs/AnalyticsCategoryTabs';
import { AnalyticsDateRangeFilter } from '@/features/admin/shared/components/controls/AnalyticsDateRangeFilter';
import { AnalyticsKPICardGroup } from '@/features/admin/shared/components/controls/AnalyticsKPICardGroup';
import { AnalyticsEmptyState } from '@/features/admin/shared/components/analytics/AnalyticsEmptyState';
import type {
  AnalyticsStatus,
  AnalyticsTimeRange,
  FullAdminAnalyticsDataset,
} from '@/features/admin/shared/types/analytics';

interface AdminAnalyticsTabViewProps {
  status?: AnalyticsStatus;
  dataset?: FullAdminAnalyticsDataset;
}

export function AdminAnalyticsTabView({
  status = 'DATA_SOURCE_NOT_CONNECTED',
  dataset,
}: AdminAnalyticsTabViewProps) {
  const [timeRange, setTimeRange] = useState<AnalyticsTimeRange>('30D');
  const [activeCategory, setActiveCategory] = useState<'revenue' | 'bookings' | 'services' | 'system'>('revenue');

  const categories = [
    { id: 'revenue', label: 'Doanh thu', icon: 'payments' },
    { id: 'bookings', label: 'Đặt tour', icon: 'book_online' },
    { id: 'services', label: 'Dịch vụ', icon: 'inventory_2' },
    { id: 'system', label: 'Hoạt động', icon: 'query_stats' },
  ];

  const hasConnectedData = status !== 'DATA_SOURCE_NOT_CONNECTED' && Boolean(dataset);
  const activeCategoryLabel = categories.find((c) => c.id === activeCategory)?.label ?? 'Platform';

  const currentRevenue = dataset?.revenue[timeRange];
  const currentBookings = dataset?.bookings[timeRange];
  const currentServices = dataset?.services[timeRange];
  const currentSystem = dataset?.systemActivity[timeRange];

  const vndFormatter = (val: number) => {
    if (val >= 1000000) {
      return `${(val / 1000000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}M ₫`;
    }
    return `${val.toLocaleString('vi-VN')} ₫`;
  };

  return (
    <section aria-labelledby="platform-analytics-title" className="space-y-6">
      {/* Analytics Section Toolbar */}
      <header className="flex flex-col justify-between gap-3 rounded-2xl border border-[#DCE2DD] bg-white px-5 py-4 shadow-xs lg:flex-row lg:items-center">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#174B4A]">
            Phân tích kinh doanh
          </p>
          <h2 id="platform-analytics-title" className="mt-0.5 text-lg font-extrabold tracking-tight text-[#1C2928] sm:text-xl">
            Phân tích nền tảng
          </h2>
          <p className="mt-0.5 text-xs text-[#5B6E69] sm:text-sm">
            Hiệu suất kinh doanh, hoạt động đặt tour và thông tin nền tảng
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold text-[#5B6E69]">Khoảng thời gian:</span>
          <AnalyticsDateRangeFilter
            value={timeRange}
            onChange={setTimeRange}
            disabled={!hasConnectedData}
          />
        </div>
      </header>

      {/* Internal Category Tabs */}
      <AnalyticsCategoryTabs
        categories={categories}
        activeCategoryId={activeCategory}
        onSelectCategory={(id) => setActiveCategory(id as typeof activeCategory)}
      />

      {/* When data source is not connected or no data available, render honest status state */}
      {!hasConnectedData ? (
        <AnalyticsEmptyState status={status} categoryName={activeCategoryLabel} />
      ) : (
        <>
          {activeCategory === 'revenue' && currentRevenue && (
            <div className="space-y-6">
              <AnalyticsKPICardGroup cards={currentRevenue.kpis} />

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <ChartCard
                  title="Xu hướng doanh thu"
                  subtitle={`Tổng doanh thu nền tảng trong ${timeRange}`}
                  badgeLabel="Xu hướng"
                >
                  <AreaTrendChart
                    data={currentRevenue.trend}
                    primaryColor="#174B4A"
                    gradientId="admin-rev-trend-grad"
                    valueFormatter={vndFormatter}
                  />
                </ChartCard>

                <ChartCard
                  title="Cơ cấu doanh thu"
                  subtitle="Hoa hồng, thanh toán cho TO và hoàn tiền"
                  badgeLabel="Phân tích"
                >
                  <StackedBarChart
                    data={currentRevenue.composition}
                    valueFormatter={vndFormatter}
                  />
                </ChartCard>
              </div>
            </div>
          )}

          {activeCategory === 'bookings' && currentBookings && (
            <div className="space-y-6">
              <AnalyticsKPICardGroup cards={currentBookings.kpis} />

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <ChartCard
                  title="Xu hướng đặt tour"
                  subtitle={`Số lượng đặt tour xác nhận trong ${timeRange}`}
                  badgeLabel="Số lượng"
                >
                  <VerticalBarChart
                    data={currentBookings.volumeTrend}
                    color="#174B4A"
                    valueFormatter={(val) => `${val} đơn`}
                  />
                </ChartCard>

                <ChartCard
                  title="Phân bổ trạng thái đặt tour"
                  subtitle="Tỷ lệ trạng thái đơn đặt tour"
                  badgeLabel="Trạng thái"
                >
                  <DonutChart
                    segments={currentBookings.statusDistribution}
                    centerLabel="Tổng đơn"
                    centerValue={currentBookings.statusDistribution.reduce((acc, s) => acc + s.value, 0).toLocaleString()}
                  />
                </ChartCard>
              </div>
            </div>
          )}

          {activeCategory === 'services' && currentServices && (
            <div className="space-y-6">
              <AnalyticsKPICardGroup cards={currentServices.kpis} />

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <ChartCard
                  title="Dịch vụ theo danh mục"
                  subtitle="Lượng đặt theo các danh mục trên nền tảng"
                  badgeLabel="Danh mục"
                >
                  <HorizontalBarChart
                    categories={currentServices.byCategory}
                    barColor="#174B4A"
                  />
                </ChartCard>

                <ChartCard
                  title="Xu hướng dịch vụ"
                  subtitle="So sánh Tour vs Điểm tham quan"
                  badgeLabel="So sánh"
                >
                  <DualLineChart
                    data={currentServices.trendComparison}
                    primaryLabel="Tour & Trải nghiệm"
                    secondaryLabel="Điểm tham quan"
                    primaryColor="#174B4A"
                    secondaryColor="#5B6E69"
                  />
                </ChartCard>
              </div>
            </div>
          )}

          {activeCategory === 'system' && currentSystem && (
            <div className="space-y-6">
              <AnalyticsKPICardGroup cards={currentSystem.kpis} />

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <ChartCard
                  title="Xu hướng hoạt động"
                  subtitle={`Hoạt động người dùng trên nền tảng (${timeRange})`}
                  badgeLabel="Lượt truy cập"
                >
                  <AreaTrendChart
                    data={currentSystem.activityTrend}
                    primaryColor="#5B6E69"
                    gradientId="admin-sys-trend-grad"
                    valueFormatter={(val: number) => `${val.toLocaleString()} hoạt động`}
                  />
                </ChartCard>

                <ChartCard
                  title="Phân bổ hoạt động"
                  subtitle="Hành động người dùng theo chức năng"
                  badgeLabel="Phân bổ"
                >
                  <DonutChart
                    segments={currentSystem.activityComposition}
                    centerLabel="Hành động"
                    centerValue={currentSystem.activityComposition.reduce((acc, s) => acc + s.value, 0).toLocaleString()}
                  />
                </ChartCard>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
