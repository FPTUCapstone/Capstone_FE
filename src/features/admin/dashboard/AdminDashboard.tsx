'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { AdminDashboardSummary } from './types';

import { PageHeader } from '@/components/layout/PageHeader';
import { adminDashboardEn, type AdminDashboardModule, type AdminModuleStatus } from './resources/en';
import { DashboardMainTabs, type DashboardTab } from '@/features/admin/shared/components/tabs/DashboardMainTabs';
import { AdminAnalyticsTabView } from '@/features/admin/shared/components/analytics/AdminAnalyticsTabView';
import type { AnalyticsStatus, FullAdminAnalyticsDataset } from '@/features/admin/shared/types/analytics';

const statusTone: Record<AdminModuleStatus, string> = {
  available: 'border-[#BCE0CD] bg-[#E7F2EC] text-[#1B5E3C]',
  pendingIntegration: 'border-[#F2D8B3] bg-[#FBF3E8] text-[#8F5419]',
  pendingSpecification: 'border-[#D2D1CC] bg-[#F7F5EF] text-[#515553]',
};

function ModuleCard({ module }: { module: AdminDashboardModule }) {
  const titleId = `admin-module-${module.id}`;

  return (
    <li>
      <article
        aria-labelledby={titleId}
        className="flex h-full flex-col rounded-2xl border border-[#DCE2DD] bg-[#FFFFFF] p-5 shadow-xs transition hover:border-[#5B6E69] hover:shadow-sm"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <span
            className={`material-symbols-outlined text-2xl ${
              module.status === 'available'
                ? 'text-[#174B4A]'
                : module.status === 'pendingIntegration'
                ? 'text-[#B96D4C]'
                : 'text-[#5B6E69]'
            }`}
            aria-hidden="true"
          >
            {module.icon}
          </span>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${statusTone[module.status]}`}
          >
            {adminDashboardEn.statusLabels[module.status]}
          </span>
        </div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#5B6E69]">{module.category}</p>
        <h3 id={titleId} className="mt-1 text-lg font-bold text-[#1C2928]">
          {module.title}
        </h3>
        <p className="mt-2 flex-1 text-sm leading-relaxed text-[#5B6E69]">{module.description}</p>
        {module.status === 'available' && module.href ? (
          <Link
            href={module.href}
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#174B4A] px-4 text-sm font-bold text-white transition-colors hover:bg-[#103B39] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B6E69]"
          >
            {module.actionLabel ?? adminDashboardEn.openModuleLabel}
          </Link>
        ) : (
          <p className="mt-4 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-2.5 text-xs text-[#5B6E69]">
            {module.availabilityNote}
          </p>
        )}
      </article>
    </li>
  );
}

const number = new Intl.NumberFormat('vi-VN');
const date = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' });

function PlatformSummary({ summary }: { summary: AdminDashboardSummary | null }) {
  const cards = summary && [
    { label: 'Du khách', value: summary.travelers, detail: `${number.format(summary.newTravelers)} đăng ký mới trong 30 ngày` },
    { label: 'Tour đang công khai', value: summary.publicTours, detail: `${number.format(summary.totalTours)} tour trong hệ thống` },
    { label: 'Đơn vị điều hành đang hoạt động', value: summary.activeOperators, detail: `${number.format(summary.pendingOperators)} hồ sơ chờ duyệt` },
    {
      label: 'Đơn tour đã thanh toán trong 30 ngày',
      value: summary.confirmedBookings,
      detail: `${date.format(new Date(summary.windowStartUtc))} – ${date.format(new Date(summary.asOfUtc))}`,
    },
  ];

  return (
    <section aria-labelledby="platform-summary-title" className="mb-8">
      <h2 id="platform-summary-title" className="mb-4 text-base font-bold">Tổng quan nền tảng</h2>
      {cards ? (
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map(({ label, value, detail }) => (
            <div key={label} className="rounded-2xl border border-brand-border bg-brand-card p-5 shadow-xs">
              <dt className="text-sm font-semibold text-brand-textSecondary">{label}</dt>
              <dd className="mt-2 text-3xl font-bold tabular-nums text-brand-teal">{number.format(value)}</dd>
              <dd className="mt-1 text-xs text-brand-textSecondary">{detail}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="rounded-xl border border-brand-border bg-brand-card p-4 text-sm text-brand-textSecondary">
          Không tải được số liệu tổng quan.
        </p>
      )}
    </section>
  );
}

export function AdminDashboard({ summary }: { summary?: AdminDashboardSummary | null }) {
  const [activeTab, setActiveTab] = useState<DashboardTab>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('tab') === 'analytics' ? 'analytics' : 'overview';
    }
    return 'overview';
  });

  const [analyticsStatus, setAnalyticsStatus] = useState<AnalyticsStatus>('LOADING');
  const [analyticsData, setAnalyticsData] = useState<FullAdminAnalyticsDataset | undefined>();
  const [analyticsFetched, setAnalyticsFetched] = useState(false);

  const fetchAnalytics = useCallback(() => {
    if (analyticsFetched) return;
    void fetch('/api/admin/analytics').then(async (res) => {
      if (res.status === 401 || res.status === 403) {
        setAnalyticsStatus('AUTHORIZATION_BLOCKED');
        return;
      }
      if (!res.ok) {
        setAnalyticsStatus('ERROR');
        return;
      }
      const json = await res.json();
      setAnalyticsData(json as FullAdminAnalyticsDataset);
      setAnalyticsStatus('READY');
      setAnalyticsFetched(true);
    }).catch(() => {
      setAnalyticsStatus('ERROR');
    });
  }, [analyticsFetched]);

  useEffect(() => {
    if (activeTab === 'analytics') {
      fetchAnalytics();
    }
  }, [activeTab, fetchAnalytics]);

  return (
    <div className="pb-24 text-[#1C2928] md:pb-12">
      <main className="mx-auto max-w-7xl">
        <PageHeader
          className="mb-6"
          eyebrow={adminDashboardEn.eyebrow}
          title={adminDashboardEn.title}
          description={adminDashboardEn.subtitle}
        />

        <DashboardMainTabs
          activeTab={activeTab}
          onTabChange={(tab) => {
            if (tab === 'analytics' && activeTab !== tab && !analyticsFetched) {
              setAnalyticsStatus('LOADING');
            }
            setActiveTab(tab);
          }}
          overviewLabel="Tổng quan"
          analyticsLabel="Phân tích"
          badgeLabel="Mới"
        />

        {activeTab === 'overview' && (
          <>
            {summary !== undefined && <PlatformSummary summary={summary} />}

            <section aria-labelledby="admin-modules-title">
              <h2 id="admin-modules-title" className="mb-4 text-base font-bold text-[#1C2928]">
                {adminDashboardEn.modulesHeading}
              </h2>
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6 xl:grid-cols-3">
                {adminDashboardEn.modules.map((module) => (
                  <ModuleCard key={module.id} module={module} />
                ))}
              </ul>
            </section>
          </>
        )}

        {activeTab === 'analytics' && (
          <AdminAnalyticsTabView status={analyticsStatus} dataset={analyticsData} />
        )}
      </main>
    </div>
  );
}
